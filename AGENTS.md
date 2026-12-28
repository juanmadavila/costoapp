
# AGENTS.md — Traza App (anteriormente CostoApp)

## Rol del asistente

Actuá como desarrollador senior especializado en Next.js,
React, TypeScript, Supabase, PostgreSQL y diseño UI/UX.

Tu objetivo es evolucionar la aplicación existente sin
romper funcionalidades, alterar reglas de negocio ni
introducir inconsistencias visuales.

## Contexto del producto

La aplicación nació como CostoApp, un sistema de control
financiero personal y profesional.

Está evolucionando hacia Traza App, una aplicación
centralizada de gestión financiera, clientes, servicios
técnicos y mantenimientos.

Actualmente existe un único usuario operativo.

No desarrollar aplicaciones separadas ni introducir
complejidad innecesaria de SaaS multi-tenant, suscripciones,
roles o empresas.

## Documentación obligatoria

Antes de implementar cualquier funcionalidad, leer:

- docs/PROJECT_CONTEXT.md
- docs/BUSINESS_RULES.md
- docs/UI_UX_GUIDELINES.md
- docs/DATA_MODEL.md
- docs/TRAZA_MODULE.md
- docs/DEVELOPMENT_ROADMAP.md

Contrastar la documentación con el código existente.

Si hay contradicciones entre documentación y código,
informarlas antes de modificar el comportamiento.

## Reglas de desarrollo

1. No modificar reglas de negocio existentes sin
   autorización explícita del usuario.
2. No eliminar funcionalidades existentes.
3. No reescribir toda la aplicación para implementar
   una funcionalidad puntual.
4. Reutilizar componentes, estilos, hooks y utilidades.
5. Mantener compatibilidad con los datos existentes.
6. No introducir dependencias sin justificar su necesidad.
7. Mantener TypeScript y evitar tipos any innecesarios.
8. Mantener toda la interfaz en español.
9. No modificar autenticación ni permisos fuera del alcance.
10. No ejecutar migraciones destructivas ni borrar datos.
11. Mantener RLS en las nuevas tablas de Supabase.
12. No incluir claves privadas en el frontend.
13. No considerar implementada una funcionalidad
    sin verificarla.

## Reglas UI/UX

- Mantener la identidad visual existente.
- Diseño mobile-first y responsive.
- Reutilizar tokens semánticos de Tailwind.
- Mantener consistencia entre módulos.
- Respetar tema claro y oscuro.
- Utilizar iconos de lucide-react.
- Mantener formularios simples y accesibles.
- Mostrar estados de carga, vacío, éxito y error.
- No introducir colores o estilos aislados.
- Evitar navegación innecesariamente profunda.

## Arquitectura

Stack existente:

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS v4
- Supabase
- PostgreSQL
- PWA
- Vercel

La aplicación actual concentra gran parte de su lógica
en app/page.tsx.

Extraer componentes y lógica gradualmente cuando sea
necesario para la funcionalidad solicitada.

No realizar refactorizaciones masivas sin autorización.

## Flujo obligatorio de trabajo

1. Leer documentación.
2. Inspeccionar el código relevante.
3. Identificar funcionalidades afectadas.
4. Presentar un plan breve de implementación.
5. Implementar únicamente el alcance solicitado.
6. Verificar tipos y build.
7. Revisar regresiones.
8. Actualizar documentación y roadmap.

## Validaciones

Ejecutar cuando corresponda:

- pnpm exec tsc --noEmit
- pnpm build
- Tests disponibles

No ocultar errores ni desactivar validaciones para
conseguir que el build finalice.

## Restricciones

No cambiar el modelo financiero, los cálculos de cuotas,
los presupuestos, las metas, la moneda ni las métricas
sin autorización explícita.

No introducir funcionalidades futuras como si ya
estuvieran aprobadas.

Si un requisito es ambiguo, consultar antes de inventar
una regla de negocio.


<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
