
drop policy if exists recurring_payment_insert on public.recurring_expense_payments;
create policy recurring_payment_insert on public.recurring_expense_payments
for insert to authenticated
with check (
  owner_user_id=(select auth.uid())
  and private.is_couple_member(couple_id)
  and exists(
    select 1 from public.recurring_expenses e
    where e.id=recurring_expense_payments.recurring_expense_id
      and e.couple_id=recurring_expense_payments.couple_id
      and e.status='active'
      and (e.visibility='shared' or e.owner_user_id=(select auth.uid()))
      and e.amount=recurring_expense_payments.amount
  )
  and exists(
    select 1 from public.financial_transactions t
    where t.recurring_expense_id=recurring_expense_payments.recurring_expense_id
      and t.couple_id=recurring_expense_payments.couple_id
      and t.occurred_on=recurring_expense_payments.period_start
      and t.status='paid'
      and t.amount=recurring_expense_payments.amount
  )
);

drop policy if exists recurring_income_payments_insert_owner on public.recurring_income_payments;
create policy recurring_income_payments_insert_owner on public.recurring_income_payments
for insert to authenticated
with check (
  owner_user_id=(select auth.uid())
  and private.is_couple_member(couple_id)
  and exists(
    select 1 from public.recurring_incomes r
    where r.id=recurring_income_payments.recurring_income_id
      and r.couple_id=recurring_income_payments.couple_id
      and r.owner_user_id=(select auth.uid())
      and r.status='active'
      and r.amount=recurring_income_payments.amount
  )
  and exists(
    select 1 from public.financial_transactions t
    where t.recurring_income_id=recurring_income_payments.recurring_income_id
      and t.couple_id=recurring_income_payments.couple_id
      and t.occurred_on=recurring_income_payments.period_start
      and t.status='paid'
      and t.amount=recurring_income_payments.amount
      and t.owner_user_id=(select auth.uid())
  )
);
