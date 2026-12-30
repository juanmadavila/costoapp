
create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  currency text not null default 'ARS' check (currency in ('ARS','EUR')),
  dark_mode boolean not null default false
);

create table public.user_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('Ingresos','Personal','Profesional')),
  name text not null check (btrim(name) <> ''),
  active boolean not null default true,
  previous_names text[] not null default '{}'
);
create unique index user_categories_unique on public.user_categories(user_id, scope, lower(btrim(name)));

alter table public.user_settings enable row level security;
alter table public.user_categories enable row level security;
create policy settings_owner on public.user_settings for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy categories_owner on public.user_categories for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.user_settings, public.user_categories to authenticated;

-- Incorporar las opciones locales de cada dispositivo sin resucitar nombres anteriores.
create function public.load_user_settings(local_categories jsonb, local_currency text, local_dark boolean)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  insert into public.user_settings(user_id, currency, dark_mode)
  values(owner_id, local_currency, local_dark) on conflict do nothing;

  insert into public.user_categories(user_id, scope, name, active)
  select owner_id, 'Ingresos', name, active from public.service_types where user_id = owner_id
  on conflict do nothing;

  insert into public.user_categories(user_id, scope, name)
  select owner_id, source.scope, btrim(source.name) from (
    select key as scope, jsonb_array_elements_text(value) as name from jsonb_each(local_categories)
    union select 'Ingresos', category from public.incomes where user_id = owner_id
    union select type::text, category from public.expenses where user_id = owner_id
  ) source
  where btrim(source.name) <> '' and not exists (
    select 1 from public.user_categories c where c.user_id = owner_id and c.scope = source.scope
      and lower(btrim(source.name)) = any(c.previous_names)
  ) on conflict do nothing;

  return (select jsonb_build_object('currency', s.currency, 'dark_mode', s.dark_mode,
    'categories', coalesce((select jsonb_agg(to_jsonb(c) - 'previous_names' - 'user_id' order by c.name)
      from public.user_categories c where c.user_id = owner_id), '[]'::jsonb))
    from public.user_settings s where s.user_id = owner_id);
end;
$$;

-- NULL desactiva. Un nombre nuevo actualiza el grupo completo en una transacción.
create function public.manage_category(category_id uuid, expected_name text, new_name text)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  target public.user_categories%rowtype;
  replacement text := btrim(new_name);
  old_key text := lower(btrim(expected_name));
begin
  select * into strict target from public.user_categories
    where id = category_id and user_id = owner_id and name = expected_name and active for update;
  if replacement is not null and (length(replacement) not between 1 and 100
    or lower(replacement) in ('todas','__new__','__create_type__')) then
    raise exception 'Nombre no válido';
  end if;
  update public.user_categories set name = coalesce(replacement, name),
    active = replacement is not null,
    previous_names = case when lower(replacement) <> old_key
      then array_append(previous_names, old_key) else previous_names end
  where user_id = owner_id and id = target.id;

  if target.scope = 'Ingresos' then
    update public.service_types set name = coalesce(replacement, name),
      active = active and replacement is not null
      where user_id = owner_id and lower(btrim(name)) = old_key;
    if replacement is not null then
      update public.incomes set category = replacement
        where user_id = owner_id and lower(btrim(category)) = old_key;
      update public.maintenance_reminders
        set original_service_label = split_part(original_service_label, ' · ', 1) || ' · ' || replacement
        where user_id = owner_id and service_record_id is null
        and array_length(string_to_array(original_service_label, ' · '), 1) = 2
        and lower(btrim(split_part(original_service_label, ' · ', 2))) = old_key;
    end if;
  elsif replacement is not null then
    update public.expenses set category = replacement
      where user_id = owner_id and type::text = target.scope and lower(btrim(category)) = old_key;
  end if;
end;
$$;

revoke execute on function public.load_user_settings(jsonb,text,boolean), public.manage_category(uuid,text,text) from public, anon;
grant execute on function public.load_user_settings(jsonb,text,boolean), public.manage_category(uuid,text,text) to authenticated;
