# CostoApp · Control de gastos

CostoApp es una aplicación web (instalable como PWA) de control financiero personal y profesional, en español. Permite registrar **gastos** (clasificados como Profesionales o Personales) e **ingresos**, y ofrece resúmenes mensuales con presupuestos, metas y distribución por categoría.

Este documento describe la lógica de negocio, las funcionalidades y las decisiones técnicas de la app, para dar contexto a cualquier IA o persona desarrolladora.

---

## 1. Stack y arquitectura

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 16 (App Router) + React 19 |
| Lenguaje | TypeScript |
| Estilos | Tailwind CSS v4 + tokens semánticos en `app/globals.css` |
| Backend / Auth | Supabase (Postgres + Auth + Row Level Security) |
| PWA | `@ducanh2912/next-pwa` (manifest en `public/manifest.json`) |
| Analítica | Vercel Analytics (solo producción) |
| Iconografía | `lucide-react` |

Estructura relevante:

- `app/page.tsx` — **monolito cliente** (`'use client'`) con toda la app: vistas de login/recuperación, dashboard de gastos e ingresos, modales y handlers contra Supabase.
- `app/layout.tsx` — fuentes (`Geist`, `Geist Mono`, `DM Serif Display`), metadata, viewport, lang `es`.
- `app/globals.css` — tema claro/oscuro con tokens semánticos (primario esmeralda `#10b981`).
- `lib/supabase.ts` — cliente Supabase **perezoso** y flag `isSupabaseConfigured`; importar el módulo nunca lanza error.
- `supabase/schema.sql` — esquema completo de base de datos (tablas, triggers y políticas RLS).
- `components/ui/button.tsx` — único componente shadcn/ui presente.
- `public/` — íconos, manifest y assets.

