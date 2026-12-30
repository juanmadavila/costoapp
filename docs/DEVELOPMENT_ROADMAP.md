
# Roadmap de desarrollo

## Etapa 0 — Documentación y diagnóstico

- [ ] Inspeccionar código actual.
- [ ] Validar documentación.
- [ ] Identificar reglas existentes.
- [ ] Ejecutar chequeo de tipos.
- [ ] Registrar errores preexistentes.

## Etapa 1 — Estructura visual

- [x] Crear layout centralizado reutilizando el layout autenticado existente.
- [x] Navegación entre Traza y Finanzas en escritorio.
- [x] Navegación usable en móvil mediante el menú existente y tarjetas adaptables.
- [x] Integrar módulo financiero existente sin alterar sus pantallas.
- [x] Dashboard inicial de Traza.
- [x] Mantener tema claro y oscuro.

## Etapa 2 — Clientes y tipos de servicio

- [x] Migración incremental para clientes y tipos de servicio con RLS.
- [x] Gestión de clientes: listado, búsqueda, alta, edición y eliminación.
- [x] Gestión de tipos: alta, edición y activación/desactivación para conservar historial.
- [ ] Validar persistencia.
- [ ] Validar aislamiento por usuario.

## Etapa 3 — Servicios

- [x] Formulario de servicio.
- [x] Listado.
- [x] Búsqueda y filtros.
- [x] Edición.
- [x] Historial por cliente.

## Etapa 4 — Mantenimientos

- [x] Programación.
- [x] Cálculo de fechas.
- [x] Listado de pendientes.
- [x] Estados calculados.
- [x] Reprogramación.
- [x] Marcar realizado.
- [x] Avisos en dashboard.

## Etapa 5 — Verificación

- [ ] Verificar finanzas existentes.
- [ ] Verificar autenticación.
- [ ] Verificar responsive.
- [ ] Verificar PWA.
- [ ] Verificar tema oscuro.
- [ ] Ejecutar chequeo TypeScript.
- [ ] Ejecutar build.

## Futuro — No implementar sin autorización

- Vinculación de gastos por servicio.
- Rentabilidad por cliente.
- Notificaciones externas.
- Agenda avanzada.
- Exportación de datos fuera del Excel mensual de ingresos y gastos.

## Registro de avance

Después de cada sesión:

- Actualizar tareas completadas.
- Registrar archivos modificados.
- Registrar decisiones tomadas.
- Registrar errores pendientes.
- Indicar el próximo paso concreto.

No marcar tareas como completadas sin verificar.

### Sesión 2026-12-26

- Etapa 1 implementada en `app/page.tsx`: acceso a Traza desde el menú autenticado, inicio de Traza con módulos del roadmap y retorno a Finanzas.
- Clientes y tipos quedan para etapa 2, servicios para etapa 3 y mantenimientos para etapa 4.
- No se agregó persistencia ni migración en esta etapa.
- Verificación: `npx tsc --noEmit` (correcto).
- Próximo paso: implementar migración incremental y CRUD de clientes y tipos de servicio (etapa 2).

### Sesión 2026-12-26 — Etapa 2

- Se agregó `supabase/migrations/202612260001_traza_clients_and_service_types.sql` y se consolidó el esquema en `supabase/schema.sql`.
- `app/page.tsx` ahora incluye pantallas de clientes y tipos, formularios, búsqueda, estados de carga/vacío, mensajes y operaciones por `user_id`.
- Los tipos se desactivan para conservarlos disponibles para historial futuro. Los clientes se eliminan con confirmación.
- No se cargan datos iniciales o de demostración automáticamente.
- `pnpm exec tsc --noEmit --incremental false` correcto. `pnpm build` correcto; se ejecutó fuera del sandbox porque este no captura la salida del proceso separado de TypeScript que Next necesita durante el build.
- La persistencia y RLS deben verificarse después de aplicar la migración en el proyecto Supabase del usuario.
- Próximo paso: aplicar la migración y validar operaciones con la cuenta de prueba antes de avanzar a servicios.

### Sesión 2026-12-26 — Etapa 3

- Se agregó `supabase/migrations/202612260002_service_records.sql`; requiere primero la migración `202612260001`.
- La pantalla de Servicios permite registrar, buscar, filtrar por cliente, tipo y fechas, editar registros y consultar el historial de cada cliente.
- Las relaciones verifican propiedad compartida con claves foráneas compuestas y RLS.
- No se aplicaron migraciones. La persistencia y el aislamiento quedan pendientes hasta que se ejecuten juntas en Supabase.
- Verificación: `pnpm exec tsc --noEmit --incremental false` y `pnpm build` correctos.

### Sesión 2026-12-26 — Etapa 4

- Se agregó `supabase/migrations/202612260003_maintenance_reminders.sql`; requiere aplicar antes las migraciones 001 y 002.
- Se puede programar un mantenimiento desde un servicio, listar pendientes y realizados, reprogramar y marcar como realizado.
- El inicio muestra vencidos, los de hoy y próximos. El estado se calcula comparando la fecha prevista con la fecha actual.
- La tabla usa RLS y una clave foránea compuesta para que el servicio relacionado pertenezca al mismo usuario.
- No se aplicó SQL. Verificación: `pnpm exec tsc --noEmit --incremental false` y `pnpm build` correctos.

