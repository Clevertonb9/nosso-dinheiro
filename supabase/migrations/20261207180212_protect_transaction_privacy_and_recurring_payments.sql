
create or replace function public.guard_financial_transaction_scope()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'UPDATE' and (
    new.couple_id is distinct from old.couple_id
    or new.owner_user_id is distinct from old.owner_user_id
    or new.kind is distinct from old.kind
    or new.visibility is distinct from old.visibility
  ) then
    raise exception 'transaction_scope_fields_are_immutable';
  end if;

  if new.category_id is not null
     and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
    if not exists (
      select 1 from public.categories c
      where c.id = new.category_id and c.couple_id = new.couple_id and c.is_active = true
    ) then
      raise exception 'category_must_be_active_and_belong_to_couple';
    end if;
  end if;

  if tg_op = 'INSERT' and new.kind = 'expense' and new.visibility = 'shared' then
    if (select count(*) from public.couple_memberships m where m.couple_id = new.couple_id) <> 2 then
      raise exception 'shared_expense_requires_two_members';
    end if;
  end if;
  return new;
end;
$function$;

revoke all on function public.guard_financial_transaction_scope() from public, anon;
grant execute on function public.guard_financial_transaction_scope() to authenticated;

drop trigger if exists guard_financial_transaction_scope on public.financial_transactions;
create trigger guard_financial_transaction_scope
before insert or update on public.financial_transactions
for each row execute function public.guard_financial_transaction_scope();

drop policy if exists transactions_delete_visible on public.financial_transactions;
create policy transactions_delete_visible on public.financial_transactions
for delete to authenticated
using (
  private.is_couple_member(couple_id)
  and (owner_user_id = (select auth.uid()) or (kind = 'expense' and visibility = 'shared'))
);

drop policy if exists recurring_payment_insert on public.recurring_expense_payments;
create policy recurring_payment_insert on public.recurring_expense_payments
for insert to authenticated
with check (
  owner_user_id = (select auth.uid())
  and private.is_couple_member(couple_id)
  and exists (
    select 1 from public.recurring_expenses e
    where e.id = recurring_expense_payments.recurring_expense_id
      and e.couple_id = recurring_expense_payments.couple_id
      and e.status in ('active','paused')
      and (e.visibility = 'shared' or e.owner_user_id = (select auth.uid()))
      and e.amount = recurring_expense_payments.amount
  )
  and exists (
    select 1 from public.financial_transactions t
    where t.recurring_expense_id = recurring_expense_payments.recurring_expense_id
      and t.couple_id = recurring_expense_payments.couple_id
      and t.occurred_on = recurring_expense_payments.period_start
      and t.status = 'paid'
      and t.amount = recurring_expense_payments.amount
  )
);

drop policy if exists recurring_income_payments_insert_owner on public.recurring_income_payments;
create policy recurring_income_payments_insert_owner on public.recurring_income_payments
for insert to authenticated
with check (
  owner_user_id = (select auth.uid())
  and private.is_couple_member(couple_id)
  and exists (
    select 1 from public.recurring_incomes r
    where r.id = recurring_income_payments.recurring_income_id
      and r.couple_id = recurring_income_payments.couple_id
      and r.owner_user_id = (select auth.uid())
      and r.amount = recurring_income_payments.amount
  )
  and exists (
    select 1 from public.financial_transactions t
    where t.recurring_income_id = recurring_income_payments.recurring_income_id
      and t.couple_id = recurring_income_payments.couple_id
      and t.occurred_on = recurring_income_payments.period_start
      and t.status = 'paid'
      and t.amount = recurring_income_payments.amount
      and t.owner_user_id = (select auth.uid())
  )
);

