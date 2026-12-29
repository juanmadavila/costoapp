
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
