
create or replace function public.update_financial_transaction(
  p_transaction_id uuid,p_description text,p_amount numeric,p_occurred_on date,
  p_category_id uuid,p_status text,p_share_one numeric default null,p_share_two numeric default null
)
returns boolean language plpgsql set search_path = '' as $function$
declare
  v_tx public.financial_transactions%rowtype;
  v_couple_id uuid;
  v_members uuid[];
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_description is null or char_length(trim(p_description)) not between 1 and 160
     or p_amount is null or p_amount<=0 or p_occurred_on is null
     or p_status not in ('paid','pending') then raise exception 'invalid_transaction_data'; end if;
  select m.couple_id into v_couple_id from public.couple_memberships m where m.user_id=auth.uid() limit 1;
  if v_couple_id is null then raise exception 'couple_not_found'; end if;
  select t.* into v_tx from public.financial_transactions t
  where t.id=p_transaction_id and t.couple_id=v_couple_id and t.owner_user_id=auth.uid() for update;
  if not found then raise exception 'transaction_not_found_or_not_owner'; end if;
  if v_tx.recurring_expense_id is not null or v_tx.recurring_income_id is not null then
    raise exception 'recurring_occurrences_are_edited_from_recurring_settings';
  end if;
  if p_category_id is not null and not exists(
    select 1 from public.categories c where c.id=p_category_id and c.couple_id=v_couple_id
      and (c.is_active=true or c.id=v_tx.category_id) and (c.kind=v_tx.kind or c.kind='both')
  ) then raise exception 'invalid_category'; end if;
  if v_tx.kind='expense' and v_tx.visibility='shared' then
    if p_share_one is null or p_share_two is null or p_share_one<0 or p_share_two<0
       or round((p_share_one+p_share_two)*100)<>round(p_amount*100) then raise exception 'invalid_shared_split'; end if;
    select array_agg(m.user_id order by m.joined_at asc,m.user_id asc) into v_members
    from public.couple_memberships m where m.couple_id=v_couple_id;
    if coalesce(array_length(v_members,1),0)<>2 then raise exception 'couple_incomplete'; end if;
  end if;
  update public.financial_transactions
  set description=trim(p_description),amount=p_amount,occurred_on=p_occurred_on,
      due_date=case when v_tx.kind='expense' then p_occurred_on else due_date end,
      category_id=p_category_id,status=p_status,
      paid_at=case when p_status='paid' then coalesce(paid_at,now()) else null end
  where id=v_tx.id and couple_id=v_couple_id;
  if v_tx.kind='expense' and v_tx.visibility='shared' then
    insert into public.expense_shares(couple_id,transaction_id,member_user_id,planned_amount,created_by)
    values
      (v_couple_id,v_tx.id,v_members[1],p_share_one,auth.uid()),
      (v_couple_id,v_tx.id,v_members[2],p_share_two,auth.uid())
    on conflict(transaction_id,member_user_id) do update set planned_amount=excluded.planned_amount;
  end if;
  return true;
end;
$function$;
revoke all on function public.update_financial_transaction(uuid,text,numeric,date,uuid,text,numeric,numeric) from public,anon;
grant execute on function public.update_financial_transaction(uuid,text,numeric,date,uuid,text,numeric,numeric) to authenticated;
