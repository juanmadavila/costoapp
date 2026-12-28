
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

La aplicación conserva sus finanzas existentes.

La vinculación de ingresos y gastos con servicios
es una mejora futura, no parte del MVP inicial.

No generar movimientos financieros automáticamente.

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
