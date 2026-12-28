-- Etapa 4 de Traza: mantenimientos asociados a un servicio realizado.
-- Requiere 202612260001_traza_clients_and_service_types.sql y
-- 202612260002_service_records.sql.

-- PostgreSQL requiere una clave única explícita para la relación compuesta
-- (service_record_id, user_id), aunque service_records.id sea la PK.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.service_records'::regclass
      and conname = 'service_records_id_user_id_unique'
  ) then
    alter table public.service_records
      add constraint service_records_id_user_id_unique unique (id, user_id);
  end if;
end;
$$;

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
