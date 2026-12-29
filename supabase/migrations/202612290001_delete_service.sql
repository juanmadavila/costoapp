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
