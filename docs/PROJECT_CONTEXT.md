
# Contexto del proyecto

## Producto

Nombre original: CostoApp.
Nombre propuesto: Traza App.

Aplicación web instalable como PWA para centralizar
la gestión financiera personal y profesional, los
clientes, los servicios realizados y los próximos
mantenimientos.

Actualmente tiene un único usuario operativo.

## Funcionalidades existentes

- Inicio de sesión y recuperación de contraseña.
- Registro, edición y eliminación de gastos.
- Clasificación de gastos personales y profesionales.
- Registro de ingresos.
- Categorías predeterminadas y personalizadas.
- Compras en cuotas mensuales.
- Presupuestos mensuales por tipo de gasto.
- Metas mensuales de ingresos.
- Filtros y búsqueda.
- Resumen financiero mensual.
- Distribución por categoría.
- Selector de moneda ARS/EUR.
- Configuración de tema claro u oscuro, moneda y categorías por usuario en Supabase.
- Instalación como PWA.

## Arquitectura actual

Frontend:
- Next.js 16 App Router.
- React 19.
- TypeScript.
- Tailwind CSS v4.

Backend y persistencia:
- Supabase.
- PostgreSQL.
- Supabase Auth.
- Row Level Security.

Otros:
- Vercel Analytics.
- lucide-react.
- @ducanh2912/next-pwa.

## Archivos relevantes

- app/page.tsx: aplicación actual, vistas y handlers.
- components/settings.tsx: preferencias y gestión de categorías.
- app/layout.tsx: metadata y fuentes.
- app/globals.css: tokens y temas.
- lib/supabase.ts: cliente Supabase diferido.
- supabase/schema.sql: esquema de base de datos.
- public/: assets y manifest.

## Limitaciones conocidas

- Gran parte de la lógica vive en app/page.tsx.
- No hay tests automatizados.
- Reportes exporta ingresos y gastos de un mes a Excel. No hay exportación CSV.
- Los gráficos de Traza se pueden incluir en el Excel para períodos de 1, 3, 6 o 12 meses.
- Algunos errores de guardado no muestran feedback.
- El build ignora errores de TypeScript.
- No existe registro público de usuarios.

Estas limitaciones no autorizan cambios automáticos.
Resolverlas únicamente cuando estén dentro del alcance.

## Evolución propuesta

Centralizar finanzas, clientes, servicios técnicos
y recordatorios de mantenimiento en una sola app.

No crear una segunda aplicación ni una segunda
base de datos para el módulo de servicios.
