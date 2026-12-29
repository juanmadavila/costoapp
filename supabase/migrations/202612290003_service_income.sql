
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
