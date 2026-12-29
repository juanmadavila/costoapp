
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
