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
