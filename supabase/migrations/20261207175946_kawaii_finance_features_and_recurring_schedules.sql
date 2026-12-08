
alter table public.profiles
  add column if not exists avatar_emoji text not null default '🐤',
  add column if not exists background_color text not null default '#FFD93D';
alter table public.categories
  add column if not exists is_active boolean not null default true;
alter table public.financial_transactions
  add column if not exists recurring_income_id uuid references public.recurring_incomes(id) on delete set null;

alter table public.financial_transactions
  drop constraint if exists financial_transactions_income_private_check;
alter table public.financial_transactions
  add constraint financial_transactions_income_private_check
  check (kind <> 'income' or visibility = 'private');

drop policy if exists transactions_select_visible on public.financial_transactions;
create policy transactions_select_visible on public.financial_transactions for select to authenticated
using (private.is_couple_member(couple_id) and (owner_user_id=(select auth.uid()) or (kind='expense' and visibility='shared')));
drop policy if exists transactions_update_visible on public.financial_transactions;
create policy transactions_update_visible on public.financial_transactions for update to authenticated
using (private.is_couple_member(couple_id) and (owner_user_id=(select auth.uid()) or (kind='expense' and visibility='shared')))
with check (private.is_couple_member(couple_id) and (owner_user_id=(select auth.uid()) or (kind='expense' and visibility='shared')));
drop policy if exists transactions_delete_visible on public.financial_transactions;
create policy transactions_delete_visible on public.financial_transactions for delete to authenticated
using (private.is_couple_member(couple_id) and (owner_user_id=(select auth.uid()) or (kind='expense' and visibility='shared')));

create unique index if not exists financial_transactions_recurring_occurrence_unique
on public.financial_transactions(recurring_expense_id,occurred_on) where recurring_expense_id is not null;
create unique index if not exists financial_transactions_recurring_income_occurrence_unique
on public.financial_transactions(recurring_income_id,occurred_on) where recurring_income_id is not null;

create table if not exists public.recurring_expense_shares (
 id uuid primary key default gen_random_uuid(),
 couple_id uuid not null references public.couples(id) on delete cascade,
 recurring_expense_id uuid not null references public.recurring_expenses(id) on delete cascade,
 member_user_id uuid not null references auth.users(id) on delete cascade,
 planned_amount numeric(12,2) not null check(planned_amount>=0),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(recurring_expense_id,member_user_id)
);
alter table public.recurring_expense_shares enable row level security;
revoke all on table public.recurring_expense_shares from public,anon,authenticated;
grant select,insert,update,delete on table public.recurring_expense_shares to authenticated;
drop policy if exists recurring_expense_shares_select on public.recurring_expense_shares;
create policy recurring_expense_shares_select on public.recurring_expense_shares for select to authenticated
using(private.is_couple_member(recurring_expense_shares.couple_id) and exists(
 select 1 from public.recurring_expenses r where r.id=recurring_expense_shares.recurring_expense_id
 and r.couple_id=recurring_expense_shares.couple_id and r.visibility='shared'));
drop policy if exists recurring_expense_shares_insert on public.recurring_expense_shares;
create policy recurring_expense_shares_insert on public.recurring_expense_shares for insert to authenticated
with check(recurring_expense_shares.created_by=(select auth.uid())
 and private.is_couple_member(recurring_expense_shares.couple_id)
 and exists(select 1 from public.recurring_expenses r where r.id=recurring_expense_shares.recurring_expense_id
 and r.couple_id=recurring_expense_shares.couple_id and r.owner_user_id=(select auth.uid()) and r.visibility='shared')
 and exists(select 1 from public.couple_memberships m where m.couple_id=recurring_expense_shares.couple_id
 and m.user_id=recurring_expense_shares.member_user_id));
drop policy if exists recurring_expense_shares_update on public.recurring_expense_shares;
create policy recurring_expense_shares_update on public.recurring_expense_shares for update to authenticated
using(recurring_expense_shares.created_by=(select auth.uid()) and private.is_couple_member(recurring_expense_shares.couple_id))
with check(recurring_expense_shares.created_by=(select auth.uid())
 and private.is_couple_member(recurring_expense_shares.couple_id)
 and exists(select 1 from public.recurring_expenses r where r.id=recurring_expense_shares.recurring_expense_id
 and r.couple_id=recurring_expense_shares.couple_id and r.owner_user_id=(select auth.uid()) and r.visibility='shared')
 and exists(select 1 from public.couple_memberships m where m.couple_id=recurring_expense_shares.couple_id
 and m.user_id=recurring_expense_shares.member_user_id));
