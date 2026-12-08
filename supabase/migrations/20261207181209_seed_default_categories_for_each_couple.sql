
create or replace function public.create_couple(p_name text)
returns uuid language plpgsql security definer set search_path = '' as $function$
declare
  v_user_id uuid := auth.uid();
  v_couple_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_name is null or char_length(trim(p_name)) not between 1 and 80 then
    raise exception 'Name must contain between 1 and 80 characters';
  end if;
  if exists (select 1 from public.couple_memberships where user_id=v_user_id) then
    raise exception 'This account is already linked to a financial space';
  end if;
  insert into public.couples(name,created_by) values(trim(p_name),v_user_id) returning id into v_couple_id;
  insert into public.couple_memberships(couple_id,user_id,role,share_percentage) values(v_couple_id,v_user_id,'owner',50.00);
  insert into public.categories(couple_id,created_by,name,kind,icon,color) values
    (v_couple_id,v_user_id,'Mercado','expense','🛒','#FFD93D'),
    (v_couple_id,v_user_id,'Moradia','expense','🏠','#6CB4EE'),
    (v_couple_id,v_user_id,'Lazer','expense','🎬','#A99BEA'),
    (v_couple_id,v_user_id,'Comida','expense','🍕','#FFA45B'),
    (v_couple_id,v_user_id,'Transporte','expense','🚗','#6CB4EE'),
    (v_couple_id,v_user_id,'Saúde','expense','💊','#9AD29A'),
    (v_couple_id,v_user_id,'Beleza','expense','💅','#FF9FB2'),
    (v_couple_id,v_user_id,'Pets','expense','🐾','#9AD29A'),
    (v_couple_id,v_user_id,'Presente','expense','🎁','#FF9FB2'),
    (v_couple_id,v_user_id,'Outros','expense','✨','#D6EBFF'),
    (v_couple_id,v_user_id,'Salário','income','💰','#FFD93D'),
    (v_couple_id,v_user_id,'Extra','income','✨','#6CB4EE'),
    (v_couple_id,v_user_id,'Freelance','income','💻','#A99BEA'),
    (v_couple_id,v_user_id,'Vendas','income','🛍️','#FFA45B'),
    (v_couple_id,v_user_id,'Outros','income','💛','#D6EBFF');
  return v_couple_id;
end;
$function$;

insert into public.categories(couple_id,created_by,name,kind,icon,color)
select c.id,c.created_by,seed.name,seed.kind,seed.icon,seed.color
from public.couples c
cross join (values
 ('Mercado','expense','🛒','#FFD93D'),('Moradia','expense','🏠','#6CB4EE'),
 ('Lazer','expense','🎬','#A99BEA'),('Comida','expense','🍕','#FFA45B'),
 ('Transporte','expense','🚗','#6CB4EE'),('Saúde','expense','💊','#9AD29A'),
 ('Beleza','expense','💅','#FF9FB2'),('Pets','expense','🐾','#9AD29A'),
 ('Presente','expense','🎁','#FF9FB2'),('Outros','expense','✨','#D6EBFF'),
 ('Salário','income','💰','#FFD93D'),('Extra','income','✨','#6CB4EE'),
 ('Freelance','income','💻','#A99BEA'),('Vendas','income','🛍️','#FFA45B'),
 ('Outros','income','💛','#D6EBFF')
) as seed(name,kind,icon,color)
where not exists(select 1 from public.categories existing where existing.couple_id=c.id)
on conflict(couple_id,kind,name) do nothing;
