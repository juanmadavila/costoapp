create type public.expense_type as enum ('Profesional', 'Personal');

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  spent_on date not null default current_date,
  description text not null check (char_length(trim(description)) > 0),
  category text not null check (char_length(trim(category)) > 0),
  type public.expense_type not null,
  amount numeric(12, 2) not null check (amount > 0),
  project text,
  notes text,
  installment_group_id uuid,
  installment_number integer,
  installment_count integer,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.expenses add column if not exists installment_group_id uuid;
alter table public.expenses add column if not exists installment_number integer;
alter table public.expenses add column if not exists installment_count integer;

create table public.incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  received_on date not null default current_date,
  description text not null check (char_length(trim(description)) > 0),
  category text not null check (char_length(trim(category)) > 0),
  amount numeric(12, 2) not null check (amount > 0),
  source text,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index expenses_user_spent_on_idx on public.expenses (user_id, spent_on desc);
create index expenses_user_type_idx on public.expenses (user_id, type);
create index incomes_user_received_on_idx on public.incomes (user_id, received_on desc);
create index incomes_user_category_idx on public.incomes (user_id, category);

create table public.monthly_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  type public.expense_type not null,
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, month, type)
);

create table public.monthly_income_goals (
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, month)
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create trigger expenses_set_updated_at
before update on public.expenses
for each row execute function public.set_updated_at();

create trigger incomes_set_updated_at
before update on public.incomes
for each row execute function public.set_updated_at();

create trigger monthly_budgets_set_updated_at
before update on public.monthly_budgets
for each row execute function public.set_updated_at();

create trigger monthly_income_goals_set_updated_at
before update on public.monthly_income_goals
for each row execute function public.set_updated_at();

alter table public.expenses enable row level security;
alter table public.incomes enable row level security;
alter table public.monthly_budgets enable row level security;
alter table public.monthly_income_goals enable row level security;

create policy "Users can read their own expenses"
on public.expenses for select
using (auth.uid() = user_id);

create policy "Users can create their own expenses"
on public.expenses for insert
with check (auth.uid() = user_id);

create policy "Users can update their own expenses"
on public.expenses for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete their own expenses"
on public.expenses for delete
using (auth.uid() = user_id);

create policy "Users can read their own incomes"
on public.incomes for select
using (auth.uid() = user_id);

create policy "Users can create their own incomes"
on public.incomes for insert
with check (auth.uid() = user_id);

create policy "Users can update their own incomes"
on public.incomes for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete their own incomes"
on public.incomes for delete
using (auth.uid() = user_id);

create policy "Users can read their own budgets"
on public.monthly_budgets for select
using (auth.uid() = user_id);

create policy "Users can create their own budgets"
on public.monthly_budgets for insert
with check (auth.uid() = user_id);

create policy "Users can update their own budgets"
on public.monthly_budgets for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete their own budgets"
on public.monthly_budgets for delete
using (auth.uid() = user_id);

create policy "Users can read their own income goals"
on public.monthly_income_goals for select
using (auth.uid() = user_id);

create policy "Users can create their own income goals"
on public.monthly_income_goals for insert
with check (auth.uid() = user_id);

create policy "Users can update their own income goals"
on public.monthly_income_goals for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete their own income goals"
on public.monthly_income_goals for delete
using (auth.uid() = user_id);

-- Traza: clientes y tipos de servicio (migración incremental 202612260001).
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  phone text,
  address text,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, user_id)
);

create unique index if not exists clients_user_name_unique_idx
  on public.clients (user_id, lower(trim(name)));
create index if not exists clients_user_name_idx
  on public.clients (user_id, name);

create table if not exists public.service_types (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, user_id)
);

create unique index if not exists service_types_user_name_unique_idx
  on public.service_types (user_id, lower(trim(name)));
create index if not exists service_types_user_active_name_idx
  on public.service_types (user_id, active, name);

