
-- Reactivar sin renombrar ni modificar los movimientos históricos.
create or replace function public.reactivate_category(category_id uuid, expected_name text)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  category_scope text;
begin
  update public.user_categories set active = true
    where id = category_id and user_id = owner_id and name = expected_name and not active
    returning scope into strict category_scope;

  if category_scope = 'Ingresos' then
    update public.service_types set active = true
      where user_id = owner_id and lower(btrim(name)) = lower(btrim(expected_name)) and not active;
  end if;
end;
$$;

revoke execute on function public.reactivate_category(uuid,text) from public, anon;
grant execute on function public.reactivate_category(uuid,text) to authenticated;