### Ajuste de interfaz 2026-12-28

- Inicio de Traza usa un selector segmentado para Clientes, Servicios y Mantenimientos, con el estilo de Gastos/Ingresos de Finanzas. Cambia el contenido en la misma vista sin navegación a otra pantalla.
- Se quitó la pantalla independiente de tipos de servicio. Se pueden crear desde el selector del modal de registro de servicio; al guardar, el nuevo tipo queda seleccionado y los datos del formulario se conservan.
- Verificación: `pnpm exec tsc --noEmit --incremental false` y `pnpm build` correctos.
- Ajuste posterior: PostgreSQL requería `unique (id, user_id)` explícito en `service_records`; se añadió a la migración 002, al esquema consolidado y como paso idempotente en la migración 003 para bases donde 002 ya estaba aplicada.

### Sesión 2026-12-29 — Eliminación de servicios

- Se agregó la confirmación en `app/page.tsx`, la migración `202612290001_delete_service.sql` y su definición en `supabase/schema.sql`. Se actualizaron DATA_MODEL y TRAZA_MODULE.
- TypeScript y build correctos. PGlite verificó borrado simple, conservación, eliminación conjunta, reversión ante vínculos adicionales y aislamiento entre usuarios.
- Pendiente aplicar la migración en Supabase y validar la interfaz con la cuenta de prueba.

### Sesión 2026-12-29 — Monto cobrado por servicio

- Alta, edición e historial en `app/page.tsx`. Campo opcional en `supabase/schema.sql` y migración `202612290002_service_amount.sql`. Documentado en DATA_MODEL y TRAZA_MODULE.
- TypeScript y build correctos. PGlite verificó importes vacíos, cero, decimales, límite superior, rechazo de negativos y eliminación de servicios.
- Pendiente aplicar la migración en Supabase y validar el formulario en el navegador.

### Sesión 2026-12-29 — Ingresos vinculados

- Casilla y confirmaciones en `app/page.tsx`. Migración `202612290003_service_income.sql` y esquema consolidado. Actualizados BUSINESS_RULES, DATA_MODEL y TRAZA_MODULE.
- TypeScript y pruebas locales de sincronización, eliminación e importe desactualizado correctos.
- Pendiente aplicar las migraciones en orden y validar el flujo en la interfaz con la cuenta de prueba.

### Ajuste de cabecera de Traza

- En `app/page.tsx` se unificaron título y acción sobre el selector. Se documentó el patrón en `UI_UX_GUIDELINES.md`.
- TypeScript, build y renderizado aislado de las tres variantes correctos. Pendiente revisión visual en navegador.

### Filtros desplegables de Traza

- Panel compartido en `app/page.tsx` y comportamiento documentado en `TRAZA_MODULE.md`.
- TypeScript, build y pruebas aisladas de renderizado, fechas, estado, búsqueda y recordatorios conservados correctos. Pendiente revisión visual en móvil.

### Gestión de mantenimientos

- Edición en todos los estados y eliminación confirmada en `app/page.tsx`. Se actualizó `TRAZA_MODULE.md`.
- TypeScript y build correctos. La prueba local en PGlite confirmó que el servicio y el ingreso permanecen intactos. Pendiente revisión en navegador.

### Tarjetas de Mantenimientos

- Cabecera compartida en `app/page.tsx` y criterio registrado en `UI_UX_GUIDELINES.md`.
- TypeScript, build y renderizado aislado de los tres estados correctos. Pendiente revisión visual en navegador.

### Directorio paginado

- Tabla adaptable en `app/page.tsx` y comportamiento descrito en `TRAZA_MODULE.md`.
- TypeScript, build y renderizado aislado con 21 clientes correctos. Se verificaron búsquedas y reducción del número de páginas. Pendiente revisión visual en móvil.

### Ingresos por mantenimiento

- Actualizados `app/page.tsx`, `supabase/schema.sql`, migración `202612290004_maintenance_income.sql`, BUSINESS_RULES, DATA_MODEL y TRAZA_MODULE.
- TypeScript y build correctos. PGlite validó cobros independientes, fecha argentina, sincronización, eliminación con control de importes y conservación de mantenimientos con sus ingresos.
- Pendiente aplicar la migración y validar la interfaz en Supabase con la cuenta de prueba.

### Reportes y Excel mensual

- Nueva opción en `app/page.tsx`, panel en `components/reports.tsx`, consultas paginadas y agregación en `lib/report-data.ts`. `lib/report-excel.ts` carga write-excel-file bajo demanda para generar dos hojas .xlsx en el navegador (package.json y pnpm-lock.yaml).
- Actualizados PROJECT_CONTEXT y TRAZA_MODULE. Sin cambios de esquema para reportes.
- TypeScript y build correctos. Chrome con PWA y datos simulados a 375 px verificó navegación, cambio de período y Excel con 501 ingresos y un gasto. Se comprobaron fechas, importes y ausencia de fórmulas en el archivo.
- Pendiente verificar las relaciones de ingresos en el proyecto Supabase real.