create or replace function public.mark_recurring_expense_paid(p_recurring_expense_id uuid)
returns boolean language plpgsql set search_path = '' as $function$
declare
  v_expense public.recurring_expenses%rowtype;
  v_pending public.financial_transactions%rowtype;
  v_couple_id uuid;
  v_next_date date;
  v_next_month date;
  v_last_day integer;
  v_occurrences integer;
  v_inserted integer;
  v_next_transaction_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select m.couple_id into v_couple_id from public.couple_memberships m where m.user_id=auth.uid() limit 1;
  if v_couple_id is null then raise exception 'couple_not_found'; end if;
  select e.* into v_expense from public.recurring_expenses e
  where e.id=p_recurring_expense_id and e.couple_id=v_couple_id
    and e.status in ('active','paused') and (e.visibility='shared' or e.owner_user_id=auth.uid())
  for update;
  if not found then raise exception 'recurring_expense_not_found'; end if;
  select t.* into v_pending from public.financial_transactions t
  where t.recurring_expense_id=v_expense.id and t.couple_id=v_couple_id and t.status='pending'
  order by t.occurred_on asc limit 1 for update;
  if not found then return false; end if;

  update public.financial_transactions
  set status='paid', paid_at=now(), due_date=coalesce(due_date,v_pending.occurred_on)
  where id=v_pending.id and couple_id=v_couple_id and status='pending';
  get diagnostics v_inserted=row_count;
  if v_inserted=0 then raise exception 'pending_transaction_update_failed'; end if;

  insert into public.recurring_expense_payments(recurring_expense_id,couple_id,owner_user_id,period_start,amount)
  values(v_expense.id,v_couple_id,auth.uid(),v_pending.occurred_on,v_expense.amount)
  on conflict(recurring_expense_id,period_start) do nothing;
  get diagnostics v_inserted=row_count;
  if v_inserted=0 then raise exception 'recurring_payment_already_registered'; end if;

  if v_expense.status <> 'active' then return true; end if;
  select count(*) into v_occurrences from public.recurring_expense_payments p where p.recurring_expense_id=v_expense.id;
  if v_expense.max_occurrences is not null and v_occurrences>=v_expense.max_occurrences then return true; end if;
  if v_expense.frequency='weekly' then
    v_next_date:=v_pending.occurred_on+7;
  elsif v_expense.frequency='yearly' then
    v_next_month:=make_date(extract(year from v_pending.occurred_on)::integer+1,extract(month from v_expense.starts_on)::integer,1);
    v_last_day:=extract(day from (v_next_month+interval '1 month - 1 day'))::integer;
    v_next_date:=make_date(extract(year from v_pending.occurred_on)::integer+1,extract(month from v_expense.starts_on)::integer,least(v_expense.due_day,v_last_day));
  else
    v_next_month:=(date_trunc('month',v_pending.occurred_on)::date+interval '1 month')::date;
    v_last_day:=extract(day from (v_next_month+interval '1 month - 1 day'))::integer;
    v_next_date:=v_next_month+(least(v_expense.due_day,v_last_day)-1);
  end if;
  if v_expense.ends_on is not null and v_next_date>v_expense.ends_on then return true; end if;
  insert into public.financial_transactions(couple_id,owner_user_id,recurring_expense_id,kind,description,amount,occurred_on,due_date,status,visibility,notes)
  values(v_couple_id,auth.uid(),v_expense.id,'expense',v_expense.description,v_expense.amount,v_next_date,v_next_date,'pending',v_expense.visibility,coalesce(v_expense.notes,'Despesa recorrente'))
  on conflict(recurring_expense_id,occurred_on) where recurring_expense_id is not null do nothing returning id into v_next_transaction_id;
  if v_next_transaction_id is not null and v_expense.visibility='shared' then
    insert into public.expense_shares(couple_id,transaction_id,member_user_id,planned_amount,created_by)
    select v_couple_id,v_next_transaction_id,s.member_user_id,s.planned_amount,auth.uid()
    from public.recurring_expense_shares s where s.recurring_expense_id=v_expense.id and s.couple_id=v_couple_id
    on conflict do nothing;
  end if;
  return true;
end;
$function$;
