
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
- amount_charged: numeric(12, 2) opcional, no negativo. NULL indica monto sin cargar.
- recommendations: text opcional
- created_at
- updated_at

### maintenance_reminders

- id: uuid
- user_id: uuid
- service_record_id: uuid opcional si se eliminó el servicio
- original_service_label: texto con cliente y tipo al conservar el mantenimiento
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

La migración `202612290001_delete_service.sql` agrega la función
`delete_service_record` con permisos del usuario y RLS. Recibe los IDs
confirmados y elimina o desvincula los recordatorios en la misma transacción.
Se mantiene la clave foránea restrictiva para los vínculos existentes.

La migración `202612290003_service_income.sql` incorpora
`service_records.register_income` (false para filas anteriores) e
`incomes.service_record_id` opcional y único con FK compuesta por usuario.
Los disparadores sincronizan las filas dentro de la misma transacción bajo RLS.
`delete_service_with_income` valida el importe confirmado antes de borrar.

La migración `202612290004_maintenance_income.sql` requiere las migraciones
anteriores de Traza. Agrega `amount_charged` y `register_income` a
`maintenance_reminders` e `incomes.maintenance_reminder_id` único con FK por
usuario. Un ingreso puede pertenecer a un servicio o a un mantenimiento.
Las funciones de eliminación validan el estado y el importe confirmado.

La migración `202612290005_income_service_category.sql` requiere la 004.
El disparador previo a la inserción de ingresos vinculados consulta el tipo
del servicio bajo RLS. Si el mantenimiento conserva solo la etiqueta original,
recupera el tipo cuando el separador es inequívoco. Si no puede determinarlo,
conserva la categoría genérica. No modifica filas anteriores.

## Preferencias y categorías

Aplicar `supabase/migrations/202612300001_settings.sql` después de la 005 de Traza.
`user_settings` almacena la moneda y el tema por usuario. `user_categories`
guarda los nombres por grupo, estado y nombres anteriores. Ambas tablas usan RLS.
`load_user_settings` importa opciones predeterminadas, locales, de movimientos y
tipos de servicio al iniciar sesión o recargar. La preferencia de moneda existente
en la cuenta prevalece. Los nombres anteriores no vuelven a importarse.
`manage_category` verifica usuario y nombre esperado y actualiza el grupo en una
transacción. Los registros financieros mantienen sus categorías de texto.

Después de Configuración, aplicar `202612300002_reactivate_category.sql`.
La función `reactivate_category` valida el propietario, el nombre y el estado
inactivo antes de reactivar la categoría y el tipo asociado en una transacción.