drop trigger if exists clients_set_updated_at on public.clients;
create trigger clients_set_updated_at
before update on public.clients
for each row execute function public.set_updated_at();

drop trigger if exists service_types_set_updated_at on public.service_types;
create trigger service_types_set_updated_at
before update on public.service_types
for each row execute function public.set_updated_at();

alter table public.clients enable row level security;
alter table public.service_types enable row level security;

drop policy if exists "Users can read their own clients" on public.clients;
create policy "Users can read their own clients"
on public.clients for select using (auth.uid() = user_id);
drop policy if exists "Users can create their own clients" on public.clients;
create policy "Users can create their own clients"
on public.clients for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update their own clients" on public.clients;
create policy "Users can update their own clients"
on public.clients for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own clients" on public.clients;
create policy "Users can delete their own clients"
on public.clients for delete using (auth.uid() = user_id);

drop policy if exists "Users can read their own service types" on public.service_types;
create policy "Users can read their own service types"
on public.service_types for select using (auth.uid() = user_id);
drop policy if exists "Users can create their own service types" on public.service_types;
create policy "Users can create their own service types"
on public.service_types for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update their own service types" on public.service_types;
create policy "Users can update their own service types"
on public.service_types for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own service types" on public.service_types;
create policy "Users can delete their own service types"
on public.service_types for delete using (auth.uid() = user_id);

-- Traza: servicios realizados (migración incremental 202612260002).
create table if not exists public.service_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null,
  service_type_id uuid not null,
  service_date date not null default current_date,
  work_performed text not null check (char_length(trim(work_performed)) between 1 and 5000),
  recommendations text check (recommendations is null or char_length(recommendations) <= 5000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint service_records_id_user_id_unique unique (id, user_id),
  constraint service_records_client_owner_fk
    foreign key (client_id, user_id) references public.clients (id, user_id) on delete restrict,
  constraint service_records_type_owner_fk
    foreign key (service_type_id, user_id) references public.service_types (id, user_id) on delete restrict
);

create index if not exists service_records_user_date_idx
  on public.service_records (user_id, service_date desc);
create index if not exists service_records_user_client_date_idx
  on public.service_records (user_id, client_id, service_date desc);
create index if not exists service_records_user_type_date_idx
  on public.service_records (user_id, service_type_id, service_date desc);

drop trigger if exists service_records_set_updated_at on public.service_records;
create trigger service_records_set_updated_at
before update on public.service_records
for each row execute function public.set_updated_at();

alter table public.service_records enable row level security;
drop policy if exists "Users can read their own service records" on public.service_records;
create policy "Users can read their own service records"
on public.service_records for select using (auth.uid() = user_id);
drop policy if exists "Users can create their own service records" on public.service_records;
create policy "Users can create their own service records"
on public.service_records for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update their own service records" on public.service_records;
create policy "Users can update their own service records"
on public.service_records for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own service records" on public.service_records;
create policy "Users can delete their own service records"
on public.service_records for delete using (auth.uid() = user_id);

-- Traza: recordatorios de mantenimiento (migración incremental 202612260003).
create table if not exists public.maintenance_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service_record_id uuid not null,
  due_date date not null,
  planned_work text not null check (char_length(trim(planned_work)) between 1 and 5000),
  status text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint maintenance_reminders_service_owner_fk
    foreign key (service_record_id, user_id)
    references public.service_records (id, user_id) on delete restrict,
  constraint maintenance_reminders_completion_check
    check ((status = 'completed') = (completed_at is not null))
);

create index if not exists maintenance_reminders_user_status_date_idx
  on public.maintenance_reminders (user_id, status, due_date);
create index if not exists maintenance_reminders_user_service_idx
  on public.maintenance_reminders (user_id, service_record_id, due_date desc);

drop trigger if exists maintenance_reminders_set_updated_at on public.maintenance_reminders;
create trigger maintenance_reminders_set_updated_at
before update on public.maintenance_reminders
for each row execute function public.set_updated_at();

