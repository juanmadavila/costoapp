
# Módulo Traza — Servicios y mantenimientos

## Objetivo

Permitir al usuario registrar trabajos realizados
para sus clientes y recordar futuros mantenimientos.

Todo dentro de la aplicación financiera existente.

## Requisitos del cliente

- Seleccionar tipo de servicio.
- Poder agregar nuevos tipos de servicio.
- Registrar fecha del trabajo.
- Registrar nombre del cliente.
- Describir el trabajo realizado.
- Registrar sugerencias o trabajos futuros.
- Programar un recordatorio de mantenimiento.
- Indicar en cuánto tiempo debe realizarse.
- Indicar qué trabajo se deberá realizar.
- Indicar el tipo de trabajo.

## Tipos iniciales

- Electricidad.
- Grow.
- Parquización y piletas.

## Propuesta funcional

### Clientes

- Crear cliente.
- Editar cliente.
- Buscar cliente.
- Consultar historial de servicios.
- Consultar mantenimientos pendientes.

Datos:
- Nombre.
- Teléfono opcional.
- Dirección opcional.
- Observaciones opcionales.

### Servicios

Formulario:

- Fecha.
- Cliente.
- Tipo de servicio.
- Trabajo realizado.
- Monto cobrado opcional, editable y visible en el historial. Usa la moneda de visualización.
- Recomendaciones.
- Programar mantenimiento: sí/no.

La fecha actual se propone por defecto.

Permitir crear un cliente sin perder el contenido
del formulario de servicio.

### Mantenimiento

Cuando se activa la opción:

- Fecha del próximo mantenimiento.
- Plazo en días, semanas o meses.
- Tipo de servicio.
- Trabajo recomendado.

Calcular automáticamente la fecha según el plazo.
Permitir modificar la fecha manualmente.

### Lista de mantenimientos

Mostrar:

- Cliente.
- Tipo de servicio.
- Trabajo pendiente.
- Fecha prevista.
- Estado.

Ordenar por vencimiento.

Acciones propuestas:
- Editar.
- Reprogramar.
- Marcar realizado.
- Cancelar.
- Consultar servicio original.

## Estados visuales

- Programado.
- Próximo.
- Vencido.
- Realizado.
- Cancelado.

Próximo y vencido se calculan según fecha.

El umbral de próximo vencimiento debe definirse
antes de implementar.

## Notificaciones

Primera versión:
- Recordatorios dentro de la aplicación.
- Contador en navegación.
- Avisos en dashboard.

Fuera de alcance:
- WhatsApp automático.
- Correos automáticos.
- Push notifications.
- Integraciones externas.

## Integración financiera

«Registrar ingreso» se activa al crear un servicio. Con monto positivo
genera un ingreso cuya categoría es el tipo de servicio, con el cliente como fuente,
el trabajo como descripción y la fecha del servicio. No hay carga retroactiva.
Monto y fecha se sincronizan en ambos sentidos. Cambiar el cliente o el
trabajo actualiza la fuente o descripción correspondiente. Las ediciones
de texto en Finanzas no modifican la ficha técnica.

Eliminar el servicio, desmarcar la casilla o quitar el monto elimina el
ingreso vinculado previa confirmación. Borrar el ingreso en Finanzas
conserva el servicio y su monto, y desmarca la casilla.

## Criterios de aceptación

- Se puede registrar un servicio.
- Se puede crear un tipo personalizado.
- Se puede asociar un cliente.
- Se puede consultar el historial.
- Se puede programar un mantenimiento.
- Se puede consultar su vencimiento.
- Se puede marcar como realizado.
- Las funcionalidades financieras siguen funcionando.
- La interfaz mantiene la identidad visual.

## Eliminación de servicios

La papelera pide confirmación. Si hay mantenimientos, muestra todos los
estados y permite conservarlos en la agenda o eliminarlos junto al servicio.
Al conservarlos se guarda el nombre del cliente y el tipo en ese momento.
Los pendientes se pueden reprogramar o completar sin reasignarlos.

## Filtros de agenda e historial

