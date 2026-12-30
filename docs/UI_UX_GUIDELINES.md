
# UI/UX Guidelines

## Principios

- Una sola identidad visual para toda la aplicación.
- Mobile-first.
- Interfaz limpia, profesional y minimalista.
- Priorizar velocidad de uso.
- Reducir pasos para registrar trabajos.
- Mantener consistencia entre módulos.
- No introducir estilos visuales independientes.

## Identidad

- Color primario: esmeralda.
- Primario actual: #10b981.
- Tipografía: Geist.
- Iconografía: lucide-react.
- Tarjetas con bordes suaves.
- Espaciado consistente.
- Tema claro y oscuro.

Consultar app/globals.css antes de definir estilos.

Utilizar tokens semánticos existentes:
- bg-background
- text-foreground
- text-muted-foreground
- border-border
- bg-primary
- text-primary-foreground

No hardcodear colores si existe un token equivalente.

## Navegación desktop

Sidebar con:

- Inicio
- Servicios
- Clientes
- Mantenimientos
- Finanzas
- Ajustes

## Navegación mobile

Barra inferior con:

- Inicio
- Servicios
- Mantenimientos
- Finanzas

Acceder a clientes desde Servicios o Inicio.
Acceder a ajustes desde el encabezado.

## Dashboard

Mostrar:

1. Resumen financiero mensual.
2. Mantenimientos próximos y vencidos.
3. Últimos servicios.
4. Acciones rápidas.

Acciones rápidas:
- Nuevo servicio.
- Nuevo gasto.
- Nuevo ingreso.
- Nuevo cliente.

## Formularios

- Labels visibles.
- Fecha actual por defecto cuando corresponda.
- Validaciones junto al campo.
- Botones táctiles de tamaño adecuado.
- No perder datos al crear un cliente desde
  el formulario de servicio.
- Mostrar errores de guardado.
- Evitar envíos duplicados.
- Confirmar operaciones destructivas.

## Estados visuales

Toda pantalla debe contemplar:
- Cargando.
- Sin datos.
- Error.
- Datos disponibles.

## Mantenimientos

- Rojo: vencido.
- Ámbar: próximo.
- Verde: realizado.
- Neutro: programado.

No depender únicamente del color para comunicar
el estado. Incluir siempre texto descriptivo.

## Componentes reutilizables

Priorizar reutilización de:
- AppShell
- Sidebar
- BottomNavigation
- PageHeader
- SummaryCard
- EmptyState
- FormField
- Modal
- StatusBadge
- ServiceCard
- MaintenanceCard

Los nombres son orientativos. Inspeccionar los
componentes existentes antes de crear nuevos.

## Responsive

- Mobile: una columna.
- Tablet: una o dos columnas según contenido.
- Desktop: sidebar y contenido principal.
- Evitar scroll horizontal.
- Mantener acciones principales accesibles.

## Restricciones

No rediseñar pantallas existentes sin autorización.
No cambiar la paleta por módulo.
No incorporar librerías visuales sin necesidad.
No mezclar distintos estilos de botones y tarjetas.

En Traza, el título de la sección activa y su acción principal van encima
del selector, como en Finanzas. Se omiten subtítulos y encabezados repetidos.

Las tarjetas de Servicios y Mantenimientos comparten cabecera con tipo,
fecha, cliente e iconos de edición y eliminación. La agenda muestra
el estado y la acción de completar en el pie.

En Servicios, las acciones del pie se apilan en móvil y se separan
en escritorio, con salto de línea si el nombre del cliente es largo.

En Mantenimientos, «Marcar realizado» y WhatsApp se agrupan a la derecha del pie de la tarjeta.

Configuración está en el menú junto a Traza, Finanzas y Reportes. Incluye solo
apariencia clara u oscura, moneda y gestión de categorías por grupo. Mostrar
las inactivas con texto y pedir confirmación al renombrar o desactivar.
