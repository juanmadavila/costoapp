-- Etapa 3 de Traza: historial de trabajos realizados.
-- Requiere 202612260001_traza_clients_and_service_types.sql.
-- Las claves foráneas compuestas impiden vincular datos de otro usuario.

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
