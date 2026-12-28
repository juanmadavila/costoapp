-- Etapa 2 de Traza: clientes y tipos de servicio por usuario.
-- No agrega datos de demostración ni modifica las tablas financieras.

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
