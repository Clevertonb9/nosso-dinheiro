revoke delete on table public.recurring_expense_payments from authenticated;
drop policy if exists recurring_payment_delete on public.recurring_expense_payments;
revoke delete on table public.recurring_income_payments from authenticated;
drop policy if exists recurring_income_payments_delete_owner on public.recurring_income_payments;
