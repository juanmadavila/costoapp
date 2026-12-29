
-- Importe informativo del servicio. NULL indica que no se cargó.
alter table public.service_records
  add column if not exists amount_charged numeric(12, 2)
  check (amount_charged between 0 and 9999999999.99);