alter table public.maintenance_reminders enable row level security;
drop policy if exists "Users can read their own maintenance reminders" on public.maintenance_reminders;
create policy "Users can read their own maintenance reminders"
on public.maintenance_reminders for select using (auth.uid() = user_id);
drop policy if exists "Users can create their own maintenance reminders" on public.maintenance_reminders;
create policy "Users can create their own maintenance reminders"
on public.maintenance_reminders for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update their own maintenance reminders" on public.maintenance_reminders;
create policy "Users can update their own maintenance reminders"
on public.maintenance_reminders for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own maintenance reminders" on public.maintenance_reminders;
create policy "Users can delete their own maintenance reminders"
on public.maintenance_reminders for delete using (auth.uid() = user_id);
-- Preservar el contexto en la agenda cuando se elimina solo el servicio.
alter table public.maintenance_reminders
  add column if not exists original_service_label text,
  alter column service_record_id drop not null;

create or replace function public.delete_service_record(
  service_id uuid, reminder_ids uuid[], delete_reminders boolean
) returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  service_label text;
  affected integer;
begin
  select c.name || ' · ' || t.name into strict service_label
  from public.service_records s
  join public.clients c on c.id = s.client_id and c.user_id = s.user_id
  join public.service_types t on t.id = s.service_type_id and t.user_id = s.user_id
  where s.id = service_id and s.user_id = owner_id
  for update of s;

  if delete_reminders then
    delete from public.maintenance_reminders
    where user_id = owner_id and service_record_id = service_id and id = any(reminder_ids);
  else
    update public.maintenance_reminders
    set service_record_id = null, original_service_label = service_label
    where user_id = owner_id and service_record_id = service_id and id = any(reminder_ids);
  end if;
  get diagnostics affected = row_count;
  if affected is distinct from cardinality(reminder_ids) then
    raise exception 'Los mantenimientos cambiaron. Recarga la página.';
  end if;

  -- La FK restrict revierte todo si hay recordatorios no confirmados.
  delete from public.service_records where id = service_id and user_id = owner_id;
  if not found then
    raise exception 'No se pudo eliminar el servicio.';
  end if;
  return service_label;
end;
$$;

revoke execute on function public.delete_service_record(uuid, uuid[], boolean) from public, anon;
grant execute on function public.delete_service_record(uuid, uuid[], boolean) to authenticated;

-- Importe informativo del servicio. NULL indica que no se cargó.
alter table public.service_records
  add column if not exists amount_charged numeric(12, 2)
  check (amount_charged between 0 and 9999999999.99);

-- Los servicios anteriores no generan movimientos retroactivos.
alter table public.service_records
  add column if not exists register_income boolean not null default false;

alter table public.incomes
  add column if not exists service_record_id uuid,
  add constraint incomes_service_owner_fk foreign key (service_record_id, user_id)
    references public.service_records (id, user_id) on delete restrict,
  add constraint incomes_one_per_service unique (service_record_id);

-- La FK restrict impide que un borrado sin preaviso deje un ingreso huérfano.
create or replace function public.delete_service_with_income(
  service_id uuid, reminder_ids uuid[], delete_reminders boolean, expected_amount numeric
) returns text language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  actual_amount numeric;
begin
  perform 1 from public.service_records
    where id = service_id and user_id = owner_id for update;
  select amount into actual_amount from public.incomes
    where service_record_id = service_id and user_id = owner_id for update;
  if actual_amount is distinct from expected_amount then
    raise exception 'El ingreso cambió. Recarga la página antes de eliminar el servicio.';
  end if;
  if actual_amount is not null then
    delete from public.incomes where service_record_id = service_id and user_id = owner_id;
  end if;
  return public.delete_service_record(service_id, reminder_ids, delete_reminders);
end;
$$;