### Selección de hojas del Excel mensual

- Casillas en `components/reports.tsx`, consultas selectivas en `lib/report-data.ts` y hojas opcionales en `lib/report-excel.ts`. Documentado en TRAZA_MODULE.
- TypeScript y build correctos. Chrome con datos simulados verificó las cuatro combinaciones y las consultas realizadas. Se revisaron las hojas y filas de los tres archivos. Pendiente validación con datos reales.

### Tipo de gasto en Reportes

- Se agregaron casillas Personal y Profesional en `components/reports.tsx` y el filtro en `lib/report-data.ts`. Documentado en TRAZA_MODULE.
- TypeScript y build correctos. Chrome con datos simulados verificó ambos tipos juntos, cada tipo por separado y la selección vacía.

### Tipo de ingreso en Reportes

- Filtro compartido en `components/reports.tsx`, consulta en `lib/report-data.ts` y columna Tipo en `lib/report-excel.ts`. Actualizados TRAZA_MODULE y BUSINESS_RULES.
- TypeScript y build correctos. Chrome con datos simulados verificó las selecciones y se validó la columna Tipo en cinco archivos Excel. Pendiente verificación con datos reales.

### Categorías por tipo de servicio

- Migración `202612290005_income_service_category.sql` y esquema consolidado. En `app/page.tsx` el selector reconoce los nombres exactos. Actualizados BUSINESS_RULES, TRAZA_MODULE y DATA_MODEL.
- TypeScript, build, pruebas de inserción y edición en PGlite y verificación de iconos en Chrome con datos ficticios correctos. Pendiente aplicar la migración en Supabase.

### Recordatorio de mantenimiento por WhatsApp

- Acción manual en `app/page.tsx`, normalización y borrador en `lib/maintenance-whatsapp.ts`. Documentado en TRAZA_MODULE.
- TypeScript, build y pruebas de números correctos. Chrome con datos ficticios a 375 px verificó enlaces, mensaje por vencimiento y edición sin teléfono. No se enviaron mensajes. Pendiente apertura con un teléfono real.

### Acciones de las tarjetas de Servicios

- Separación del historial y la programación en `app/page.tsx`. Actualizado UI_UX_GUIDELINES.
- TypeScript y build correctos. Separación verificada en Chrome a 1440, 1024 y 375 px.

### Alineación de WhatsApp

- Ajustado el pie de Mantenimientos en `app/page.tsx` y actualizado UI_UX_GUIDELINES. TypeScript y build correctos. Verificado en Chrome a 320, 375, 1024 y 1440 px.

- «Marcar realizado» y WhatsApp se alinean juntos a la derecha en `app/page.tsx`. Verificados ambos botones en los cuatro anchos, TypeScript y build.

### Lista compartida entre Finanzas y Traza

- En `app/page.tsx` se unificaron las opciones de alta de ingresos y servicios. Se documentó la creación de tipos en TRAZA_MODULE.
- TypeScript, build y prueba de Chrome con Supabase simulado correctos. Se verificaron opciones idénticas, cancelación sin escrituras y reutilización del tipo. Pendiente verificación con la cuenta real.

### Configuración de la cuenta

- Menú e integración en `app/page.tsx`, pantalla en `components/settings.tsx`, esquema y migración `202612300001_settings.sql`. Actualizados PROJECT_CONTEXT, BUSINESS_RULES, DATA_MODEL, TRAZA_MODULE y UI_UX_GUIDELINES.
- Tema, moneda y categorías en Supabase. El renombrado incluye el historial con confirmación. La desactivación conserva los registros.
- TypeScript y build correctos. PGlite verificó esquema completo, migración sobre datos previos, grupos, historial, duplicados y aislamiento. Chrome con datos simulados verificó preferencias, recarga, cancelación y filtros de altas en móvil y escritorio.
- Pendiente aplicar la migración en Supabase y abrir la aplicación en cada dispositivo con categorías locales para incorporarlas.

### Reactivación de categorías

- Acción Reactivar en `components/settings.tsx` y `app/page.tsx`. Esquema y migración `202612300002_reactivate_category.sql`. Actualizados DATA_MODEL y BUSINESS_RULES.
- TypeScript, build, aislamiento e historial en PGlite y selector de ingresos en Chrome con datos simulados correctos. Pendiente aplicar la migración en Supabase.

### Gráficos opcionales en Excel

- Casilla en `components/reports.tsx`, exportación en `lib/report-excel.ts` y generación diferida en `lib/report-charts.ts`. Documentados TRAZA_MODULE y PROJECT_CONTEXT.
- TypeScript y build correctos. Chrome con datos simulados verificó descargas con y sin gráficos, gráficos solos sin consultas de movimientos y períodos de uno y seis meses. Revisadas las hojas y la imagen incrustada. Pendiente validación en Excel de escritorio.