drop policy if exists recurring_expense_shares_delete on public.recurring_expense_shares;
create policy recurring_expense_shares_delete on public.recurring_expense_shares for delete to authenticated
using(recurring_expense_shares.created_by=(select auth.uid()) and private.is_couple_member(recurring_expense_shares.couple_id));

create table if not exists public.recurring_income_payments (
 id uuid primary key default gen_random_uuid(),
 couple_id uuid not null references public.couples(id) on delete cascade,
 recurring_income_id uuid not null references public.recurring_incomes(id) on delete cascade,
 owner_user_id uuid not null references auth.users(id) on delete cascade,
 period_start date not null,
 amount numeric(12,2) not null check(amount>0),
 received_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 unique(recurring_income_id,period_start)
);
alter table public.recurring_income_payments enable row level security;
revoke all on table public.recurring_income_payments from public,anon,authenticated;
grant select,insert,delete on table public.recurring_income_payments to authenticated;
drop policy if exists recurring_income_payments_select_owner on public.recurring_income_payments;
create policy recurring_income_payments_select_owner on public.recurring_income_payments for select to authenticated
using(owner_user_id=(select auth.uid()) and private.is_couple_member(couple_id));
drop policy if exists recurring_income_payments_insert_owner on public.recurring_income_payments;
create policy recurring_income_payments_insert_owner on public.recurring_income_payments for insert to authenticated
with check(owner_user_id=(select auth.uid()) and private.is_couple_member(couple_id)
 and exists(select 1 from public.recurring_incomes r where r.id=recurring_income_payments.recurring_income_id
 and r.couple_id=recurring_income_payments.couple_id and r.owner_user_id=(select auth.uid()))
 and exists(select 1 from public.financial_transactions t where t.recurring_income_id=recurring_income_payments.recurring_income_id
 and t.couple_id=recurring_income_payments.couple_id and t.occurred_on=recurring_income_payments.period_start
 and t.status='paid' and t.owner_user_id=(select auth.uid())));
drop policy if exists recurring_income_payments_delete_owner on public.recurring_income_payments;
create policy recurring_income_payments_delete_owner on public.recurring_income_payments for delete to authenticated
using(owner_user_id=(select auth.uid()) and private.is_couple_member(couple_id));

revoke all on table public.recurring_expense_payments from public,anon,authenticated;
grant select,insert,delete on table public.recurring_expense_payments to authenticated;
drop policy if exists recurring_payment_insert on public.recurring_expense_payments;
create policy recurring_payment_insert on public.recurring_expense_payments for insert to authenticated
with check(owner_user_id=(select auth.uid()) and private.is_couple_member(couple_id)
 and exists(select 1 from public.recurring_expenses e where e.id=recurring_expense_payments.recurring_expense_id
 and e.couple_id=recurring_expense_payments.couple_id and e.status in ('active','paused')
 and (e.visibility='shared' or e.owner_user_id=(select auth.uid())))
 and exists(select 1 from public.financial_transactions t where t.recurring_expense_id=recurring_expense_payments.recurring_expense_id
 and t.couple_id=recurring_expense_payments.couple_id and t.occurred_on=recurring_expense_payments.period_start
 and t.status='paid' and t.owner_user_id=(select auth.uid())));

create or replace function public.mark_recurring_expense_paid(p_recurring_expense_id uuid)
returns boolean language plpgsql set search_path='' as $function$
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
 select e.* into v_expense from public.recurring_expenses e where e.id=p_recurring_expense_id
 and e.couple_id=v_couple_id and e.status in ('active','paused')
 and (e.visibility='shared' or e.owner_user_id=auth.uid()) for update;
 if not found then raise exception 'recurring_expense_not_found'; end if;
 select t.* into v_pending from public.financial_transactions t where t.recurring_expense_id=v_expense.id
 and t.couple_id=v_couple_id and t.status='pending' order by t.occurred_on asc limit 1 for update;
 if not found then return false; end if;
 update public.financial_transactions set status='paid',paid_at=now(),owner_user_id=auth.uid(),
 due_date=coalesce(due_date,v_pending.occurred_on)
 where id=v_pending.id and couple_id=v_couple_id and status='pending';
 get diagnostics v_inserted=row_count;
 if v_inserted=0 then raise exception 'pending_transaction_update_failed'; end if;
 insert into public.recurring_expense_payments(recurring_expense_id,couple_id,owner_user_id,period_start,amount)
 values(v_expense.id,v_couple_id,auth.uid(),v_pending.occurred_on,v_expense.amount)
 on conflict(recurring_expense_id,period_start) do nothing;
 get diagnostics v_inserted=row_count;
 if v_inserted=0 then raise exception 'recurring_payment_already_registered'; end if;
 if v_expense.status<>'active' then return true; end if;
 select count(*) into v_occurrences from public.recurring_expense_payments p where p.recurring_expense_id=v_expense.id;
 if v_expense.max_occurrences is not null and v_occurrences>=v_expense.max_occurrences then return true; end if;
 if v_expense.frequency='weekly' then v_next_date:=v_pending.occurred_on+7;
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