Variables de entorno requeridas (todas públicas, `NEXT_PUBLIC_`):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` (disponible en el entorno, sin uso en el código actual)

Si faltan las dos primeras, la app no crashea: muestra la vista `ConfigRequiredView` ("Falta conectar Supabase") con las variables faltantes.

---

## 2. Modelo de datos (Postgres + Supabase)

Definido en `supabase/schema.sql`. Todas las tablas tienen RLS activado y políticas que restringen cada operación a `auth.uid() = user_id`.

### `expense_type` (enum)
Valores: `'Profesional'`, `'Personal'`.

### `expenses`
| Columna | Notas |
| --- | --- |
| `id` uuid PK | `gen_random_uuid()` |
| `user_id` uuid FK → `auth.users` | `on delete cascade` |
| `spent_on` date | fecha del gasto (o de la cuota) |
| `description` text | obligatoria, no vacía |
| `category` text | obligatoria, no vacía |
| `type` expense_type | Profesional / Personal |
| `amount` numeric(12,2) | > 0 |
| `project` text | libre; **solo se guarda para tipo Profesional** |
| `notes` text | libre |
| `installment_group_id` uuid | agrupa las cuotas de una misma compra |
| `installment_number` int | número de cuota (1..N) |
| `installment_count` int | total de cuotas |
| `created_at` / `updated_at` | trigger `set_updated_at()` |

Índices: `(user_id, spent_on desc)`, `(user_id, type)`.

### `incomes`
`id`, `user_id`, `received_on` (date), `description`, `category`, `amount` (>0), `source`, `notes`, `created_at`, `updated_at`.
Índices: `(user_id, received_on desc)`, `(user_id, category)`.

### `monthly_budgets`
Presupuesto de gasto **por mes y por tipo**. PK compuesta `(user_id, month, type)`; `month` es date con día 1 (se envía como `YYYY-MM-01`); `amount` > 0.

### `monthly_income_goals`
Meta de ingresos **por mes**. PK `(user_id, month)`; `amount` > 0.

Todas las tablas actualizan `updated_at` con el trigger `public.set_updated_at()`.

---

## 3. Lógica de negocio y funcionalidades

### 3.1 Autenticación y sesión
- **Solo inicio de sesión** con email + contraseña (Supabase Auth). No hay pantalla de registro: las cuentas se crean desde Supabase. El login muestra "Correo o contraseña incorrectos." ante cualquier error.
- **Recuperación de contraseña**: enlace mágico vía `resetPasswordForEmail`. Al volver con el evento `PASSWORD_RECOVERY`, se muestra `PasswordRecoveryView` para definir una nueva contraseña (mínimo 6 caracteres, doble confirmación), luego se hace `signOut()` y se avisa "Contraseña actualizada".
- **Sesión**: al montar se usa `getSession()` + `onAuthStateChange()`. `authReady` evita parpadeos antes de conocer la sesión.
- **Auto-logout por inactividad**: se guarda la última actividad en `localStorage` (`costoapp-last-seen`), actualizada en `pointerdown`, `keydown` y `scroll`. Cada 60 s se comprueba; si pasaron más de **24 horas** (`INACTIVITY_TIMEOUT_MS`), se cierra sesión.
- Toda consulta/escritura filtra por `user_id` en el cliente; la seguridad real la garantiza RLS.

### 3.2 Gastos
- Campos del formulario: descripción, importe, fecha, tipo (`Profesional`/`Personal`), categoría, proyecto/cliente (solo Profesional), notas.
- Crear, editar y eliminar. El estado local se actualiza de forma optimista **solo si Supabase no devuelve error** (los errores de escritura se ignoran silenciosamente salvo `window.alert` al fallar un borrado).
- **Categorías por defecto**:
  - Profesional: Materiales e insumos, Mano de obra, Herramientas, Transporte, Servicios, Otros.
  - Personal: Vivienda, Alimentación, Educación, Ropa, Transporte, Salud, Salidas, Otros.
- **Categorías personalizadas**: se pueden agregar desde el formulario (`+ Agregar categoría`), se normalizan (trim, espacios colapsados, primera letra mayúscula) y se guardan en `localStorage` por usuario (`costoapp-expense-categories:<userId>`). Además, al cargar gastos, las categorías ya existentes en datos se incorporan a las opciones.
- Tras cambiar el tipo en el formulario, la categoría se reinicia a la primera del tipo y se limpia el proyecto si pasa a Personal.

### 3.3 Compra en cuotas mensuales
- Disponible **solo al crear** un gasto (no al editar): checkbox "Compra en cuotas mensuales", cantidad entre **2 y 48**, con vista previa del importe por mes.
- El importe total se reparte en centavos: las primeras cuotas reciben 1 centavo extra si hay resto (`splitAmountIntoInstallments`).
- Se insertan N filas de `expenses`, una por cuota:
  - `spent_on` = fecha elegida + i meses, ajustando el día al último día del mes destino si hace falta (p. ej. 31 ene → 28/29 feb).
  - Mismo `installment_group_id` (uuid v4 generado con `crypto.randomUUID()`).
  - `installment_number` (1..N) e `installment_count` (N).
- Validación: el importe total en centavos debe ser ≥ cantidad de cuotas (evita cuotas en cero).
- Cada cuota aparece en el mes que le corresponde y cuenta como gasto de ese mes (tipo y presupuesto incluidos).
- **Eliminar**: si la fila pertenece a un grupo de cuotas, el diálogo permite elegir "Esta cuota" (solo esa fila) o "Todas las cuotas" (borra por `installment_group_id`).
- **Editar** una cuota modifica únicamente esa fila; el importe editado es el de esa cuota y no se reparte el grupo.

### 3.4 Ingresos
- Campos: descripción, importe, fecha, categoría, fuente, notas.
- Categorías por defecto: Salario, Freelance, Ventas, Inversiones, Bonos, Otros. Se pueden agregar categorías personalizadas desde el formulario; se persisten en `localStorage` por usuario (`costoapp-income-categories:<userId>`).
- Crear, editar y eliminar (el borrado pide confirmación con `window.confirm`).

### 3.5 Presupuestos y metas
- **Presupuesto mensual de gasto** por tipo (Profesional / Personal), editable desde las tarjetas de resumen. Se guarda con `upsert` sobre `(user_id, month, type)` para el mes seleccionado; también se puede "Eliminar límite".
- **Meta de ingresos mensual** por mes, editable desde la tarjeta "Meta de ingresos" (`upsert` sobre `(user_id, month)`); también se puede eliminar.
- La UI muestra el progreso (`gastado / presupuesto` u `objetivo / ingresos`), el porcentaje redondeado y barra de progreso; si supera el 100 %, la barra se pinta en rojo.

### 3.6 Filtros, selección de mes y métricas
- Selector de mes (`<input type="month">`, formato `YYYY-MM`); al cambiarlo se recargan gastos, ingresos, presupuestos y meta de ese mes.
- Módulos: **Gastos** e **Ingresos** (los filtros de búsqueda/categoría/tipo se resetean al cambiar de módulo).
- Filtros de gastos: tipo (`Todos` / `Profesional` / `Personal`), categoría, y búsqueda de texto sobre descripción + proyecto.
- Filtros de ingresos: categoría y búsqueda sobre descripción + fuente.
- Orden: fecha descendente.
- Métricas del módulo Gastos:
  - `expenseTotal` = suma de gastos **filtrados** (respeta tipo, categoría y búsqueda).
  - `professionalTotal` y `personalTotal` = totales del **mes completo** por tipo (sin filtros), usados para presupuestos.
  - Distribución por categoría: top 4 de los gastos filtrados.
- Métricas del módulo Ingresos:
  - `incomeTotal` = suma de ingresos filtrados.
  - `netTotal` = `incomeTotal - expenseTotal` (balance neto; "Flujo positivo/negativo del mes").
  - Distribución por categoría: top 4 de los ingresos filtrados.
- Las listas muestran badges de categoría, fecha (formato `es-ES`, día y mes corto), cuota ("Cuota X de Y") y proyecto/fuente cuando existen.

### 3.7 Moneda, tema y preferencias
- **Moneda**: `ARS` (por defecto) o `EUR`, conmutable desde el menú de navegación. Solo cambia el formato (`Intl.NumberFormat` con `es-AR`/`es-ES`); **no hay conversión de divisas**. Se guarda en `localStorage` por usuario (`costoapp-currency:<userId>`).
- **Tema claro/oscuro**: toggle que alterna la clase `dark` en `<html>`; no se persiste entre recargas.
- El precio se muestra con `money.format(...)`; en los inputs el importe es numérico sin símbolo.

### 3.8 Vistas y navegación
1. `ConfigRequiredView` — si faltan las variables de Supabase.
2. `LoginView` — login + recuperación de contraseña.
3. `PasswordRecoveryView` — definición de nueva contraseña.
4. Dashboard — header con menú (tema, moneda, cerrar sesión), resumen mensual, pestañas Gastos/Ingresos, selector de mes, tarjetas de totales, distribución por categoría, últimos movimientos con búsqueda/filtros, y modales de alta/edición de gastos e ingresos, presupuestos, meta de ingresos y confirmación de borrado.

---

## 4. Convenciones y decisiones técnicas

- **UI en español** (incluyendo textos, errores y `aria-label`). Los nombres de tablas/columnas están en inglés snake_case; los tipos de dominio en el cliente están en camelCase (`Expense`, `Income`, `ExpenseRow`) con mapeo manual (`mapExpenseRow`).
- Los tipos `Expense`/`Income` usan `date`; las filas de Supabase usan `spent_on`/`received_on`.
- Fechas de negocio se manejan como strings `YYYY-MM-DD` en hora local del navegador (`today()` usa ISO UTC para el valor inicial).
- Preferencias de UI y categorías personalizadas viven en `localStorage`; **todos los datos financieros viven en Supabase** (no hay persistencia local de gastos/ingresos).
- La app consulta Supabase directamente desde el cliente; la autorización depende de RLS. No hay API routes ni Server Actions.
- `lib/supabase.ts` expone `supabase` mediante un `Proxy` que instancia el cliente en el primer acceso; así el módulo puede importarse en el cliente aunque no haya credenciales.
- Los formularios validan con atributos HTML (`required`, `min`, `max`, `minLength`) más comprobaciones en el handler; los errores de red/DB en guardados hacen `return` sin feedback visual.
- `next.config.mjs` ignora errores de TypeScript en build (`ignoreBuildErrors: true`) y desactiva la optimización de imágenes; el PWA se desactiva en desarrollo.

---

## 5. Cómo ejecutar y verificar

```bash
pnpm install
pnpm dev        # Next.js en modo desarrollo (webpack)
pnpm build      # build de producción
pnpm exec tsc --noEmit   # chequeo de tipos
```

Checklist para contribuir:
- No romper las políticas RLS ni dejar de filtrar por `user_id` en el cliente.
- Mantener el español en la UI y los tokens de diseño (`bg-background`, `text-foreground`, etc.) en lugar de colores directos.
- Si se cambia el esquema, actualizar `supabase/schema.sql` y aplicar la migración en Supabase.
- No commitear archivos generados: `tsconfig.tsbuildinfo`, `next-env.d.ts` (salvo el cambio que hace `next dev`), `.next/`.
- Mantener `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` para que la app funcione con datos reales.

---

## 6. Estado actual y limitaciones conocidas

- No hay registro de usuarios ni gestión de perfil desde la app (las cuentas se crean en Supabase).
- No hay exportación/importación (CSV, Excel), ni gráficos históricos entre meses, ni conversión de moneda.
- No hay tests automatizados ni estado global (todo vive en `app/page.tsx`).
- `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` está disponible en el entorno pero el código aún no lo usa para construir `redirectTo` en la recuperación de contraseña.
- La recuperación de contraseña requiere que la URL de la app esté configurada en Supabase (Authentication → URL Configuration).
