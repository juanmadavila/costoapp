<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# CostoApp — contexto del proyecto

Antes de modificar código, lee `README.md`: documenta la lógica de negocio, el modelo de datos y las funcionalidades de la app.

Resumen mínimo:
- App de finanzas personales/profesionales en español (Next.js 16 App Router + React 19 + TypeScript + Tailwind v4 + Supabase Auth/Postgres con RLS + PWA).
- Casi toda la app vive en `app/page.tsx` (`'use client'`): login, recuperación de contraseña, dashboard de gastos e ingresos, presupuestos mensuales, meta de ingresos y compras en cuotas.
- Datos financieros en Supabase (`expenses`, `incomes`, `monthly_budgets`, `monthly_income_goals`; esquema en `supabase/schema.sql`). En `localStorage` solo van preferencias por usuario: moneda, categorías personalizadas y marca de última actividad (auto-logout a las 24 h).
- Toda consulta/escritura debe filtrar por `user_id`; la seguridad depende de las políticas RLS.
- `lib/supabase.ts` crea el cliente de forma perezosa y expone `isSupabaseConfigured`; si faltan `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` la app muestra `ConfigRequiredView` y no debe crashear.
- UI y textos en español. Usa tokens semánticos de `app/globals.css` (`bg-background`, `text-foreground`, etc.), no colores directos.
- No commitear `tsconfig.tsbuildinfo` ni `.next/`. Verificar con `pnpm exec tsc --noEmit`.