Los paneles se inician plegados y muestran el número de filtros activos.
En Mantenimientos se combinan estado, cliente, tipo, fecha prevista
(desde y hasta inclusive) y búsqueda por cliente, tipo o trabajo previsto.
Los recordatorios sin servicio se comparan por los nombres originales.
Limpiar filtros conserva la pestaña de estado seleccionada.

## Edición y eliminación de mantenimientos

Editar permite cambiar el servicio relacionado, la fecha prevista y el trabajo
sin alterar el estado ni la fecha de realización. Eliminar pide confirmación
y borra únicamente el mantenimiento elegido. Se conservan el servicio,
su ingreso y los demás recordatorios.

## Directorio de clientes

Tabla en escritorio y lista en móvil con nombre, teléfono, dirección,
notas y acciones. La búsqueda por nombre, teléfono o dirección se aplica
a los clientes cargados antes de paginar de a 10 y vuelve a la primera página.

## Cobro de mantenimientos

«Programar mantenimiento» en una tarjeta de servicio preselecciona ese servicio.
El importe es opcional y «Registrar ingreso» está activo para altas nuevas.
Al marcar realizado se registra el cobro positivo en Finanzas si corresponde.
También se puede cargar el monto al editar un mantenimiento realizado.

Eliminar el mantenimiento, quitar el monto o desmarcar la casilla pide
confirmación si se elimina un ingreso. Borrar un servicio conservando sus
mantenimientos preserva sus ingresos. El borrado conjunto muestra los importes
antes de eliminar los registros en una sola transacción.

## Reportes

Se accede desde el menú principal. Los gráficos incluyen ingresos vinculados
a servicios o mantenimientos por fecha de ingreso. Se puede consultar el mes
seleccionado o los últimos 3, 6 o 12 meses hasta ese mes inclusive.
Se suman los cobros en centavos y se ordenan los clientes y tipos de servicio
por monto. Los cobros sin servicio de origen disponible se identifican aparte
y se incluyen en los totales. Se requieren las migraciones de ingresos
de servicios y mantenimientos para consultar las relaciones.

El Excel se genera a pedido con ingresos, gastos o ambos del mes elegido,
independientemente del alcance de los gráficos. Cada cuota se muestra
en el mes registrado. La moneda indicada es la de visualización, sin conversión.

Ingresos y Gastos aparecen marcados y Gráficos estadísticos desmarcado.
La descarga genera una hoja por cada opción seleccionada. Es posible
descargar solo gráficos. Se requiere al menos una opción.
La hoja Gráficos reutiliza el período del panel sin consultar movimientos
adicionales. Incluye una imagen con totales, cinco primeros puestos de cada
ranking y evolución para períodos de varios meses. Debajo incluye tablas
numéricas completas. Los filtros de movimientos no afectan esta hoja.

El filtro Personal y Profesional se aplica a los movimientos seleccionados.
Ambas hojas incluyen la columna Tipo. Los ingresos se clasifican según su
vínculo con Traza y los gastos conservan el tipo registrado.

## Recordatorio manual por WhatsApp

En mantenimientos pendientes con cliente vinculado, WhatsApp abre un borrador
con nombre, fecha y hasta 300 caracteres del trabajo previsto. Si venció,
propone reprogramar. El usuario revisa y envía el mensaje en WhatsApp.
Los teléfonos locales se interpretan como móviles argentinos con código
de área. Para otros países usar el formato internacional con + o 00.
Si falta el número o el formato no es válido, se ofrece editar el cliente.

## Lista común de categorías

Los formularios de ingresos y servicios comparten las categorías predeterminadas,
las personalizadas de la cuenta, las recuperadas de los ingresos y los tipos
activos de Traza. Se ordenan por nombre y se omiten duplicados por mayúsculas
o espacios exteriores. Si existe un tipo, se usa su nombre.
Al guardar un servicio con una categoría sin tipo, primero se crea el tipo en
Supabase y después se guarda el servicio. El tipo queda disponible si falla el
segundo paso. Los tipos inactivos se conservan en sus registros anteriores.
Las categorías de más de 100 caracteres no pueden crear tipos de servicio.
