
create or replace function public.cancel_recurring_expense(p_recurring_expense_id uuid)
returns boolean language plpgsql set search_path = '' as $function$
declare
  v_couple_id uuid;
  v_expense public.recurring_expenses%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select m.couple_id into v_couple_id from public.couple_memberships m where m.user_id=auth.uid() limit 1;
  if v_couple_id is null then raise exception 'couple_not_found'; end if;
  select e.* into v_expense from public.recurring_expenses e
  where e.id=p_recurring_expense_id and e.couple_id=v_couple_id and e.owner_user_id=auth.uid() for update;
  if not found then raise exception 'recurring_expense_not_found_or_not_owner'; end if;
  delete from public.financial_transactions t
  where t.recurring_expense_id=v_expense.id and t.couple_id=v_couple_id and t.status='pending';
  update public.recurring_expenses set status='cancelled'
  where id=v_expense.id and couple_id=v_couple_id and owner_user_id=auth.uid();
  return true;
end;
$function$;

create or replace function public.cancel_recurring_income(p_recurring_income_id uuid)
returns boolean language plpgsql set search_path = '' as $function$
declare
  v_couple_id uuid;
  v_income public.recurring_incomes%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select m.couple_id into v_couple_id from public.couple_memberships m where m.user_id=auth.uid() limit 1;
  if v_couple_id is null then raise exception 'couple_not_found'; end if;
  select r.* into v_income from public.recurring_incomes r
  where r.id=p_recurring_income_id and r.couple_id=v_couple_id and r.owner_user_id=auth.uid() for update;
  if not found then raise exception 'recurring_income_not_found_or_not_owner'; end if;
  delete from public.financial_transactions t
  where t.recurring_income_id=v_income.id and t.couple_id=v_couple_id and t.status='pending' and t.owner_user_id=auth.uid();
  update public.recurring_incomes set status='cancelled'
  where id=v_income.id and couple_id=v_couple_id and owner_user_id=auth.uid();
  return true;
end;
$function$;

revoke all on function public.cancel_recurring_expense(uuid) from public,anon;
grant execute on function public.cancel_recurring_expense(uuid) to authenticated;
revoke all on function public.cancel_recurring_income(uuid) from public,anon;
grant execute on function public.cancel_recurring_income(uuid) to authenticated;
