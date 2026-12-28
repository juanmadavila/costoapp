
# Modelo de datos

## Fuente de verdad

Consultar supabase/schema.sql y las migraciones
aplicadas antes de modificar el esquema.

## Tablas financieras existentes

- expenses
- incomes
- monthly_budgets
- monthly_income_goals

## Tablas propuestas para Traza

### clients

- id: uuid
- user_id: uuid
- name: text
- phone: text opcional
- address: text opcional
- notes: text opcional
- created_at
- updated_at

### service_types

- id: uuid
- user_id: uuid
- name: text
- active: boolean
- created_at
- updated_at

Tipos iniciales:
- Electricidad
- Grow
- Parquización y piletas

El usuario puede agregar tipos personalizados.

### service_records

- id: uuid
- user_id: uuid
- client_id: uuid
- service_type_id: uuid
- service_date: date
- work_performed: text
- recommendations: text opcional
- created_at
- updated_at

### maintenance_reminders

- id: uuid
- user_id: uuid
- service_record_id: uuid
- due_date: date
- planned_work: text
- status: pending | completed | cancelled
- completed_at: timestamp opcional
- created_at
- updated_at

## Relaciones propuestas

- Un cliente tiene muchos servicios.
- Un tipo de servicio tiene muchos registros.
- Un servicio puede tener recordatorios.
- Todos los registros pertenecen al usuario.

## Reglas de implementación

- Aplicar RLS a todas las tablas nuevas.
- Validar que las relaciones pertenezcan
  al mismo usuario.
- Agregar índices para consultas frecuentes.
- Evitar borrados en cascada que destruyan
  historiales sin autorización.
- Crear migraciones incrementales.
- No ejecutar migraciones destructivas.
- Mantener los datos financieros existentes.

## Estados calculados

Vencido y próximo se calculan a partir de due_date
y la fecha actual.

No necesitan persistirse como estados independientes.

## Estado

`clients` y `service_types` se implementan en
`supabase/migrations/202612260001_traza_clients_and_service_types.sql`.
`service_records` se implementa en
`supabase/migrations/202612260002_service_records.sql`.
`maintenance_reminders` se implementa en
`supabase/migrations/202612260003_maintenance_reminders.sql`.

Los tipos de servicio se desactivan con `active = false`
para conservar referencias de historial. No se insertan
tipos iniciales automáticamente.

Los registros de servicio validan que cliente y tipo
pertenezcan al mismo `user_id` mediante claves foráneas
compuestas, además de las políticas RLS.

Los mantenimientos validan que el servicio relacionado
pertenezca al mismo `user_id`. El vencimiento se calcula
comparando `due_date` con la fecha actual y no se persiste.