create or replace function public.mark_recurring_income_received(p_recurring_income_id uuid)
returns boolean language plpgsql set search_path='' as $function$
declare
 v_income public.recurring_incomes%rowtype;
 v_pending public.financial_transactions%rowtype;
 v_couple_id uuid;
 v_next_date date;
 v_next_month date;
 v_last_day integer;
 v_count integer;
 v_inserted integer;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 select m.couple_id into v_couple_id from public.couple_memberships m where m.user_id=auth.uid() limit 1;
 if v_couple_id is null then raise exception 'couple_not_found'; end if;
 select r.* into v_income from public.recurring_incomes r where r.id=p_recurring_income_id
 and r.couple_id=v_couple_id and r.owner_user_id=auth.uid() and r.status in ('active','paused') for update;
 if not found then raise exception 'recurring_income_not_found'; end if;
 select t.* into v_pending from public.financial_transactions t where t.recurring_income_id=v_income.id
 and t.couple_id=v_couple_id and t.owner_user_id=auth.uid() and t.kind='income' and t.status='pending'
 order by t.occurred_on asc limit 1 for update;
 if not found then return false; end if;
 update public.financial_transactions set status='paid',paid_at=now()
 where id=v_pending.id and owner_user_id=auth.uid() and status='pending';
 get diagnostics v_inserted=row_count;
 if v_inserted=0 then raise exception 'pending_income_update_failed'; end if;
 insert into public.recurring_income_payments(couple_id,recurring_income_id,owner_user_id,period_start,amount)
 values(v_couple_id,v_income.id,auth.uid(),v_pending.occurred_on,v_income.amount)
 on conflict(recurring_income_id,period_start) do nothing;
 get diagnostics v_inserted=row_count;
 if v_inserted=0 then raise exception 'recurring_income_already_registered'; end if;
 if v_income.status<>'active' then return true; end if;
 select count(*) into v_count from public.recurring_income_payments p where p.recurring_income_id=v_income.id;
 if v_income.max_occurrences is not null and v_count>=v_income.max_occurrences then return true; end if;
 if v_income.frequency='weekly' then v_next_date:=v_pending.occurred_on+7;
 elsif v_income.frequency='yearly' then
  v_next_month:=make_date(extract(year from v_pending.occurred_on)::integer+1,extract(month from v_income.starts_on)::integer,1);
  v_last_day:=extract(day from (v_next_month+interval '1 month - 1 day'))::integer;
  v_next_date:=make_date(extract(year from v_pending.occurred_on)::integer+1,extract(month from v_income.starts_on)::integer,least(v_income.payment_day,v_last_day));
 else
  v_next_month:=(date_trunc('month',v_pending.occurred_on)::date+interval '1 month')::date;
  v_last_day:=extract(day from (v_next_month+interval '1 month - 1 day'))::integer;
  v_next_date:=v_next_month+(least(v_income.payment_day,v_last_day)-1);
 end if;
 if v_income.ends_on is not null and v_next_date>v_income.ends_on then return true; end if;
 insert into public.financial_transactions(couple_id,owner_user_id,recurring_income_id,kind,description,amount,occurred_on,status,visibility,notes)
 values(v_couple_id,auth.uid(),v_income.id,'income',v_income.description,v_income.amount,v_next_date,'pending','private','Receita recorrente individual')
 on conflict(recurring_income_id,occurred_on) where recurring_income_id is not null do nothing;
 return true;
end;
$function$;

revoke all on function public.mark_recurring_expense_paid(uuid) from public,anon;
grant execute on function public.mark_recurring_expense_paid(uuid) to authenticated;
revoke all on function public.mark_recurring_income_received(uuid) from public,anon;
grant execute on function public.mark_recurring_income_received(uuid) to authenticated;
revoke all on function public.create_couple(text) from public,anon;
grant execute on function public.create_couple(text) to authenticated;
revoke all on function public.create_couple_invite(uuid) from public,anon;
grant execute on function public.create_couple_invite(uuid) to authenticated;
revoke all on function public.join_couple_by_code(text) from public,anon;
grant execute on function public.join_couple_by_code(text) to authenticated;