revoke execute on function public.delete_service_with_income(uuid, uuid[], boolean, numeric) from public, anon;
grant execute on function public.delete_service_with_income(uuid, uuid[], boolean, numeric) to authenticated;

-- El segundo disparador no debe volver a escribir sobre la fila de origen.
create or replace function public.sync_service_income()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  client_name text;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if new.register_income and new.amount_charged > 0 then
    select name into strict client_name from public.clients
      where id = new.client_id and user_id = new.user_id;
    update public.incomes set
      amount = new.amount_charged,
      received_on = new.service_date,
      description = case when new.work_performed is distinct from old.work_performed
        then new.work_performed else description end,
      source = case when new.client_id is distinct from old.client_id
        then client_name else source end
    where service_record_id = new.id and user_id = new.user_id;
    if not found then
      insert into public.incomes(user_id, service_record_id, received_on, amount, description, category, source)
      values(new.user_id, new.id, new.service_date, new.amount_charged, new.work_performed, 'Servicios', client_name);
    end if;
  elsif tg_op = 'UPDATE' and old.register_income and old.amount_charged > 0 then
    delete from public.incomes where service_record_id = new.id and user_id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger service_records_sync_income
after insert or update on public.service_records
for each row execute function public.sync_service_income();

create or replace function public.sync_income_service()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 or old.service_record_id is null then return null; end if;
  if tg_op = 'DELETE' then
    update public.service_records set register_income = false
      where id = old.service_record_id and user_id = old.user_id;
  else
    update public.service_records set amount_charged = new.amount, service_date = new.received_on
      where id = old.service_record_id and user_id = old.user_id;
  end if;
  return null;
end;
$$;

create trigger incomes_sync_service
after update of amount, received_on or delete on public.incomes
for each row execute function public.sync_income_service();

-- Cada mantenimiento tiene un cobro independiente del servicio de origen.
alter table public.maintenance_reminders
  add column amount_charged numeric(12,2) check (amount_charged between 0 and 9999999999.99),
  add column register_income boolean not null default false,
  add constraint maintenance_reminders_id_owner_unique unique (id, user_id);

alter table public.incomes
  add column maintenance_reminder_id uuid,
  add constraint incomes_one_per_maintenance unique (maintenance_reminder_id),
  add constraint incomes_single_origin check (maintenance_reminder_id is null or service_record_id is null),
  add constraint incomes_maintenance_owner_fk foreign key (maintenance_reminder_id, user_id)
    references public.maintenance_reminders (id, user_id) on delete restrict;

create function public.sync_maintenance_income()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  client_name text;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if new.status = 'completed' and new.register_income and new.amount_charged > 0 then
    select c.name into client_name from public.service_records s
      join public.clients c on c.id = s.client_id and c.user_id = s.user_id
      where s.id = new.service_record_id and s.user_id = new.user_id;
    insert into public.incomes as i
      (user_id, maintenance_reminder_id, received_on, amount, description, category, source)
    values (new.user_id, new.id,
      (new.completed_at at time zone 'America/Argentina/Buenos_Aires')::date,
      new.amount_charged, new.planned_work, 'Mantenimientos', coalesce(client_name, new.original_service_label))
    on conflict (maintenance_reminder_id) do update set
      amount = excluded.amount,
      description = case when new.planned_work is distinct from old.planned_work
        then excluded.description else i.description end,
      source = case when new.service_record_id is not null and new.service_record_id is distinct from old.service_record_id
        then excluded.source else i.source end;
  elsif tg_op = 'UPDATE' and old.register_income and old.status = 'completed' then
    delete from public.incomes where maintenance_reminder_id = new.id and user_id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger maintenance_sync_income
after insert or update of status, register_income, amount_charged, planned_work, service_record_id
on public.maintenance_reminders for each row execute function public.sync_maintenance_income();

create function public.sync_income_maintenance()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 or old.maintenance_reminder_id is null then return null; end if;
  if tg_op = 'DELETE' then
    update public.maintenance_reminders set register_income = false
      where id = old.maintenance_reminder_id and user_id = old.user_id;
  else
    update public.maintenance_reminders set amount_charged = new.amount
      where id = old.maintenance_reminder_id and user_id = old.user_id;
  end if;
  return null;
end;
$$;

create trigger incomes_sync_maintenance
after update of amount or delete on public.incomes
for each row execute function public.sync_income_maintenance();

-- Exigir que coincidan los cobros mostrados al confirmar, incluso en el borrado conjunto.
create function public.delete_maintenance_checked(
  reminder_id uuid, expected_service uuid, expected_status text, expected_amount numeric
) returns void language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  actual_amount numeric;
begin
  perform 1 from public.maintenance_reminders
    where id = reminder_id and user_id = owner_id and status = expected_status
      and service_record_id is not distinct from expected_service for update;
  if not found then raise exception 'El mantenimiento cambió.'; end if;

  select amount into actual_amount from public.incomes
    where user_id = owner_id and maintenance_reminder_id = reminder_id for update;
  if actual_amount is distinct from expected_amount then
    raise exception 'El ingreso del mantenimiento cambió.';
  end if;
  delete from public.incomes where user_id = owner_id and maintenance_reminder_id = reminder_id;
  delete from public.maintenance_reminders where user_id = owner_id and id = reminder_id;
  if not found then raise exception 'No se pudo eliminar el mantenimiento.'; end if;
end;
$$;

create function public.delete_service_and_maintenance(
  service_id uuid, expected_amount numeric, reminders jsonb
) returns text language plpgsql security invoker set search_path = ''
as $$
declare
  item record;
begin
  perform 1 from public.service_records where id = service_id and user_id = auth.uid() for update;
  if not found then raise exception 'Servicio no disponible.'; end if;
  for item in select * from jsonb_to_recordset(reminders) as r(id uuid, status text, amount numeric)
  loop
    perform public.delete_maintenance_checked(item.id, service_id, item.status, item.amount);
  end loop;
  -- La FK restrict revierte la transacción si apareció otro mantenimiento.
  return public.delete_service_with_income(service_id, array[]::uuid[], true, expected_amount);
end;
$$;

revoke execute on function public.delete_maintenance_checked(uuid, uuid, text, numeric) from public, anon;
revoke execute on function public.delete_service_and_maintenance(uuid, numeric, jsonb) from public, anon;
grant execute on function public.delete_maintenance_checked(uuid, uuid, text, numeric) to authenticated;
grant execute on function public.delete_service_and_maintenance(uuid, numeric, jsonb) to authenticated;

-- Solo al crear el ingreso. Las ediciones de Finanzas conservan su categoría.
create or replace function public.set_traza_income_category()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  origin_id uuid := new.service_record_id;
  original_label text;
  type_name text;
begin
  if new.maintenance_reminder_id is not null then
    select m.service_record_id, m.original_service_label into origin_id, original_label
    from public.maintenance_reminders m
    where m.id = new.maintenance_reminder_id and m.user_id = new.user_id;
  end if;

  if origin_id is not null then
    select t.name into type_name
    from public.service_records s
    join public.service_types t on t.id = s.service_type_id and t.user_id = s.user_id
    where s.id = origin_id and s.user_id = new.user_id;
  elsif array_length(string_to_array(original_label, ' · '), 1) = 2 then
    -- Al conservar un mantenimiento sin servicio queda la etiqueta «cliente · tipo».
    type_name := split_part(original_label, ' · ', 2);
  end if;

  new.category := coalesce(nullif(trim(type_name), ''), new.category);
  return new;
end;
$$;

drop trigger if exists incomes_set_traza_category on public.incomes;
create trigger incomes_set_traza_category
before insert on public.incomes
for each row
when (new.service_record_id is not null or new.maintenance_reminder_id is not null)
execute function public.set_traza_income_category();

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
