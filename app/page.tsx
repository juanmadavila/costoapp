'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownUp,
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Filter,
  LogOut,
  LockKeyhole,
  Menu,
  MessageCircle,
  Moon,
  Pencil,
  Plus,
  Receipt,
  Search,
  Settings as SettingsIcon,
  Sun,
  Tag,
  Trash2,
  TrendingUp,
  UserRound,
  Users,
  Wrench,
  BellRing,
  ArrowRight,
  X,
} from 'lucide-react'
import { maintenanceWhatsAppUrl } from '@/lib/maintenance-whatsapp'
import type { Category, Preferences, Scope } from '@/components/settings'
import { supabase } from '@/lib/supabase'

type ExpenseType = 'Profesional' | 'Personal'
type ModuleType = 'gastos' | 'ingresos'
const Reports = dynamic(() => import('@/components/reports'), {
  loading: () => <p role="status" className="p-6 text-center">Cargando reportes…</p>,
})

const Settings = dynamic(() => import('@/components/settings'))

type AppArea = 'configuracion' | 'finanzas' | 'traza' | 'reportes'
type TrazaScreen = 'clientes' | 'servicios' | 'mantenimientos'
type Currency = 'EUR' | 'ARS'

type Client = { id: string; name: string; phone: string | null; address: string | null; notes: string | null }
type ServiceType = { id: string; name: string; active: boolean }
type ServiceRecord = { id: string; client_id: string; service_type_id: string; service_date: string; work_performed: string; amount_charged?: number | null; register_income: boolean; recommendations: string | null }
type MaintenanceReminder = { id: string; amount_charged?: number | null; register_income?: boolean; service_record_id: string | null; original_service_label?: string | null; due_date: string; planned_work: string; status: 'pending' | 'completed' | 'cancelled'; completed_at: string | null }

type Expense = {
  id: string
  date: string
  description: string
  category: string
  type: ExpenseType
  amount: number
  project?: string
  notes?: string
  installmentGroupId?: string
  installmentNumber?: number
  installmentCount?: number
}

type ExpenseRow = {
  id: string
  spent_on: string
  description: string
  category: string
  type: string
  amount: number | string
  project: string | null
  notes: string | null
  installment_group_id: string | null
  installment_number: number | null
  installment_count: number | null
}

type Income = {
  serviceId?: string
  maintenanceId?: string
  id: string
  date: string
  description: string
  category: string
  amount: number
  source?: string
  notes?: string
}

const expenseCategories = {
  Profesional: ['Materiales e insumos', 'Mano de obra', 'Herramientas', 'Transporte', 'Servicios', 'Otros'],
  Personal: ['Vivienda', 'Alimentación', 'Educación', 'Ropa', 'Transporte', 'Salud', 'Salidas', 'Otros'],
}

const defaultIncomeCategories = ['Salario', 'Freelance', 'Ventas', 'Inversiones', 'Bonos', 'Otros']

const categoryKey = (name: string) => name.trim().toLocaleLowerCase('es')

function sharedCategories(categories: string[], types: ServiceType[]) {
  const options = new Map<string, { name: string; type?: ServiceType }>()
  for (const name of categories) {
    if (typeof name !== 'string' || !name.trim()) continue
    const key = categoryKey(name)
    if (!options.has(key)) options.set(key, { name: name.trim() })
  }
  for (const type of types) {
    const key = categoryKey(type.name)
    if (type.active) options.set(key, { name: type.name, type })
    else options.delete(key)
  }
  return [...options.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

const EXPENSE_CATEGORIES_STORAGE_KEY = 'costoapp-expense-categories'
const INCOME_CATEGORIES_STORAGE_KEY = 'costoapp-income-categories'

const CURRENCY_STORAGE_KEY = 'costoapp-currency'
const currencyStorageKey = (userId: string) => `${CURRENCY_STORAGE_KEY}:${userId}`
const dateFormat = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short' })
const today = () => new Date().toISOString().slice(0, 10)
const currentMonth = () => today().slice(0, 7)
const monthStart = (value: string) => `${value}-01`
const INACTIVITY_TIMEOUT_MS = 24 * 60 * 60 * 1000
const LAST_SEEN_STORAGE_KEY = 'costoapp-last-seen'
const expenseCategoriesStorageKey = (userId: string) => `${EXPENSE_CATEGORIES_STORAGE_KEY}:${userId}`
const incomeCategoriesStorageKey = (userId: string) => `${INCOME_CATEGORIES_STORAGE_KEY}:${userId}`

function addMonthsToDate(date: string, monthsToAdd: number) {
  const [year, month, day] = date.split('-').map(Number)
  const targetMonth = new Date(year, month - 1 + monthsToAdd, 1)
  const lastDay = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate()
  const targetDay = Math.min(day, lastDay)

  return `${targetMonth.getFullYear()}-${String(targetMonth.getMonth() + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`
}

function splitAmountIntoInstallments(amount: number, count: number) {
  const totalCents = Math.round(amount * 100)
  const baseCents = Math.floor(totalCents / count)
  const remainingCents = totalCents % count

  return Array.from({ length: count }, (_, index) => (baseCents + (index < remainingCents ? 1 : 0)) / 100)
}

function mapExpenseRow(expense: ExpenseRow): Expense {
  return {
    id: expense.id,
    date: expense.spent_on,
    description: expense.description,
    category: expense.category,
    type: expense.type as ExpenseType,
    amount: Number(expense.amount),
    project: expense.project ?? undefined,
    notes: expense.notes ?? undefined,
    installmentGroupId: expense.installment_group_id ?? undefined,
    installmentNumber: expense.installment_number ?? undefined,
    installmentCount: expense.installment_count ?? undefined,
  }
}

function getLastSeenTimestamp() {
  if (typeof window === 'undefined') return 0

  const saved = Number(window.localStorage.getItem(LAST_SEEN_STORAGE_KEY) ?? '0')
  if (!Number.isFinite(saved) || saved <= 0) return 0

  return saved
}

function setLastSeenTimestamp() {
  if (typeof window === 'undefined') return

  window.localStorage.setItem(LAST_SEEN_STORAGE_KEY, String(Date.now()))
}

function legacySettings(userId: string) {
  function read(key: string) {
    try { return window.localStorage.getItem(key) } catch { return null }
  }
  function list(key: string, scope?: ExpenseType): string[] {
    try {
      const saved = JSON.parse(read(key) ?? 'null')
      const items = scope ? saved?.[scope] : saved
      return Array.isArray(items) ? items.filter(item => typeof item === 'string' && item.trim()) : []
    } catch { return [] }
  }
  const currency: Currency = read(currencyStorageKey(userId)) === 'EUR' ? 'EUR' : 'ARS'
  return {
    local_currency: currency, local_dark: false,
    local_categories: {
      Ingresos: [...defaultIncomeCategories, ...list(incomeCategoriesStorageKey(userId))],
      Personal: [...expenseCategories.Personal, ...list(expenseCategoriesStorageKey(userId), 'Personal')],
      Profesional: [...expenseCategories.Profesional, ...list(expenseCategoriesStorageKey(userId), 'Profesional')],
    },
  }
}

function LoginView({ onLogin, onResetPassword, isDark, onToggleTheme, notice }: { onLogin: (email: string, password: string) => Promise<void>; onResetPassword: (email: string) => Promise<void>; isDark: boolean; onToggleTheme: () => void; notice?: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [resetMessage, setResetMessage] = useState('')
  const [isResetting, setIsResetting] = useState(false)

  async function submitLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await onLogin(email, password)
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'No se pudo iniciar sesión.')
    }
  }

  async function submitPasswordReset() {
    setError('')
    setResetMessage('')
    if (!email.trim()) {
      setError('Escribe tu correo electrónico para recibir el enlace.')
      return
    }

    setIsResetting(true)
    try {
      await onResetPassword(email.trim())
      setResetMessage('Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.')
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'No se pudo enviar el correo de recuperación.')
    } finally {
      setIsResetting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Receipt /></div>
            <div className="min-w-0">
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground sm:text-xs sm:tracking-[0.24em]">Control financiero</p>
              <h1 className="font-serif text-xl font-semibold tracking-tight sm:text-2xl">CostoApp</h1>
            </div>
          </div>
          <button onClick={onToggleTheme} className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={isDark ? 'Activar modo claro' : 'Activar modo oscuro'}>
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>

        <section className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="mb-8">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-primary">Bienvenido de nuevo</p>
            <h2 className="font-serif text-4xl font-semibold tracking-tight">Tus finanzas, bajo control.</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Inicia sesión para consultar tus gastos e ingresos.</p>
          </div>

          {notice && <div className="mb-5 rounded-xl border border-green-600/40 bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:border-green-400/40 dark:text-green-300">{notice}</div>}

          <form onSubmit={submitLogin} className="flex flex-col gap-5">
            <label className="flex flex-col gap-2 text-sm font-medium">
              Correo electrónico
              <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="tu@correo.com" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium">
              Contraseña
              <input required minLength={4} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
            </label>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {resetMessage && <p className="text-sm text-primary">{resetMessage}</p>}
            <button type="submit" className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground transition hover:opacity-90">
              <LockKeyhole className="size-4" /> Entrar a CostoApp
            </button>
          </form>

          <button type="button" onClick={submitPasswordReset} disabled={isResetting} className="mt-5 w-full text-center text-sm font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60">
            {isResetting ? 'Enviando enlace...' : '¿Olvidaste tu contraseña?'}
          </button>

          <p className="mt-6 text-center text-xs leading-5 text-muted-foreground">Usa una cuenta registrada para continuar.</p>
        </section>
      </div>
    </main>
  )
}

function PasswordRecoveryView({ onUpdatePassword, onBack, isDark, onToggleTheme }: { onUpdatePassword: (password: string) => Promise<void>; onBack: () => void; isDark: boolean; onToggleTheme: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (password !== confirmation) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setIsSaving(true)
    try {
      await onUpdatePassword(password)
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'No se pudo actualizar la contraseña.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Receipt /></div>
            <h1 className="font-serif text-xl font-semibold tracking-tight sm:text-2xl">CostoApp</h1>
          </div>
          <button onClick={onToggleTheme} className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={isDark ? 'Activar modo claro' : 'Activar modo oscuro'}>
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>

        <section className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-primary">Recuperación de cuenta</p>
          <h2 className="font-serif text-3xl font-semibold tracking-tight">Nueva contraseña</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">Define una nueva contraseña para volver a acceder a tu cuenta.</p>
          <form onSubmit={submit} className="mt-8 flex flex-col gap-5">
            <label className="flex flex-col gap-2 text-sm font-medium">
              Nueva contraseña
              <input required minLength={6} type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium">
              Confirmar contraseña
              <input required minLength={6} type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
            </label>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <button type="submit" disabled={isSaving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60">
              <LockKeyhole className="size-4" /> {isSaving ? 'Guardando...' : 'Guardar contraseña'}
            </button>
          </form>
          <button type="button" onClick={onBack} className="mt-5 w-full text-center text-sm font-medium text-primary underline-offset-4 hover:underline">Volver al inicio de sesión</button>
        </section>
      </div>
    </main>
  )
}

function maintenanceIncome(item: MaintenanceReminder) {
  return item.status === 'completed' && item.register_income && item.amount_charged ? item.amount_charged : null
}

const clientsPerPage = 10

function clientPageData(clients: Client[], query: string, requestedPage: number) {
  const search = query.trim().toLocaleLowerCase('es')
  const matches = clients.filter((client) =>
    [client.name, client.phone, client.address].join(' ').toLocaleLowerCase('es').includes(search))
  const total = matches.length
  const pages = Math.max(1, Math.ceil(total / clientsPerPage))
  const page = Math.min(requestedPage, pages)
  const start = (page - 1) * clientsPerPage
  return { rows: matches.slice(start, start + clientsPerPage), total, pages, page, start }
}

function ClientDirectory({ data, onPage, onEdit, onDelete }: {
  data: ReturnType<typeof clientPageData>
  onPage: (page: number) => void
  onEdit: (client: Client) => void
  onDelete: (client: Client) => void
}) {
  const { rows, total, pages, page, start } = data
  const pageButton = 'inline-flex min-h-10 items-center gap-1 rounded-lg border border-border px-2 font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <table aria-label="Clientes" className="block w-full table-fixed text-left text-sm md:table">
        <thead className="hidden bg-muted text-xs font-medium text-muted-foreground md:table-header-group">
          <tr>
            <th scope="col" className="w-[23%] px-4 py-3">Nombre</th>
            <th scope="col" className="w-[18%] px-4 py-3">Teléfono</th>
            <th scope="col" className="w-[23%] px-4 py-3">Dirección</th>
            <th scope="col" className="px-4 py-3">Notas</th>
            <th scope="col" className="w-28 px-4 py-3 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="block divide-y divide-border md:table-row-group">
          {rows.map((client) => (
            <tr key={client.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1 break-words p-4 hover:bg-muted/50 md:table-row">
              <th scope="row" className="font-semibold md:px-4 md:py-3">{client.name}</th>
              {([['Teléfono', client.phone], ['Dirección', client.address], ['Notas', client.notes]] as const).map(([label, value]) => (
                <td key={label} className={`col-start-1 whitespace-pre-wrap text-muted-foreground md:table-cell md:px-4 md:py-3 ${value ? '' : 'hidden'}`}>
                  <span className="font-medium md:hidden">{label} </span>{value || '—'}
                </td>
              ))}
              <td className="col-start-2 row-start-1 md:px-3 md:py-2">
                <div className="flex justify-end">
                  <button type="button" aria-label={`Editar ${client.name}`} onClick={() => onEdit(client)} className="rounded-lg p-2.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <Pencil className="size-4" />
                  </button>
                  <button type="button" aria-label={`Eliminar ${client.name}`} onClick={() => onDelete(client)} className="rounded-lg p-2.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <nav aria-label="Paginación de clientes" className="flex flex-col items-center justify-between gap-2 border-t border-border px-3 py-3 text-xs sm:flex-row sm:px-4 sm:text-sm">
        <span aria-live="polite" className="text-muted-foreground">{start + 1}–{start + rows.length} de {total} {total === 1 ? 'cliente' : 'clientes'}</span>
        {pages > 1 && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" className={pageButton} disabled={page === 1} onClick={() => onPage(page - 1)}>
              <ChevronLeft className="size-4" />Anterior
            </button>
            <span>Página {page} de {pages}</span>
            <button type="button" className={pageButton} disabled={page === pages} onClick={() => onPage(page + 1)}>
              Siguiente<ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </nav>
    </div>
  )
}

function TrazaCardHeader({ kind, title, typeName, date, onEdit, onDelete, disabled }: {
  kind: 'servicio' | 'mantenimiento'
  title: string
  typeName: string
  date: string
  onEdit: () => void
  onDelete: () => void
  disabled?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="break-words rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{typeName}</span>
          <time dateTime={date} className="text-xs text-muted-foreground">
            {new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))}
          </time>
        </div>
        <h3 className="break-words font-serif text-xl font-semibold">{title}</h3>
      </div>
      <div className="flex shrink-0 gap-1">
        <button type="button" disabled={disabled} onClick={onEdit} aria-label={`Editar ${kind}`} title={`Editar ${kind}`}
          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-60">
          <Pencil className="size-4" />
        </button>
        <button type="button" disabled={disabled} onClick={onDelete} aria-label={`Eliminar ${kind}`} title={`Eliminar ${kind}`}
          className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-60">
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  )
}

const emptyFilters = { client: '', type: '', from: '', to: '', query: '' }
type TrazaFilters = typeof emptyFilters

function activeFilterCount(filters: TrazaFilters) {
  return Object.values(filters).filter((value) => value.trim()).length
}

function TrazaFilterPanel({ filters, onChange, clients, types, maintenance = false }: {
  filters: TrazaFilters
  onChange: (filters: TrazaFilters) => void
  clients: Client[]
  types: ServiceType[]
  maintenance?: boolean
}) {
  const count = activeFilterCount(filters)
  const label = 'flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground'
  const field = 'min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground'
  return (
    <details className="group mb-5 rounded-2xl border border-border bg-card shadow-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium hover:bg-muted [&::-webkit-details-marker]:hidden">
        <Filter className="size-4" /> Filtros
        {count > 0 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{count} {count === 1 ? 'activo' : 'activos'}</span>}
        <ChevronDown className="ml-auto size-4 group-open:rotate-180" />
      </summary>
      <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className={label}>Cliente
          <select className={field} value={filters.client} onChange={(event) => onChange({ ...filters, client: event.target.value })}>
            <option value="">Todos</option>
            {clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className={label}>Tipo de servicio
          <select className={field} value={filters.type} onChange={(event) => onChange({ ...filters, type: event.target.value })}>
            <option value="">Todos</option>
            {types.map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? '' : ' (inactivo)'}</option>)}
          </select>
        </label>
        <label className={label}>{maintenance ? 'Fecha prevista desde' : 'Desde'}
          <input className={field} type="date" max={filters.to} value={filters.from} onChange={(event) => onChange({ ...filters, from: event.target.value })} />
        </label>
        <label className={label}>{maintenance ? 'Fecha prevista hasta' : 'Hasta'}
          <input className={field} type="date" min={filters.from} value={filters.to} onChange={(event) => onChange({ ...filters, to: event.target.value })} />
        </label>
        {filters.to && filters.from > filters.to && <p role="alert" className="col-span-full text-sm text-destructive">La fecha inicial debe ser anterior o igual a la final.</p>}
        <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-input px-3 py-2 text-muted-foreground sm:col-span-2 lg:col-span-3">
          <Search className="size-4 shrink-0" />
          <input type="search" aria-label={maintenance ? 'Buscar mantenimientos' : 'Buscar servicios'} value={filters.query}
            onChange={(event) => onChange({ ...filters, query: event.target.value })}
            placeholder={maintenance ? 'Cliente, tipo o trabajo previsto' : 'Buscar por cliente, tipo, trabajo o recomendación'}
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground" />
        </label>
        <button type="button" onClick={() => onChange(emptyFilters)} className="min-h-11 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted">Limpiar filtros</button>
      </div>
    </details>
  )
}

export default function Page() {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [incomes, setIncomes] = useState<Income[]>([])
  const [trazaRevision, setTrazaRevision] = useState(0)
  const [financeRevision, setFinanceRevision] = useState(0)
  const [activeModule, setActiveModule] = useState<ModuleType>('gastos')
  const [activeArea, setActiveArea] = useState<AppArea>('finanzas')
  const [trazaScreen, setTrazaScreen] = useState<TrazaScreen>('servicios')
  const [clients, setClients] = useState<Client[]>([])
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([])
  const [serviceRecords, setServiceRecords] = useState<ServiceRecord[]>([])
  const [maintenanceReminders, setMaintenanceReminders] = useState<MaintenanceReminder[]>([])
  const [trazaLoading, setTrazaLoading] = useState(false)
  const [trazaError, setTrazaError] = useState('')
  const [trazaNotice, setTrazaNotice] = useState('')
  const [clientQuery, setClientQuery] = useState('')
  const [clientPage, setClientPage] = useState(1)
  const directory = useMemo(() => clientPageData(clients, clientQuery, clientPage), [clients, clientQuery, clientPage])
  const [isClientFormOpen, setIsClientFormOpen] = useState(false)
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [clientForm, setClientForm] = useState({ name: '', phone: '', address: '', notes: '' })
  const [isServiceTypeFormOpen, setIsServiceTypeFormOpen] = useState(false)
  const [serviceTypeForm, setServiceTypeForm] = useState('')
  const [returnToServiceForm, setReturnToServiceForm] = useState(false)
  const [isSavingTraza, setIsSavingTraza] = useState(false)
  const [serviceFilters, setServiceFilters] = useState(emptyFilters)
  const [maintenanceFilters, setMaintenanceFilters] = useState(emptyFilters)
  const { client: serviceClientFilter, type: serviceTypeFilter, from: serviceDateFrom, to: serviceDateTo, query: serviceQuery } = serviceFilters
  const [isServiceFormOpen, setIsServiceFormOpen] = useState(false)
  const [serviceToDelete, setServiceToDelete] = useState<ServiceRecord | null>(null)
  const [editingService, setEditingService] = useState<ServiceRecord | null>(null)
  const [serviceForm, setServiceForm] = useState({ clientId: '', serviceTypeId: '', date: today(), work: '', amount: '', registerIncome: true, recommendations: '' })
  const [maintenanceFilter, setMaintenanceFilter] = useState<'pending' | 'completed' | 'all'>('pending')
  const [isMaintenanceFormOpen, setIsMaintenanceFormOpen] = useState(false)
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceReminder | null>(null)
  const [maintenanceForm, setMaintenanceForm] = useState({ serviceRecordId: '', dueDate: today(), plannedWork: '', amount: '', registerIncome: true })
  const [activeType, setActiveType] = useState<'Todos' | ExpenseType>('Todos')
  const [month, setMonth] = useState(currentMonth)
  const [query, setQuery] = useState('')
  const [expenseCategory, setExpenseCategory] = useState('Todas')
  const [incomeCategory, setIncomeCategory] = useState('Todas')
  const [loginNotice, setLoginNotice] = useState('')
  const [isNavMenuOpen, setIsNavMenuOpen] = useState(false)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [isIncomeFormOpen, setIsIncomeFormOpen] = useState(false)
  const [editingIncome, setEditingIncome] = useState<Income | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  const [isDark, setIsDark] = useState(false)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)
  const [currency, setCurrency] = useState<Currency>('ARS')
  const [userId, setUserId] = useState<string | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [monthlyBudgets, setMonthlyBudgets] = useState<Partial<Record<ExpenseType, string>>>({})
  const [monthlyIncomeGoal, setMonthlyIncomeGoal] = useState('')
  const [budgetEditor, setBudgetEditor] = useState<ExpenseType | null>(null)
  const [budgetForm, setBudgetForm] = useState('')
  const [incomeGoalEditor, setIncomeGoalEditor] = useState(false)
  const [incomeGoalForm, setIncomeGoalForm] = useState('')
  const [isAddingExpenseCategory, setIsAddingExpenseCategory] = useState(false)
  const [newExpenseCategory, setNewExpenseCategory] = useState('')
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<Expense | null>(null)
  const [isInstallmentPurchase, setIsInstallmentPurchase] = useState(false)
  const [installmentCount, setInstallmentCount] = useState('3')
  const [form, setForm] = useState({ description: '', amount: '', date: today(), category: expenseCategories.Profesional[0], type: 'Profesional' as ExpenseType, project: '', notes: '' })
  const [catalog, setCatalog] = useState<Category[]>([])
  const [settingsRevision, setSettingsRevision] = useState(0)
  const [settingsError, setSettingsError] = useState('')
  const [settingsLoading, setSettingsLoading] = useState(true)
  const categoryOptions = useMemo(() => sharedCategories(
    catalog.filter(c => c.scope === 'Ingresos' && c.active).map(c => c.name), serviceTypes
  ), [catalog, serviceTypes])
  const expenseCategoryOptions = useMemo(() => {
    function options(scope: ExpenseType) {
      const names = catalog.filter(c => c.active && c.scope === scope).map(c => c.name)
      return [...expenseCategories[scope].filter(name => names.includes(name)),
        ...names.filter(name => !expenseCategories[scope].includes(name))]
    }
    return { Personal: options('Personal'), Profesional: options('Profesional') }
  }, [catalog])
  const incomeCategories = useMemo(() => Array.from(new Set([
    ...categoryOptions.map(item => item.name), ...incomes.map(item => item.category),
  ])), [categoryOptions, incomes])
  const [isAddingIncomeCategory, setIsAddingIncomeCategory] = useState(false)
  const [newIncomeCategory, setNewIncomeCategory] = useState('')
  const [incomeForm, setIncomeForm] = useState({ description: '', amount: '', date: today(), category: defaultIncomeCategories[0], source: '', notes: '' })

  const money = useMemo(
    () => new Intl.NumberFormat(currency === 'EUR' ? 'es-ES' : 'es-AR', { style: 'currency', currency }),
    [currency],
  )

  useEffect(() => {
    if (!userId) {
      setClients([])
      setServiceTypes([])
      setServiceToDelete(null)
      setServiceRecords([])
      setMaintenanceReminders([])
      setTrazaError('')
      return
    }

    let current = true
    setTrazaLoading(true)
    setTrazaError('')
    Promise.all([
      supabase.from('clients').select('id, name, phone, address, notes').eq('user_id', userId).order('name'),
      supabase.from('service_types').select('id, name, active').eq('user_id', userId).order('name'),
      supabase.from('service_records').select('*').eq('user_id', userId).order('service_date', { ascending: false }),
      supabase.from('maintenance_reminders').select('*').eq('user_id', userId).order('due_date'),
    ]).then(([clientsResult, typesResult, servicesResult, remindersResult]) => {
      if (!current) return
      if (clientsResult.error || typesResult.error || servicesResult.error || remindersResult.error) {
        const error = clientsResult.error ?? typesResult.error ?? servicesResult.error ?? remindersResult.error
        setTrazaError(error?.code === '42P01' || error?.code === 'PGRST205'
          ? 'Faltan migraciones de Traza. Ejecuta los archivos SQL de supabase/migrations en orden en tu proyecto Supabase.'
          : error?.message ?? 'No se pudieron cargar los datos de Traza.')
        return
      }
      setClients((clientsResult.data ?? []) as Client[])
      setServiceTypes((typesResult.data ?? []) as ServiceType[])
      setServiceRecords((servicesResult.data ?? []) as ServiceRecord[])
      setMaintenanceReminders((remindersResult.data ?? []) as MaintenanceReminder[])
    }).catch((error: unknown) => {
      if (current) setTrazaError(error instanceof Error ? error.message : 'No se pudieron cargar los datos de Traza.')
    }).finally(() => {
      if (current) setTrazaLoading(false)
    })

    return () => { current = false }
  }, [userId, trazaRevision])

  function openEditClient(client: Client) {
    setEditingClient(client)
    setClientForm({ name: client.name, phone: client.phone ?? '', address: client.address ?? '', notes: client.notes ?? '' })
    setTrazaError('')
    setTrazaNotice('')
    setIsClientFormOpen(true)
  }

  async function saveClient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId || isSavingTraza) return
    const name = clientForm.name.trim()
    if (!name) {
      setTrazaError('Escribe el nombre del cliente.')
      return
    }
    setIsSavingTraza(true)
    setTrazaError('')
    setTrazaNotice('')
    const values = {
      name,
      phone: clientForm.phone.trim() || null,
      address: clientForm.address.trim() || null,
      notes: clientForm.notes.trim() || null,
    }
    const result = editingClient
      ? await supabase.from('clients').update(values).eq('id', editingClient.id).eq('user_id', userId).select('id, name, phone, address, notes').single()
      : await supabase.from('clients').insert({ ...values, user_id: userId }).select('id, name, phone, address, notes').single()
    setIsSavingTraza(false)
    if (result.error) {
      setTrazaError(result.error.code === '23505' ? 'Ya existe un cliente con ese nombre.' : result.error.message)
      return
    }
    const savedClient = result.data as Client
    setClients((items) => editingClient
      ? items.map((item) => item.id === savedClient.id ? savedClient : item)
      : [...items, savedClient].sort((a, b) => a.name.localeCompare(b.name, 'es')))
    setIsClientFormOpen(false)
    setEditingClient(null)
    setClientForm({ name: '', phone: '', address: '', notes: '' })
    setTrazaNotice(editingClient ? 'Cliente actualizado.' : 'Cliente creado.')
  }

  async function deleteClient(client: Client) {
    if (!userId || !window.confirm(`¿Eliminar a ${client.name}?`)) return
    setTrazaError('')
    setTrazaNotice('')
    const { error } = await supabase.from('clients').delete().eq('id', client.id).eq('user_id', userId)
    if (error) {
      setTrazaError(error.message)
      return
    }
    setClients((items) => items.filter((item) => item.id !== client.id))
    setTrazaNotice('Cliente eliminado.')
  }

  async function createServiceType(name: string) {
    if (!userId) return null
    if (['todas', '__new__', '__create_type__'].includes(categoryKey(name))) {
      setTrazaError('Elegí otro nombre para el tipo de servicio.')
      return null
    }
    if (catalog.some(c => c.scope === 'Ingresos' && !c.active && categoryKey(c.name) === categoryKey(name))) {
      setTrazaError('Esta categoría está desactivada. Elegí otro nombre.')
      return null
    }
    const result = await supabase.from('service_types').insert({ name, user_id: userId }).select('id, name, active').single()
    if (result.error) {
      setTrazaError(result.error.code === '23505' ? 'Ya existe un tipo de servicio con ese nombre. Actualiza la página.' : 'No se pudo guardar el tipo de servicio.')
      return null
    }
    const savedType = result.data as ServiceType
    setSettingsRevision(v => v + 1)
    setServiceTypes((items) => [...items, savedType].sort((a, b) => a.name.localeCompare(b.name, 'es')))
    return savedType
  }

  async function saveServiceType(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId || isSavingTraza) return
    const name = serviceTypeForm.trim()
    if (!name) {
      setTrazaError('Escribe el nombre del tipo de servicio.')
      return
    }
    setIsSavingTraza(true)
    setTrazaError('')
    setTrazaNotice('')
    const savedType = await createServiceType(name)
    setIsSavingTraza(false)
    if (!savedType) return
    setIsServiceTypeFormOpen(false)
    setServiceTypeForm('')
    if (returnToServiceForm) setServiceForm((current) => ({ ...current, serviceTypeId: savedType.id }))
    setReturnToServiceForm(false)
    setTrazaNotice('Tipo de servicio creado.')
  }

  async function saveServiceRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId || isSavingTraza) return
    const work = serviceForm.work.trim()
    const amount = serviceForm.amount.trim()
    if (amount && !/^\d{1,10}([.,]\d{1,2})?$/.test(amount)) {
      setTrazaError('Ingresa un monto de hasta 10 cifras y 2 decimales, sin separadores de miles.')
      return
    }
    if (!serviceForm.clientId || !serviceForm.serviceTypeId || !serviceForm.date || !work) {
      setTrazaError('Completa cliente, tipo, fecha y trabajo realizado.')
      return
    }
    const amountCharged = amount ? Number(amount.replace(',', '.')) : null
    if (editingService?.register_income && editingService.amount_charged &&
      (!serviceForm.registerIncome || !amountCharged) &&
      !window.confirm(`Se eliminará de Finanzas el ingreso de ${money.format(editingService.amount_charged)}. ¿Guardar los cambios?`)) return
    setIsSavingTraza(true)
    setTrazaError('')
    setTrazaNotice('')
    let serviceTypeId = serviceForm.serviceTypeId
    if (serviceTypeId.startsWith('category:')) {
      const name = serviceTypeId.slice('category:'.length)
      const existing = serviceTypes.find(type => categoryKey(type.name) === categoryKey(name))
      const type = existing ?? await createServiceType(name)
      if (!type?.active) {
        if (type) setTrazaError('Este tipo de servicio está inactivo.')
        setIsSavingTraza(false)
        return
      }
      serviceTypeId = type.id
      setServiceForm(current => ({ ...current, serviceTypeId }))
    }
    const values = {
      register_income: serviceForm.registerIncome,
      client_id: serviceForm.clientId,
      service_type_id: serviceTypeId,
      service_date: serviceForm.date,
      work_performed: work,
      amount_charged: amountCharged,
      recommendations: serviceForm.recommendations.trim() || null,
    }
    const result = editingService
      ? await supabase.from('service_records').update(values).eq('id', editingService.id).eq('user_id', userId)
        .eq('register_income', editingService.register_income)
        .filter('amount_charged', editingService.amount_charged == null ? 'is' : 'eq', editingService.amount_charged ?? null)
        .select('*').single()
      : await supabase.from('service_records').insert({ ...values, user_id: userId }).select('*').single()
    setIsSavingTraza(false)
    if (result.error) {
      setTrazaError(result.error.code === 'PGRST116'
        ? 'El servicio cambió. Recarga la página y revisa el monto antes de guardar.'
        : result.error.code === 'PGRST204'
        ? 'Falta aplicar la migración de ingresos por servicio en Supabase.'
        : result.error.message)
      return
    }
    const savedService = result.data as ServiceRecord
    setFinanceRevision((version) => version + 1)
    setServiceRecords((items) => (editingService
      ? items.map((item) => item.id === savedService.id ? savedService : item)
      : [...items, savedService]).sort((a, b) => b.service_date.localeCompare(a.service_date)))
    setIsServiceFormOpen(false)
    setEditingService(null)
    setServiceForm({ clientId: '', serviceTypeId: '', date: today(), work: '', amount: '', registerIncome: true, recommendations: '' })
    setTrazaNotice(editingService ? 'Servicio actualizado.' : 'Servicio registrado.')
  }

  function openNewService(clientId = '') {
    setEditingService(null)
    setServiceForm({ clientId, serviceTypeId: serviceTypes.find((item) => item.active)?.id ?? '', date: today(), work: '', amount: '', registerIncome: true, recommendations: '' })
    setTrazaError('')
    setTrazaNotice('')
    setIsServiceFormOpen(true)
  }

  const linkedReminders = serviceToDelete
    ? maintenanceReminders.filter((item) => item.service_record_id === serviceToDelete.id)
    : []

  async function deleteService(deleteReminders: boolean) {
    if (!userId || !serviceToDelete || isSavingTraza) return
    setIsSavingTraza(true)
    const { id } = serviceToDelete
    const serviceArgs = {
      service_id: id,
      expected_amount: serviceToDelete.register_income && serviceToDelete.amount_charged ? serviceToDelete.amount_charged : null,
    }
    const { data, error } = deleteReminders && linkedReminders.length
      ? await supabase.rpc('delete_service_and_maintenance', {
          ...serviceArgs,
          reminders: linkedReminders.map((item) => ({ id: item.id, status: item.status, amount: maintenanceIncome(item) })),
        })
      : await supabase.rpc('delete_service_with_income', {
          ...serviceArgs,
          reminder_ids: linkedReminders.map((item) => item.id),
          delete_reminders: deleteReminders,
        })
    setIsSavingTraza(false)
    setServiceToDelete(null)
    if (error) {
      setTrazaError(error.code === 'PGRST202'
        ? 'Falta aplicar la migración de ingresos correspondiente en Supabase.'
        : 'No se pudo eliminar el servicio. Recarga la página y revisa el ingreso y los mantenimientos asociados.')
      return
    }
    setIncomes((items) => items.filter((item) => item.serviceId !== id))
    setFinanceRevision((version) => version + 1)
    setServiceRecords((items) => items.filter((item) => item.id !== id))
    setMaintenanceReminders((items) => deleteReminders
      ? items.filter((item) => item.service_record_id !== id)
      : items.map((item) => item.service_record_id === id
        ? { ...item, service_record_id: null, original_service_label: data }
        : item))
    setTrazaNotice(!linkedReminders.length ? 'Servicio eliminado.' : deleteReminders
      ? 'Se eliminaron el servicio y sus mantenimientos.'
      : 'Servicio eliminado. Los mantenimientos siguen en la agenda.')
  }

  function openEditService(service: ServiceRecord) {
    setEditingService(service)
    setServiceForm({ clientId: service.client_id, serviceTypeId: service.service_type_id, date: service.service_date, work: service.work_performed, amount: service.amount_charged?.toString() ?? '', registerIncome: service.register_income ?? false, recommendations: service.recommendations ?? '' })
    setTrazaError('')
    setTrazaNotice('')
    setIsServiceFormOpen(true)
  }

  function openNewMaintenanceReminder(serviceRecordId = '') {
    setEditingMaintenance(null)
    setMaintenanceForm({ serviceRecordId, dueDate: today(), plannedWork: '', amount: '', registerIncome: true })
    setTrazaError('')
    setTrazaNotice('')
    setIsMaintenanceFormOpen(true)
  }

  function openEditMaintenance(reminder: MaintenanceReminder) {
    setEditingMaintenance(reminder)
    setMaintenanceForm({ serviceRecordId: reminder.service_record_id ?? '', dueDate: reminder.due_date, plannedWork: reminder.planned_work,
      amount: reminder.amount_charged?.toString() ?? '', registerIncome: reminder.register_income ?? true })
    setTrazaError('')
    setTrazaNotice('')
    setIsMaintenanceFormOpen(true)
  }

  async function saveMaintenanceReminder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId || isSavingTraza) return
    const plannedWork = maintenanceForm.plannedWork.trim()
    const amount = maintenanceForm.amount.trim()
    if (amount && !/^\d{1,10}([.,]\d{1,2})?$/.test(amount)) {
      setTrazaError('Ingresa un monto de hasta 10 cifras y 2 decimales, sin separadores de miles.')
      return
    }
    const amountCharged = amount ? Number(amount.replace(',', '.')) : null
    if ((!maintenanceForm.serviceRecordId && editingMaintenance?.service_record_id !== null) || !maintenanceForm.dueDate || !plannedWork) {
      setTrazaError('Completa servicio, fecha y trabajo planificado.')
      return
    }
    const previousIncome = editingMaintenance && maintenanceIncome(editingMaintenance)
    if (previousIncome && (!amountCharged || !maintenanceForm.registerIncome) &&
      !window.confirm(`Se eliminará el ingreso del mantenimiento de ${money.format(previousIncome)}. ¿Guardar los cambios?`)) return
    setIsSavingTraza(true)
    setTrazaError('')
    setTrazaNotice('')
    const values = {
      service_record_id: maintenanceForm.serviceRecordId || null,
      ...(editingMaintenance?.service_record_id === null && maintenanceForm.serviceRecordId ? { original_service_label: null } : {}),
      due_date: maintenanceForm.dueDate,
      planned_work: plannedWork,
      amount_charged: amountCharged,
      register_income: maintenanceForm.registerIncome,
    }
    const result = editingMaintenance
      ? await supabase.from('maintenance_reminders').update(values).eq('id', editingMaintenance.id).eq('user_id', userId)
          .eq('status', editingMaintenance.status).eq('register_income', editingMaintenance.register_income ?? false)
          .filter('amount_charged', editingMaintenance.amount_charged == null ? 'is' : 'eq', editingMaintenance.amount_charged ?? null)
          .select('*').single()
      : await supabase.from('maintenance_reminders').insert({ ...values, user_id: userId }).select('*').single()
    setIsSavingTraza(false)
    if (result.error) {
      setTrazaError(result.error.code === 'PGRST204' ? 'Falta aplicar la migración de ingresos de mantenimientos en Supabase.'
        : 'No se pudo guardar el mantenimiento. Recarga la página y revisa los datos.')
      return
    }
    if (editingMaintenance?.status === 'completed') setFinanceRevision((version) => version + 1)
    const savedReminder = result.data as MaintenanceReminder
    setMaintenanceReminders((items) => (editingMaintenance
      ? items.map((item) => item.id === savedReminder.id ? savedReminder : item)
      : [...items, savedReminder]).sort((a, b) => a.due_date.localeCompare(b.due_date)))
    setIsMaintenanceFormOpen(false)
    setEditingMaintenance(null)
    setMaintenanceForm({ serviceRecordId: '', dueDate: today(), plannedWork: '', amount: '', registerIncome: true })
    if (!editingMaintenance) setMaintenanceFilter('pending')
    setTrazaNotice(editingMaintenance ? 'Mantenimiento actualizado.' : 'Mantenimiento programado.')
  }

  async function deleteMaintenance(reminder: MaintenanceReminder) {
    if (!userId || isSavingTraza) return
    const date = reminder.due_date.split('-').reverse().join('/')
    const work = reminder.planned_work.length > 100 ? reminder.planned_work.slice(0, 100) + '…' : reminder.planned_work
    const income = maintenanceIncome(reminder)
    const warning = income ? `También se eliminará el ingreso de ${money.format(income)} de este mantenimiento.` : 'Solo se eliminará este mantenimiento.'
    if (!window.confirm(`¿Eliminar el mantenimiento del ${date} «${work}»?\n\n${warning} El servicio y su ingreso se conservarán. Esta acción no se puede deshacer.`)) return

    setIsSavingTraza(true)
    setTrazaError('')
    setTrazaNotice('')
    const { error } = await supabase.rpc('delete_maintenance_checked', {
      reminder_id: reminder.id, expected_service: reminder.service_record_id,
      expected_status: reminder.status, expected_amount: income,
    })
    setIsSavingTraza(false)
    if (error) {
      setTrazaError('No se pudo eliminar el mantenimiento. Recarga la página y revisa su estado e ingreso.')
      return
    }
    setMaintenanceReminders((items) => items.filter((item) => item.id !== reminder.id))
    setIncomes((items) => items.filter((item) => item.maintenanceId !== reminder.id))
    setFinanceRevision((version) => version + 1)
    setTrazaNotice('Mantenimiento eliminado.')
  }

  async function completeMaintenance(reminder: MaintenanceReminder) {
    if (!userId || isSavingTraza || reminder.status !== 'pending') return
    setIsSavingTraza(true)
    setTrazaError('')
    setTrazaNotice('')
    const completedAt = new Date().toISOString()
    const { data, error } = await supabase.from('maintenance_reminders')
      .update({ status: 'completed', completed_at: completedAt })
      .eq('id', reminder.id).eq('user_id', userId).eq('status', 'pending')
      .eq('register_income', reminder.register_income ?? false)
      .filter('amount_charged', reminder.amount_charged == null ? 'is' : 'eq', reminder.amount_charged ?? null)
      .select('*').maybeSingle()
    setIsSavingTraza(false)
    if (error) {
      setTrazaError('No se pudo completar el mantenimiento. Verifica la migración de ingresos de mantenimientos en Supabase.')
      return
    }
    if (!data) {
      setTrazaError('El mantenimiento cambió. Actualiza la pantalla y revisa su estado y monto.')
      return
    }
    setMaintenanceReminders((items) => items.map((item) => item.id === reminder.id ? data as MaintenanceReminder : item))
    const income = maintenanceIncome(data as MaintenanceReminder)
    if (income) setFinanceRevision((version) => version + 1)
    setTrazaNotice(income ? `Mantenimiento realizado. Se registró un ingreso de ${money.format(income)}.` : 'Mantenimiento marcado como realizado.')
  }

  useEffect(() => {
    if (!userId) {
      setCatalog([])
      setCurrency('ARS')
      setIsDark(false)
      setSettingsLoading(true)
      return
    }
    let current = true
    setSettingsLoading(true)
    setSettingsError('')
    const local = legacySettings(userId)
    supabase.rpc('load_user_settings', local).then(({ data, error }) => {
      if (!current) return
      if (error || !Array.isArray(data?.categories)) {
        setSettingsError('No se pudo sincronizar la configuración. Revisá la conexión y la migración de Supabase.')
        setCurrency(local.local_currency)
        setCatalog(Object.entries(local.local_categories).flatMap(([scope, names]) =>
          names.map(name => ({ id: scope + name, scope: scope as Scope, name, active: true }))))
      } else {
        setCatalog(data.categories)
        setCurrency(data.currency)
        setIsDark(data.dark_mode)
      }
      setSettingsLoading(false)
    })
    return () => { current = false }
  }, [userId, settingsRevision])

  async function savePreferences(change: Partial<Preferences>) {
    if (!userId) throw new Error('Volvé a iniciar sesión.')
    const { error } = await supabase.from('user_settings').update(change).eq('user_id', userId).select('user_id').single()
    if (error) throw new Error('No se pudo guardar la preferencia.')
    if (change.currency) setCurrency(change.currency)
    if (change.dark_mode !== undefined) setIsDark(change.dark_mode)
  }

  async function manageCategory(category: Category, name: string | null) {
    const { error } = await supabase.rpc('manage_category', {
      category_id: category.id, expected_name: category.name, new_name: name,
    })
    if (error) throw new Error(error.code === '23505' ? 'Ya existe una categoría con ese nombre.' :
      error.code === 'P0001' ? 'Elegí otro nombre para la categoría.' : 'No se pudo actualizar la categoría. Recargá la página.')
    setCatalog(items => items.map(item => item.id === category.id
      ? { ...item, name: name ?? item.name, active: name !== null } : item))
    if (category.scope === 'Ingresos') {
      setServiceTypes(items => items.map(item => categoryKey(item.name) === categoryKey(category.name)
        ? { ...item, name: name ?? item.name, active: item.active && name !== null } : item))
      setIncomeCategory('Todas')
    } else setExpenseCategory('Todas')
    setFinanceRevision(v => v + 1)
    if (category.scope === 'Ingresos') setTrazaRevision(v => v + 1)
  }

  async function reactivateCategory(category: Category) {
    const { error } = await supabase.rpc('reactivate_category', {
      category_id: category.id, expected_name: category.name,
    })
    if (error) throw new Error(error.code === 'PGRST202'
      ? 'Falta aplicar la migración de reactivación de categorías en Supabase.'
      : 'No se pudo reactivar la categoría. Recargá la página y revisá su estado.')
    setCatalog(items => items.map(item => item.id === category.id ? { ...item, active: true } : item))
    if (category.scope === 'Ingresos') {
      setServiceTypes(items => items.map(item => categoryKey(item.name) === categoryKey(category.name)
        ? { ...item, active: true } : item))
    }
  }

  async function addCategory(scope: Scope, name: string) {
    if (['todas', '__new__', '__create_type__'].includes(categoryKey(name))) {
      window.alert('Elegí otro nombre para la categoría.')
      return null
    }
    const existing = catalog.find(item => item.scope === scope && categoryKey(item.name) === categoryKey(name))
    if (existing?.active) return existing.name
    if (existing) {
      window.alert('Esta categoría está desactivada. Elegí otro nombre.')
      return null
    }
    const { data, error } = await supabase.from('user_categories')
      .insert({ user_id: userId, scope, name }).select('id, scope, name, active').single()
    if (error) {
      window.alert('No se pudo agregar la categoría. Revisá el nombre y la conexión.')
      return null
    }
    setCatalog(items => [...items, data as Category])
    return name
  }

  const currentCategory = activeModule === 'gastos' ? expenseCategory : incomeCategory
  const visibleServiceRecords = serviceRecords.filter((service) => {
    const clientName = clients.find((client) => client.id === service.client_id)?.name ?? ''
    const typeName = serviceTypes.find((type) => type.id === service.service_type_id)?.name ?? ''
    const searchText = `${clientName} ${typeName} ${service.work_performed} ${service.recommendations ?? ''}`.toLocaleLowerCase('es')
    return (!serviceClientFilter || service.client_id === serviceClientFilter)
      && (!serviceTypeFilter || service.service_type_id === serviceTypeFilter)
      && (!serviceDateFrom || service.service_date >= serviceDateFrom)
      && (!serviceDateTo || service.service_date <= serviceDateTo)
      && (!serviceQuery.trim() || searchText.includes(serviceQuery.trim().toLocaleLowerCase('es')))
  })
  const todayValue = today()
  const pendingReminders = maintenanceReminders.filter((reminder) => reminder.status === 'pending').sort((a, b) => a.due_date.localeCompare(b.due_date))
  const overdueReminders = pendingReminders.filter((reminder) => reminder.due_date < todayValue)
  const todayReminders = pendingReminders.filter((reminder) => reminder.due_date === todayValue)
  const futureReminders = pendingReminders.filter((reminder) => reminder.due_date > todayValue)
  const servicesById = new Map(serviceRecords.map((service) => [service.id, service]))
  const hasMaintenanceFilters = activeFilterCount(maintenanceFilters) > 0
  const selectedClient = clients.find((item) => item.id === maintenanceFilters.client)
  const selectedType = serviceTypes.find((item) => item.id === maintenanceFilters.type)
  const visibleReminders = maintenanceReminders
    .filter((reminder) => {
      const { client, type, from, to, query } = maintenanceFilters
      if (!hasMaintenanceFilters) return true
      if ((from && reminder.due_date < from) || (to && reminder.due_date > to)) return false
      const service = servicesById.get(reminder.service_record_id ?? '')
      const original = reminder.original_service_label ?? ''
      if (service) {
        if (client && service.client_id !== client) return false
        if (type && service.service_type_id !== type) return false
      } else {
        // Los recordatorios conservados solo guardan «cliente · tipo».
        if (client && (!selectedClient || !original.startsWith(`${selectedClient.name} · `))) return false
        if (type && (!selectedType || !original.endsWith(` · ${selectedType.name}`))) return false
      }
      if (!query.trim()) return true
      const context = service
        ? [clients.find((item) => item.id === service.client_id)?.name, serviceTypes.find((item) => item.id === service.service_type_id)?.name].join(' ')
        : original
      return `${context} ${reminder.planned_work}`.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es'))
    })
    .filter((reminder) => maintenanceFilter === 'all' || reminder.status === maintenanceFilter)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  useEffect(() => {
    if (!userId) return

    setLastSeenTimestamp()

    const interval = window.setInterval(() => {
      const lastSeen = getLastSeenTimestamp()
      const elapsed = Date.now() - lastSeen

      if (elapsed > INACTIVITY_TIMEOUT_MS) {
        void logout()
      }
    }, 60 * 1000)

    return () => window.clearInterval(interval)
  }, [userId])

  useEffect(() => {
    const handleActivity = () => {
      setLastSeenTimestamp()
    }

    window.addEventListener('pointerdown', handleActivity)
    window.addEventListener('keydown', handleActivity)
    window.addEventListener('scroll', handleActivity, { passive: true })

    return () => {
      window.removeEventListener('pointerdown', handleActivity)
      window.removeEventListener('keydown', handleActivity)
      window.removeEventListener('scroll', handleActivity)
    }
  }, [])

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return
      setUserId(session?.user.id ?? null)
      setIsLoggedIn(Boolean(session))
      setAuthReady(true)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true)
        setIsLoggedIn(false)
      }
      setUserId(session?.user.id ?? null)
      if (event !== 'PASSWORD_RECOVERY') setIsLoggedIn(Boolean(session))
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!userId) {
      setExpenses([])
      setIncomes([])
      setMonthlyBudgets({})
      return
    }

    let current = true
    setIsLoading(true)
    Promise.all([
      supabase.from('expenses').select('id, spent_on, description, category, type, amount, project, notes, installment_group_id, installment_number, installment_count').eq('user_id', userId).order('spent_on', { ascending: false }),
      supabase.from('incomes').select('*').eq('user_id', userId).order('received_on', { ascending: false }),
      supabase.from('monthly_budgets').select('type, amount').eq('user_id', userId).eq('month', monthStart(month)),
      supabase.from('monthly_income_goals').select('amount').eq('user_id', userId).eq('month', monthStart(month)).maybeSingle(),
    ])
      .then(([expensesResult, incomesResult, budgetsResult, incomeGoalResult]) => {
        if (!current) return
        if (expensesResult.error) throw expensesResult.error
        if (incomesResult.error) throw incomesResult.error
        if (budgetsResult.error) throw budgetsResult.error
        if (incomeGoalResult.error) throw incomeGoalResult.error

        setExpenses(
          (expensesResult.data ?? []).map((expense) => mapExpenseRow(expense as ExpenseRow)),
        )

        setIncomes(
          (incomesResult.data ?? []).map((income) => ({
            id: income.id,
            maintenanceId: income.maintenance_reminder_id ?? undefined,
            serviceId: income.service_record_id ?? undefined,
            date: income.received_on,
            description: income.description,
            category: income.category,
            amount: Number(income.amount),
            source: income.source ?? undefined,
            notes: income.notes ?? undefined,
          })),
        )

        setMonthlyBudgets(
          Object.fromEntries((budgetsResult.data ?? []).map((budget) => [budget.type, String(budget.amount)])) as Partial<Record<ExpenseType, string>>,
        )
        setMonthlyIncomeGoal(incomeGoalResult.data ? String(incomeGoalResult.data.amount) : '')
      })
      .catch(() => {
        if (!current) return
        setExpenses([])
        setIncomes([])
        setMonthlyBudgets({})
        setMonthlyIncomeGoal('')
      })
      .finally(() => { if (current) setIsLoading(false) })
    return () => { current = false }
  }, [userId, month, financeRevision])

  const filteredExpenses = useMemo(
    () =>
      expenses
        .filter((expense) => expense.date.startsWith(month))
        .filter((expense) => activeType === 'Todos' || expense.type === activeType)
        .filter((expense) => expenseCategory === 'Todas' || expense.category === expenseCategory)
        .filter((expense) => `${expense.description} ${expense.project ?? ''}`.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, month, activeType, expenseCategory, query],
  )

  const filteredIncomes = useMemo(
    () =>
      incomes
        .filter((income) => income.date.startsWith(month))
        .filter((income) => incomeCategory === 'Todas' || income.category === incomeCategory)
        .filter((income) => `${income.description} ${income.source ?? ''}`.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [incomes, month, incomeCategory, query],
  )

  const expenseTotal = filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0)
  const professionalTotal = expenses.filter((e) => e.date.startsWith(month) && e.type === 'Profesional').reduce((s, e) => s + e.amount, 0)
  const personalTotal = expenses.filter((e) => e.date.startsWith(month) && e.type === 'Personal').reduce((s, e) => s + e.amount, 0)
  const incomeTotal = filteredIncomes.reduce((sum, income) => sum + income.amount, 0)
  const netTotal = incomeTotal - expenseTotal

  const expenseCategoryTotals = filteredExpenses.reduce<Record<string, number>>((totals, expense) => ({
    ...totals,
    [expense.category]: (totals[expense.category] ?? 0) + expense.amount,
  }), {})

  const incomeCategoryTotals = filteredIncomes.reduce<Record<string, number>>((totals, income) => ({
    ...totals,
    [income.category]: (totals[income.category] ?? 0) + income.amount,
  }), {})

  const topExpenseCategories = Object.entries(expenseCategoryTotals).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const maxExpenseCategory = topExpenseCategories[0]?.[1] || 1
  const topIncomeCategories = Object.entries(incomeCategoryTotals).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const maxIncomeCategory = topIncomeCategories[0]?.[1] || 1

  const professionalBudget = Number(monthlyBudgets.Profesional) || 0
  const personalBudget = Number(monthlyBudgets.Personal) || 0
  const professionalPercentage = professionalBudget > 0 ? professionalTotal / professionalBudget * 100 : 0
  const personalPercentage = personalBudget > 0 ? personalTotal / personalBudget * 100 : 0
  const incomeGoal = Number(monthlyIncomeGoal) || 0
  const incomeGoalPercentage = incomeGoal > 0 ? incomeTotal / incomeGoal * 100 : 0

  function setActiveCategory(value: string) {
    if (activeModule === 'gastos') {
      setExpenseCategory(value)
      return
    }
    setIncomeCategory(value)
  }

  function openNewExpense() {
    setEditing(null)
    setIsInstallmentPurchase(false)
    setInstallmentCount('3')
    const type = activeType === 'Personal' ? 'Personal' : 'Profesional'
    setForm({ description: '', amount: '', date: today(), category: expenseCategoryOptions[type][0] ?? '', type, project: '', notes: '' })
    setIsAddingExpenseCategory(false)
    setNewExpenseCategory('')
    setIsFormOpen(true)
  }

  function openEditExpense(expense: Expense) {
    setEditing(expense)
    setIsInstallmentPurchase(false)
    setForm({ description: expense.description, amount: String(expense.amount), date: expense.date, category: expense.category, type: expense.type, project: expense.project ?? '', notes: expense.notes ?? '' })
    setIsAddingExpenseCategory(false)
    setNewExpenseCategory('')
    setIsFormOpen(true)
  }

  async function addCustomExpenseCategory() {
    const value = newExpenseCategory.trim().replace(/\s+/g, ' ')
    if (!value) return

    const category = await addCategory(form.type, value.charAt(0).toUpperCase() + value.slice(1))
    if (!category) return
    setForm((current) => ({ ...current, category }))
    setIsAddingExpenseCategory(false)
    setNewExpenseCategory('')
  }

  async function saveExpense(event: React.FormEvent) {
    event.preventDefault()
    if (isAddingExpenseCategory || !userId || !form.category || !form.description || !form.amount || Number(form.amount) <= 0) return

    const count = Number(installmentCount)
    if (!editing && isInstallmentPurchase && (
      !Number.isInteger(count)
      || count < 2
      || count > 48
      || Math.round(Number(form.amount) * 100) < count
    )) return

    const values = {
      description: form.description.trim(),
      category: form.category,
      type: form.type,
      project: form.type === 'Profesional' ? form.project.trim() || null : null,
      notes: form.notes.trim() || null,
    }

    let savedExpenses: Expense[]
    if (editing) {
      const result = await supabase.from('expenses').update({
        ...values,
        spent_on: form.date,
        amount: Number(form.amount),
      }).eq('id', editing.id).eq('user_id', userId)
        .select('id, spent_on, description, category, type, amount, project, notes, installment_group_id, installment_number, installment_count')
        .single()

      if (result.error) return
      savedExpenses = [mapExpenseRow(result.data as ExpenseRow)]
    } else {
      const groupId = isInstallmentPurchase ? crypto.randomUUID() : null
      const amounts = isInstallmentPurchase ? splitAmountIntoInstallments(Number(form.amount), count) : [Number(form.amount)]
      const rows = amounts.map((amount, index) => ({
        ...values,
        spent_on: addMonthsToDate(form.date, index),
        amount,
        user_id: userId,
        installment_group_id: groupId,
        installment_number: isInstallmentPurchase ? index + 1 : null,
        installment_count: isInstallmentPurchase ? count : null,
      }))
      const result = await supabase.from('expenses').insert(rows)
        .select('id, spent_on, description, category, type, amount, project, notes, installment_group_id, installment_number, installment_count')

      if (result.error) return
      savedExpenses = (result.data ?? []).map((expense) => mapExpenseRow(expense as ExpenseRow))
    }

    setExpenses((current) => editing
      ? current.map((expense) => expense.id === editing.id ? savedExpenses[0] : expense)
      : [...savedExpenses, ...current])
    setIsFormOpen(false)
  }

  async function deleteExpense(id: string) {
    if (!userId) return

    const result = await supabase.from('expenses').delete().eq('id', id).eq('user_id', userId)
    if (result.error) {
      window.alert('No se pudo eliminar el gasto. Inténtalo de nuevo.')
      return
    }

    setExpenses((current) => current.filter((expense) => expense.id !== id))
  }

  async function deleteInstallmentGroup(groupId: string) {
    if (!userId) return

    const result = await supabase.from('expenses').delete()
      .eq('installment_group_id', groupId)
      .eq('user_id', userId)

    if (result.error) {
      window.alert('No se pudieron eliminar las cuotas. Inténtalo de nuevo.')
      return
    }

    setExpenses((current) => current.filter(
      (item) => item.installmentGroupId !== groupId,
    ))
  }

  async function confirmDeleteExpense(expense: Expense, mode: 'single' | 'all') {
    if (!userId || !expense) return

    setDeleteExpenseTarget(null)

    if (mode === 'single') {
      await deleteExpense(expense.id)
      return
    }

    if (expense.installmentGroupId) {
      await deleteInstallmentGroup(expense.installmentGroupId)
    }
  }

  function openBudgetEditor(type: ExpenseType) {
    setBudgetEditor(type)
    setBudgetForm(monthlyBudgets[type] ?? '')
  }

  async function saveBudget(event: React.FormEvent) {
    event.preventDefault()
    if (!userId || !budgetEditor || !budgetForm || Number(budgetForm) <= 0) return

    const result = await supabase.from('monthly_budgets').upsert(
      { user_id: userId, month: monthStart(month), type: budgetEditor, amount: Number(budgetForm) },
      { onConflict: 'user_id,month,type' },
    )

    if (result.error) return

    setMonthlyBudgets((current) => ({ ...current, [budgetEditor]: budgetForm }))
    setBudgetEditor(null)
  }

  async function clearBudget() {
    if (!userId || !budgetEditor) return

    const result = await supabase.from('monthly_budgets').delete().eq('user_id', userId).eq('month', monthStart(month)).eq('type', budgetEditor)
    if (result.error) return

    setMonthlyBudgets((current) => {
      const next = { ...current }
      delete next[budgetEditor]
      return next
    })
    setBudgetForm('')
    setBudgetEditor(null)
  }

  function openIncomeGoalEditor() {
    setIncomeGoalEditor(true)
    setIncomeGoalForm(monthlyIncomeGoal)
  }

  async function saveIncomeGoal(event: React.FormEvent) {
    event.preventDefault()
    if (!userId || !incomeGoalForm || Number(incomeGoalForm) <= 0) return

    const result = await supabase.from('monthly_income_goals').upsert(
      { user_id: userId, month: monthStart(month), amount: Number(incomeGoalForm) },
      { onConflict: 'user_id,month' },
    )

    if (result.error) return

    setMonthlyIncomeGoal(incomeGoalForm)
    setIncomeGoalEditor(false)
  }

  async function clearIncomeGoal() {
    if (!userId) return

    const result = await supabase.from('monthly_income_goals').delete().eq('user_id', userId).eq('month', monthStart(month))
    if (result.error) return

    setMonthlyIncomeGoal('')
    setIncomeGoalForm('')
    setIncomeGoalEditor(false)
  }

  function openNewIncome() {
    setEditingIncome(null)
    setIncomeForm({ description: '', amount: '', date: today(), category: categoryOptions.find(option => categoryKey(option.name) === categoryKey(defaultIncomeCategories[0]))?.name ?? categoryOptions[0]?.name ?? '', source: '', notes: '' })
    setIsAddingIncomeCategory(false)
    setNewIncomeCategory('')
    setIsIncomeFormOpen(true)
  }

  function openEditIncome(income: Income) {
    setEditingIncome(income)
    setIncomeForm({ description: income.description, amount: String(income.amount), date: income.date, category: income.category, source: income.source ?? '', notes: income.notes ?? '' })
    setIsAddingIncomeCategory(false)
    setNewIncomeCategory('')
    setIsIncomeFormOpen(true)
  }

  async function addCustomIncomeCategory() {
    const value = newIncomeCategory.trim()
    if (!value) return

    const normalized = value.replace(/\s+/g, ' ').trim()
    const existing = categoryOptions.find(option => categoryKey(option.name) === categoryKey(normalized))
    const category = existing?.name ?? await addCategory('Ingresos', normalized.charAt(0).toUpperCase() + normalized.slice(1))
    if (!category) return
    setIncomeForm((current) => ({ ...current, category }))
    setIsAddingIncomeCategory(false)
    setNewIncomeCategory('')
  }

  async function saveIncome(event: React.FormEvent) {
    event.preventDefault()
    if (isAddingIncomeCategory || !userId || !incomeForm.category || !incomeForm.description || !incomeForm.amount || Number(incomeForm.amount) <= 0) return

    const values = {
      received_on: incomeForm.date,
      description: incomeForm.description.trim(),
      category: incomeForm.category,
      amount: Number(incomeForm.amount),
      source: incomeForm.source.trim() || null,
      notes: incomeForm.notes.trim() || null,
    }

    const result = editingIncome
      ? await supabase.from('incomes').update(values).eq('id', editingIncome.id).eq('user_id', userId).select('id, received_on, description, category, amount, source, notes').single()
      : await supabase.from('incomes').insert({ ...values, user_id: userId }).select('id, received_on, description, category, amount, source, notes').single()

    if (result.error) {
      window.alert('No se pudo guardar el ingreso.')
      return
    }

    const saved: Income = {
      serviceId: editingIncome?.serviceId,
      maintenanceId: editingIncome?.maintenanceId,
      id: result.data.id,
      date: result.data.received_on,
      description: result.data.description,
      category: result.data.category,
      amount: Number(result.data.amount),
      source: result.data.source ?? undefined,
      notes: result.data.notes ?? undefined,
    }

    if (saved.maintenanceId) {
      setMaintenanceReminders((items) => items.map((item) => item.id === saved.maintenanceId ? { ...item, amount_charged: saved.amount } : item))
    }
    if (saved.serviceId) {
      setServiceRecords((items) => items.map((item) => item.id === saved.serviceId
        ? { ...item, amount_charged: saved.amount, service_date: saved.date }
        : item).sort((a, b) => b.service_date.localeCompare(a.service_date)))
    }
    setIncomes((current) => editingIncome ? current.map((income) => income.id === saved.id ? saved : income) : [saved, ...current])
    setIsIncomeFormOpen(false)
  }

  async function deleteIncome(id: string) {
    const { serviceId, maintenanceId } = incomes.find((income) => income.id === id) ?? {}
    if (!userId || !window.confirm(maintenanceId
      ? '¿Eliminar este ingreso? El mantenimiento conservará el monto y se desmarcará «Registrar ingreso».'
      : serviceId
      ? '¿Eliminar este ingreso? El servicio conservará el monto cobrado y se desmarcará «Registrar ingreso».'
      : '¿Eliminar este ingreso?')) return

    const result = await supabase.from('incomes').delete().eq('id', id).eq('user_id', userId)
    if (result.error) {
      window.alert('No se pudo eliminar el ingreso.')
      return
    }
    if (maintenanceId) setMaintenanceReminders((items) => items.map((item) => item.id === maintenanceId ? { ...item, register_income: false } : item))
    if (serviceId) setServiceRecords((items) => items.map((item) => item.id === serviceId ? { ...item, register_income: false } : item))
    setIncomes((current) => current.filter((income) => income.id !== id))
  }

  async function login(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error('Correo o contraseña incorrectos.')

    setLastSeenTimestamp()
    setLoginNotice('')
  }

  async function resetPassword(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email)
    if (error) {
      if (error.message.toLowerCase().includes('email rate limit exceeded')) {
        throw new Error('Se alcanzó el límite de correos de recuperación. Espera unos minutos antes de solicitar otro enlace.')
      }
      if (error.message.toLowerCase().includes('redirect')) {
        throw new Error('La URL de recuperación no está configurada en Supabase. Agrega la URL de tu aplicación en Authentication > URL Configuration.')
      }
      throw new Error(`No se pudo enviar el correo de recuperación: ${error.message}`)
    }
  }

  async function updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw new Error('No se pudo actualizar la contraseña.')

    await supabase.auth.signOut()
    setIsPasswordRecovery(false)
    setIsLoggedIn(false)
    setUserId(null)
    setLoginNotice('Contraseña actualizada. Ya puedes iniciar sesión.')
  }

  async function logout() {
    try {
      await supabase.auth.signOut()
    } finally {
      window.localStorage.removeItem(LAST_SEEN_STORAGE_KEY)
      setLoginNotice('')
      setIsLoggedIn(false)
      setUserId(null)
    }
  }

  if (isPasswordRecovery) return <PasswordRecoveryView onUpdatePassword={updatePassword} onBack={() => setIsPasswordRecovery(false)} isDark={isDark} onToggleTheme={() => setIsDark((current) => !current)} />

  if (!authReady || !isLoggedIn) return <LoginView onLogin={login} onResetPassword={resetPassword} isDark={isDark} onToggleTheme={() => setIsDark((current) => !current)} notice={loginNotice} />

  return (
    <main className="min-h-screen bg-background text-foreground">
      {deleteExpenseTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="delete-expense-title" className="w-full rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-md sm:rounded-2xl">
            <div className="mb-5">
              <h2 id="delete-expense-title" className="font-serif text-2xl font-semibold leading-tight">{deleteExpenseTarget.description}</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {deleteExpenseTarget.installmentGroupId && deleteExpenseTarget.installmentCount
                  ? `Esta cuota pertenece a un grupo de ${deleteExpenseTarget.installmentCount}. ¿Qué deseas eliminar?`
                  : '¿Seguro que quieres eliminar este gasto?'}
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setDeleteExpenseTarget(null)} className="rounded-xl border border-input px-4 py-2 text-sm font-medium text-muted-foreground transition hover:bg-muted">Cancelar</button>
              {deleteExpenseTarget.installmentGroupId && deleteExpenseTarget.installmentCount ? (
                <>
                  <button type="button" onClick={() => { void confirmDeleteExpense(deleteExpenseTarget, 'single'); }} className="rounded-xl border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted">Esta cuota</button>
                  <button type="button" onClick={() => { void confirmDeleteExpense(deleteExpenseTarget, 'all'); }} className="rounded-xl bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90">Todas las cuotas</button>
                </>
              ) : (
                <button type="button" onClick={() => { void confirmDeleteExpense(deleteExpenseTarget, 'single'); }} className="rounded-xl bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90">Eliminar</button>
              )}
            </div>
          </section>
        </div>
      )}

      {isClientFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="client-form-title" className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-lg sm:rounded-2xl">
            <div className="mb-5 flex items-start justify-between"><div><p className="mb-1 font-mono text-xs uppercase tracking-wider text-primary">Directorio de Traza</p><h2 id="client-form-title" className="font-serif text-2xl font-semibold">{editingClient ? 'Editar cliente' : 'Nuevo cliente'}</h2></div><button type="button" onClick={() => setIsClientFormOpen(false)} className="rounded-lg p-3 text-muted-foreground hover:bg-muted" aria-label="Cerrar"><X className="size-5" /></button></div>
            <form onSubmit={saveClient} className="flex flex-col gap-4">
              <label className="flex flex-col gap-2 text-sm font-medium">Nombre <input autoFocus required maxLength={160} value={clientForm.name} onChange={(event) => setClientForm({ ...clientForm, name: event.target.value })} placeholder="Nombre o razón social" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
              <label className="flex flex-col gap-2 text-sm font-medium">Teléfono <input type="tel" maxLength={80} value={clientForm.phone} onChange={(event) => setClientForm({ ...clientForm, phone: event.target.value })} placeholder="Ej. +54 9 11 1234 5678" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
              <label className="flex flex-col gap-2 text-sm font-medium">Dirección <input maxLength={240} value={clientForm.address} onChange={(event) => setClientForm({ ...clientForm, address: event.target.value })} placeholder="Dirección del cliente" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
              <label className="flex flex-col gap-2 text-sm font-medium">Notas <textarea maxLength={2000} value={clientForm.notes} onChange={(event) => setClientForm({ ...clientForm, notes: event.target.value })} placeholder="Información útil para próximos trabajos" className="min-h-24 rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
              {trazaError && <p role="alert" className="text-sm text-destructive">{trazaError}</p>}
              <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setIsClientFormOpen(false)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted">Cancelar</button><button type="submit" disabled={isSavingTraza} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{isSavingTraza ? 'Guardando…' : editingClient ? 'Guardar cambios' : 'Crear cliente'}</button></div>
            </form>
          </section>
        </div>
      )}

      {isServiceTypeFormOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="service-type-form-title" className="w-full rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-md sm:rounded-2xl">
            <div className="mb-5 flex items-start justify-between"><div><p className="mb-1 font-mono text-xs uppercase tracking-wider text-primary">Registrar servicio</p><h2 id="service-type-form-title" className="font-serif text-2xl font-semibold">Crear tipo de servicio</h2></div><button type="button" onClick={() => { setIsServiceTypeFormOpen(false); setReturnToServiceForm(false) }} className="rounded-lg p-3 text-muted-foreground hover:bg-muted" aria-label="Cerrar"><X className="size-5" /></button></div>
            <form onSubmit={saveServiceType} className="flex flex-col gap-4"><label className="flex flex-col gap-2 text-sm font-medium">Nombre del tipo<input autoFocus required maxLength={100} value={serviceTypeForm} onChange={(event) => setServiceTypeForm(event.target.value)} placeholder="Ej. Electricidad" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label><p className="text-xs leading-5 text-muted-foreground">El nombre debe ser único. Al guardarlo, quedará seleccionado en el servicio.</p>{trazaError && <p role="alert" className="text-sm text-destructive">{trazaError}</p>}<div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => { setIsServiceTypeFormOpen(false); setReturnToServiceForm(false) }} className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted">Cancelar</button><button type="submit" disabled={isSavingTraza} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{isSavingTraza ? 'Guardando…' : 'Crear tipo'}</button></div></form>
          </section>
        </div>
      )}

      {serviceToDelete && (
        <dialog ref={(node) => { if (node && !node.open) node.showModal() }}
          onCancel={(event) => { event.preventDefault(); if (!isSavingTraza) setServiceToDelete(null) }}
          aria-labelledby="delete-service-title"
          className="m-auto w-[92%] max-w-md rounded-2xl bg-card p-6 text-foreground shadow-2xl backdrop:bg-foreground/35">
          <h2 id="delete-service-title" className="font-serif text-2xl font-semibold">¿Eliminar servicio?</h2>
          <p className="mt-3 text-sm font-medium">{clients.find((item) => item.id === serviceToDelete.client_id)?.name} · {serviceToDelete.service_date.split('-').reverse().join('/')}</p>
          <p className="mt-1 line-clamp-3 break-words text-sm text-muted-foreground">{serviceToDelete.work_performed}</p>
          {serviceToDelete.register_income && !!serviceToDelete.amount_charged && (
            <p role="alert" className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
              También se eliminará de Finanzas el ingreso de <strong>{money.format(serviceToDelete.amount_charged)}</strong>.
            </p>
          )}
          {linkedReminders.length > 0 && (
            <>
              <p className="mt-4 text-sm">{linkedReminders.length === 1
                ? '¿También quieres eliminar el mantenimiento asociado?'
                : `¿También quieres eliminar los ${linkedReminders.length} mantenimientos asociados?`}</p>
              {linkedReminders.some(maintenanceIncome) && (
                <p className="mt-2 text-sm text-destructive" role="alert">
                  Si eliges eliminar todo, también se borrarán los ingresos de estos mantenimientos por {money.format(linkedReminders.reduce((total, item) => total + (maintenanceIncome(item) ?? 0), 0))}.
                </p>
              )}
              <ul className="mt-2 max-h-36 overflow-auto text-sm text-muted-foreground">
                {linkedReminders.map((item) => <li key={item.id} className="break-words py-1">
                  {item.due_date.split('-').reverse().join('/')} · {item.status === 'completed' ? 'Realizado' : item.status === 'pending' ? 'Pendiente' : 'Cancelado'} · {item.planned_work}
                  {maintenanceIncome(item) && <strong> · {money.format(item.amount_charged ?? 0)}</strong>}
                </li>)}
              </ul>
            </>
          )}
          <p className="my-4 text-sm text-muted-foreground">Esta acción no se puede deshacer.</p>
          <fieldset disabled={isSavingTraza} className="flex flex-col gap-2 text-sm font-semibold disabled:opacity-60">
            <button type="button" onClick={() => setServiceToDelete(null)} className="rounded-xl border border-border p-3 hover:bg-muted">Cancelar</button>
            {linkedReminders.length > 0 && <button type="button" onClick={() => void deleteService(false)} className="rounded-xl border border-border p-3 hover:bg-muted">{serviceToDelete.register_income && serviceToDelete.amount_charged ? 'Eliminar servicio e ingreso y conservar mantenimientos' : 'Eliminar solo el servicio'}</button>}
            <button type="button" onClick={() => void deleteService(true)} className="rounded-xl bg-destructive/10 p-3 text-destructive hover:bg-destructive/20">
              {isSavingTraza ? 'Eliminando…' : linkedReminders.length ? 'Eliminar todo' : serviceToDelete.register_income && serviceToDelete.amount_charged ? 'Eliminar servicio e ingreso' : 'Eliminar servicio'}
            </button>
          </fieldset>
        </dialog>
      )}
      {isServiceFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="service-form-title" className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-xl sm:rounded-2xl">
            <div className="mb-5 flex items-start justify-between"><div><p className="mb-1 font-mono text-xs uppercase tracking-wider text-primary">Historial de Traza</p><h2 id="service-form-title" className="font-serif text-2xl font-semibold">{editingService ? 'Editar servicio' : 'Registrar servicio'}</h2></div><button type="button" onClick={() => setIsServiceFormOpen(false)} className="rounded-lg p-3 text-muted-foreground hover:bg-muted" aria-label="Cerrar"><X className="size-5" /></button></div>
            <form onSubmit={saveServiceRecord} className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2"><label className="flex flex-col gap-2 text-sm font-medium">Cliente<select required value={serviceForm.clientId} onChange={(event) => setServiceForm({ ...serviceForm, clientId: event.target.value })} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring"><option value="">Selecciona un cliente</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label><label className="flex flex-col gap-2 text-sm font-medium">Tipo de servicio<select required value={serviceForm.serviceTypeId} onChange={(event) => { if (event.target.value === '__create_type__') { setServiceTypeForm(''); setReturnToServiceForm(true); setTrazaError(''); setIsServiceTypeFormOpen(true); return } setServiceForm({ ...serviceForm, serviceTypeId: event.target.value }) }} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring"><option value="">Selecciona un tipo</option>
                {categoryOptions.map(({ name, type }) => (
                  <option key={name} value={type?.id ?? `category:${name}`}
                    disabled={type ? !type.active && type.id !== editingService?.service_type_id : Array.from(name).length > 100}>
                    {name}{type && !type.active ? ' (inactivo)' : !type && Array.from(name).length > 100 ? ' (máximo 100 caracteres)' : ''}
                  </option>
                ))}
                {serviceTypes.filter(type => !type.active && type.id === editingService?.service_type_id && !categoryOptions.some(option => option.type?.id === type.id))
                  .map(type => <option key={type.id} value={type.id}>{type.name} (inactivo)</option>)}
                <option value="__create_type__">+ Crear tipo de servicio</option></select></label></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm font-medium">Fecha del servicio<input required type="date" value={serviceForm.date} onChange={(event) => setServiceForm({ ...serviceForm, date: event.target.value })} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Monto cobrado ({currency})
                  <input inputMode="decimal" value={serviceForm.amount}
                    onChange={(event) => setServiceForm({ ...serviceForm, amount: event.target.value })}
                    placeholder="Opcional · 0,00"
                    className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
                </label>
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-muted/60 p-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={serviceForm.registerIncome}
                  onChange={(event) => setServiceForm({ ...serviceForm, registerIncome: event.target.checked })} />
                <span className="font-medium">Registrar ingreso
                  <span className="block text-xs font-normal text-muted-foreground">Si el monto es mayor que cero, se registra en Finanzas con la fecha del servicio.</span>
                </span>
              </label>
              <label className="flex flex-col gap-2 text-sm font-medium">Trabajo realizado<textarea required maxLength={5000} value={serviceForm.work} onChange={(event) => setServiceForm({ ...serviceForm, work: event.target.value })} placeholder="Describe el trabajo que realizaste" className="min-h-28 rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
              <label className="flex flex-col gap-2 text-sm font-medium">Recomendaciones<textarea maxLength={5000} value={serviceForm.recommendations} onChange={(event) => setServiceForm({ ...serviceForm, recommendations: event.target.value })} placeholder="Sugerencias o seguimiento recomendado (opcional)" className="min-h-24 rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
              {trazaError && <p role="alert" className="text-sm text-destructive">{trazaError}</p>}
              <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setIsServiceFormOpen(false)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted">Cancelar</button><button type="submit" disabled={isSavingTraza} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{isSavingTraza ? 'Guardando…' : editingService ? 'Guardar cambios' : 'Registrar servicio'}</button></div>
            </form>
          </section>
        </div>
      )}

      {isMaintenanceFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="maintenance-form-title" className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-lg sm:rounded-2xl">
            <div className="mb-5 flex items-start justify-between"><div><p className="mb-1 font-mono text-xs uppercase tracking-wider text-primary">Seguimiento de Traza</p><h2 id="maintenance-form-title" className="font-serif text-2xl font-semibold">{editingMaintenance ? 'Editar mantenimiento' : 'Programar mantenimiento'}</h2></div><button type="button" onClick={() => setIsMaintenanceFormOpen(false)} className="rounded-lg p-3 text-muted-foreground hover:bg-muted" aria-label="Cerrar"><X className="size-5" /></button></div>
            <form onSubmit={saveMaintenanceReminder} className="flex flex-col gap-4">
              <label className="flex flex-col gap-2 text-sm font-medium">Servicio relacionado<select required={editingMaintenance?.service_record_id !== null} value={maintenanceForm.serviceRecordId} onChange={(event) => setMaintenanceForm({ ...maintenanceForm, serviceRecordId: event.target.value })} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring"><option value="">{editingMaintenance?.service_record_id === null ? editingMaintenance.original_service_label + ' (servicio eliminado)' : 'Selecciona un servicio'}</option>{serviceRecords.map((service) => <option key={service.id} value={service.id}>{clients.find((item) => item.id === service.client_id)?.name ?? 'Cliente'} · {new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeZone: 'UTC' }).format(new Date(`${service.service_date}T00:00:00Z`))} · {service.work_performed.slice(0, 60)}</option>)}</select></label>
              <label className="flex flex-col gap-2 text-sm font-medium">Fecha prevista<input required type="date" value={maintenanceForm.dueDate} onChange={(event) => setMaintenanceForm({ ...maintenanceForm, dueDate: event.target.value })} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
              <label className="flex flex-col gap-2 text-sm font-medium">Trabajo planificado<textarea required maxLength={5000} value={maintenanceForm.plannedWork} onChange={(event) => setMaintenanceForm({ ...maintenanceForm, plannedWork: event.target.value })} placeholder="Ej. Revisar instalación y cambiar filtro" className="min-h-24 rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
              <label className="flex flex-col gap-2 text-sm font-medium">
                Monto del mantenimiento ({currency})
                <input inputMode="decimal" value={maintenanceForm.amount}
                  onChange={(event) => setMaintenanceForm({ ...maintenanceForm, amount: event.target.value })}
                  placeholder="Opcional · 0,00"
                  className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-muted/60 p-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={maintenanceForm.registerIncome}
                  onChange={(event) => setMaintenanceForm({ ...maintenanceForm, registerIncome: event.target.checked })} />
                <span className="font-medium">Registrar ingreso
                  <span className="block text-xs font-normal text-muted-foreground">Si el monto es positivo, se registra en Finanzas al marcarlo realizado, con la fecha de realización.</span>
                </span>
              </label>
              {trazaError && <p role="alert" className="text-sm text-destructive">{trazaError}</p>}
              <p className="text-xs leading-5 text-muted-foreground">El estado se calcula con la fecha: vencido si ya pasó, hoy si coincide con la fecha actual y próximo si es futura.</p>
              <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setIsMaintenanceFormOpen(false)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted">Cancelar</button><button type="submit" disabled={isSavingTraza} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{isSavingTraza ? 'Guardando…' : editingMaintenance ? 'Guardar cambios' : 'Programar'}</button></div>
            </form>
          </section>
        </div>
      )}

      {budgetEditor && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="budget-title" className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-md sm:rounded-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 id="budget-title" className="font-serif text-2xl font-semibold leading-tight">Presupuesto {budgetEditor}</h2>
              </div>
              <button type="button" onClick={() => setBudgetEditor(null)} className="rounded-lg p-3 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
            </div>
            <form onSubmit={saveBudget} className="flex flex-col gap-4">
              <label className="flex flex-col gap-2 text-sm font-medium">
                Presupuesto de gasto mensual objetivo
                <input autoFocus required type="number" min="0.01" step="0.01" value={budgetForm} onChange={(event) => setBudgetForm(event.target.value)} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
                <button type="button" onClick={clearBudget} className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/15">Eliminar límite</button>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setBudgetEditor(null)} className="rounded-xl border border-border px-4 py-2 text-sm font-medium hover:bg-muted">Cancelar</button>
                  <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">Guardar límite</button>
                </div>
              </div>
            </form>
          </section>
        </div>
      )}

      {incomeGoalEditor && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="income-goal-title" className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-md sm:rounded-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 id="income-goal-title" className="font-serif text-2xl font-semibold leading-tight">Meta de ingresos</h2>
              </div>
              <button type="button" onClick={() => setIncomeGoalEditor(false)} className="rounded-lg p-3 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
            </div>
            <form onSubmit={saveIncomeGoal} className="flex flex-col gap-4">
              <label className="flex flex-col gap-2 text-sm font-medium">
                Monto objetivo de ingreso mensual
                <input autoFocus required type="number" min="0.01" step="0.01" value={incomeGoalForm} onChange={(event) => setIncomeGoalForm(event.target.value)} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
                <button type="button" onClick={clearIncomeGoal} className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/15">Eliminar objetivo</button>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setIncomeGoalEditor(false)} className="rounded-xl border border-border px-4 py-2 text-sm font-medium hover:bg-muted">Cancelar</button>
                  <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">Guardar objetivo</button>
                </div>
              </div>
            </form>
          </section>
        </div>
      )}

      {isIncomeFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="income-form-title" className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-lg sm:rounded-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 id="income-form-title" className="font-serif text-2xl font-semibold leading-tight">{editingIncome ? 'Editar ingreso' : 'Registrar un ingreso'}</h2>
              </div>
              <button type="button" onClick={() => setIsIncomeFormOpen(false)} className="rounded-lg p-3 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
            </div>

            <form onSubmit={saveIncome} className="flex flex-col gap-4">
              {editingIncome?.maintenanceId && <p className="text-sm text-muted-foreground">El monto también se actualizará en el mantenimiento. Cambiar la fecha del ingreso conserva la fecha de realización.</p>}
              {editingIncome?.serviceId && <p className="text-sm text-muted-foreground">Los cambios de monto y fecha también se aplicarán al servicio vinculado.</p>}
              <label className="flex flex-col gap-2 text-sm font-medium">
                Descripción
                <input required value={incomeForm.description} onChange={(event) => setIncomeForm({ ...incomeForm, description: event.target.value })} placeholder="Ej. Pago de proyecto" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Importe ($)
                  <input required type="number" min="0.01" step="0.01" value={incomeForm.amount} onChange={(event) => setIncomeForm({ ...incomeForm, amount: event.target.value })} placeholder="0,00" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Fecha
                  <input required type="date" value={incomeForm.date} onChange={(event) => setIncomeForm({ ...incomeForm, date: event.target.value })} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
                </label>
              </div>

              <label className="flex flex-col gap-2 text-sm font-medium">
                Categoría
                <select required value={isAddingIncomeCategory ? '__new__' : incomeForm.category} onChange={(event) => {
                  const nextValue = event.target.value
                  if (nextValue === '__new__') {
                    setIsAddingIncomeCategory(true)
                    return
                  }

                  setIsAddingIncomeCategory(false)
                  setIncomeForm({ ...incomeForm, category: nextValue })
                }} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring">
                  {!incomeForm.category && <option value="">Seleccioná una categoría</option>}
                  {incomeForm.category && !categoryOptions.some(option => option.name === incomeForm.category) && (
                    <option value={incomeForm.category}>{incomeForm.category}</option>
                  )}
                  {categoryOptions.map(({ name }) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                  <option value="__new__">+ Agregar categoría</option>
                </select>
              </label>

              {isAddingIncomeCategory && (
                <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border bg-muted/40 p-3">
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Nueva categoría
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        value={newIncomeCategory}
                        onChange={(event) => setNewIncomeCategory(event.target.value)}
                        placeholder="Ej. Dividendos"
                        className="flex-1 rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring"
                      />
                      <button type="button" onClick={addCustomIncomeCategory} className="rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">Agregar</button>
                    </div>
                  </label>
                </div>
              )}

              <label className="flex flex-col gap-2 text-sm font-medium">
                Fuente
                <input value={incomeForm.source} onChange={(event) => setIncomeForm({ ...incomeForm, source: event.target.value })} placeholder="Ej. Cliente, salario, venta" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
              </label>

              <label className="flex flex-col gap-2 text-sm font-medium">
                Notas
                <textarea value={incomeForm.notes} onChange={(event) => setIncomeForm({ ...incomeForm, notes: event.target.value })} placeholder="Observaciones adicionales" className="min-h-24 rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsIncomeFormOpen(false)} className="rounded-xl border border-border px-4 py-2 text-sm font-medium hover:bg-muted">Cancelar</button>
                <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">Guardar ingreso</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <header className="border-b border-border/70 bg-card/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-3 py-3 sm:flex-nowrap sm:px-6 sm:py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Receipt /></div>
            <div className="min-w-0">
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground sm:text-xs sm:tracking-[0.24em]">{activeArea === 'traza' ? 'Gestión de servicios' : activeArea === 'reportes' ? 'Análisis financiero' : activeArea === 'configuracion' ? 'Configuración' : 'Control financiero'}</p>
              <h1 className="font-serif text-xl font-semibold tracking-tight sm:text-2xl">{activeArea === 'finanzas' ? 'CostoApp' : 'Traza'}</h1>
            </div>
          </div>

          <div className="relative flex shrink-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setIsNavMenuOpen((current) => !current)}
              className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label="Abrir menú de navegación"
              aria-expanded={isNavMenuOpen}
              title="Menú"
            >
              <Menu className="size-5" />
            </button>

            {isNavMenuOpen && (
              <div className="absolute right-0 top-full z-20 mt-2 w-56 rounded-2xl border border-border bg-card p-2 shadow-xl">
                <button type="button" onClick={() => { setActiveArea('traza'); setIsNavMenuOpen(false) }} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-muted ${activeArea === 'traza' ? 'text-primary' : 'text-foreground'}`}>
                  <Wrench className="size-4" /> Traza
                </button>
                <button type="button" onClick={() => { setActiveArea('finanzas'); setIsNavMenuOpen(false) }} className={`mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-muted ${activeArea === 'finanzas' ? 'text-primary' : 'text-foreground'}`}>
                  <CircleDollarSign className="size-4" /> Finanzas
                </button>
                <button type="button" onClick={() => { setActiveArea('reportes'); setIsNavMenuOpen(false) }} className={`mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-muted ${activeArea === 'reportes' ? 'text-primary' : 'text-foreground'}`}>
                  <BarChart3 className="size-4" /> Reportes
                </button>
                <button type="button" onClick={() => { setActiveArea('configuracion'); setIsNavMenuOpen(false) }}
                  className={`mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-muted ${activeArea === 'configuracion' ? 'text-primary' : 'text-foreground'}`}>
                  <SettingsIcon className="size-4" /> Configuración
                </button>
                <div className="my-2 border-t border-border" />
                <button
                  type="button"
                  onClick={() => {
                    setIsNavMenuOpen(false)
                    void logout()
                  }}
                  className="mt-1 flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-foreground transition hover:bg-muted"
                  aria-label="Cerrar sesión"
                >
                  <span className="flex items-center gap-2">
                    <LogOut className="size-4" />
                    Cerrar sesión
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {settingsError && activeArea !== 'configuracion' && (
        <p role="alert" className="mx-auto mt-4 max-w-7xl px-4 text-sm text-destructive">
          {settingsError} <button type="button" className="underline" onClick={() => setSettingsRevision(v => v + 1)}>Reintentar</button>
        </p>
      )}
      {activeArea === 'configuracion' ? (
        <Settings key={userId} preferences={{ currency, dark_mode: isDark }} categories={catalog}
          loading={settingsLoading} error={settingsError} retry={() => setSettingsRevision(v => v + 1)}
          save={savePreferences} manage={manageCategory} reactivate={reactivateCategory} />
      ) : activeArea === 'reportes' ? (
        userId && <Reports key={userId} userId={userId} initialMonth={month || currentMonth()} money={money} />
      ) : activeArea === 'traza' ? (
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
          {trazaNotice && <div role="status" className="mb-5 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-foreground">{trazaNotice}</div>}
          {trazaError && <div role="alert" className="mb-5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{trazaError}</div>}
          <section className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <h2 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
              {trazaScreen === 'servicios' ? 'Servicios' : trazaScreen === 'clientes' ? 'Clientes' : 'Mantenimientos'}
            </h2>
            {trazaScreen === 'servicios' ? (
              <button type="button" onClick={() => openNewService(serviceClientFilter)} disabled={clients.length === 0} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"><Plus className="size-4" /> Nuevo servicio</button>
            ) : trazaScreen === 'clientes' ? (
              <button type="button" onClick={() => { setEditingClient(null); setClientForm({ name: '', phone: '', address: '', notes: '' }); setIsClientFormOpen(true) }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground"><Plus className="size-4" /> Nuevo cliente</button>
            ) : (
              <button type="button" onClick={() => openNewMaintenanceReminder()} disabled={serviceRecords.length === 0} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"><Plus className="size-4" /> Programar mantenimiento</button>
            )}
          </section>
          <section className="mb-6 rounded-2xl border border-border bg-card p-2 shadow-sm sm:p-3">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:grid-cols-3">
              <button type="button" onClick={() => { setTrazaScreen('servicios'); setServiceFilters({ ...emptyFilters, query: serviceQuery }); setTrazaNotice(''); setTrazaError('') }} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium transition sm:px-4 sm:text-sm ${trazaScreen === 'servicios' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}><Wrench className="size-4" />Servicios</button>
              <button type="button" onClick={() => { setTrazaScreen('clientes'); setTrazaNotice(''); setTrazaError('') }} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium transition sm:px-4 sm:text-sm ${trazaScreen === 'clientes' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}><Users className="size-4" />Clientes</button>
              <button type="button" onClick={() => { setTrazaScreen('mantenimientos'); setMaintenanceFilter('pending'); setTrazaNotice(''); setTrazaError('') }} className={`col-span-2 flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium transition sm:col-span-1 sm:px-4 sm:text-sm ${trazaScreen === 'mantenimientos' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}><BellRing className="size-4" />Mantenimientos</button>
            </div>
          </section>
          {trazaScreen === 'clientes' ? <>
            <label className="mb-5 flex items-center gap-2 rounded-xl border border-input bg-card px-3 py-2.5 text-muted-foreground"><Search className="size-4" /><input aria-label="Buscar clientes" value={clientQuery} onChange={(event) => { setClientQuery(event.target.value); setClientPage(1) }} placeholder="Buscar por nombre, teléfono o dirección" className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none" /></label>
            {trazaLoading ? <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">Cargando clientes…</div> : directory.rows.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center"><div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><Users className="size-6" /></div><h3 className="font-serif text-xl font-semibold">{clientQuery ? 'No encontramos clientes' : 'Aún no tienes clientes'}</h3><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{clientQuery ? 'Prueba con otro nombre o dato de contacto.' : 'Agrega tu primer cliente para tener sus datos a mano.'}</p>{!clientQuery && <button type="button" onClick={() => { setEditingClient(null); setClientForm({ name: '', phone: '', address: '', notes: '' }); setIsClientFormOpen(true) }} className="mt-5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Crear cliente</button>}</div> : (
              <ClientDirectory data={directory} onPage={setClientPage} onDelete={deleteClient}
                onEdit={openEditClient}
              />
            )}
          </> : trazaScreen === 'servicios' ? <>
            {clients.length === 0 && <div className="mb-5 rounded-xl border border-accent/40 bg-accent/15 px-4 py-3 text-sm">Primero agrega un cliente desde <button type="button" onClick={() => setTrazaScreen('clientes')} className="font-semibold text-primary underline">Clientes</button>.</div>}
            <TrazaFilterPanel key="services" filters={serviceFilters} onChange={setServiceFilters} clients={clients} types={serviceTypes} />
            {trazaLoading ? <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">Cargando servicios…</div> : visibleServiceRecords.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center"><div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><Wrench className="size-6" /></div><h3 className="font-serif text-xl font-semibold">{serviceRecords.length === 0 ? 'Aún no registraste servicios' : 'No hay servicios para estos filtros'}</h3><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{serviceRecords.length === 0 ? 'Registra un trabajo para empezar el historial.' : 'Prueba cambiando el rango de fechas o los filtros.'}</p>{serviceRecords.length === 0 && clients.length > 0 && <button type="button" onClick={() => openNewService(serviceClientFilter)} className="mt-5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Registrar servicio</button>}</div> : <section className="grid gap-3 lg:grid-cols-2">{visibleServiceRecords.map((service) => <article key={service.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <TrazaCardHeader kind="servicio" date={service.service_date}
              title={clients.find((item) => item.id === service.client_id)?.name ?? 'Cliente no disponible'}
              typeName={serviceTypes.find((item) => item.id === service.service_type_id)?.name ?? 'Tipo no disponible'}
              onEdit={() => openEditService(service)}
              onDelete={() => {
                setTrazaNotice('')
                setTrazaError('')
                setServiceToDelete(service)
              }}
            />
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{service.work_performed}</p>
            {service.amount_charged != null && (
              <p className="mt-3 text-sm text-muted-foreground">Monto cobrado <span className="font-semibold text-foreground">{money.format(service.amount_charged)}</span></p>
            )}
            {service.recommendations && <div className="mt-4 rounded-xl bg-muted/60 p-3"><p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recomendaciones</p><p className="whitespace-pre-wrap text-sm leading-5">{service.recommendations}</p></div>}
            <div className="mt-4 flex flex-col items-start gap-y-1 border-t border-border pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6">
              <button type="button" onClick={() => setServiceFilters({ ...emptyFilters, client: service.client_id })}
                className="max-w-full break-words py-2 text-left text-xs font-medium text-primary hover:underline">
                Ver historial de {clients.find((item) => item.id === service.client_id)?.name ?? 'este cliente'}
              </button>
              <button type="button" onClick={() => openNewMaintenanceReminder(service.id)}
                className="py-2 text-left text-xs font-medium text-primary hover:underline">
                Programar mantenimiento
              </button>
            </div>
            </article>)}</section>}
          </> : <>
            {serviceRecords.length === 0 && <div className="mb-5 rounded-xl border border-accent/40 bg-accent/15 px-4 py-3 text-sm">Primero registra un servicio para poder asociar un mantenimiento.</div>}
            <div className="mb-5 flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-2">{([{ value: 'pending', label: 'Pendientes' }, { value: 'completed', label: 'Realizados' }, { value: 'all', label: 'Todos' }] as const).map((item) => <button key={item.value} type="button" onClick={() => setMaintenanceFilter(item.value)} className={`rounded-xl px-4 py-2 text-sm font-medium ${maintenanceFilter === item.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{item.label}{item.value === 'pending' ? ` (${pendingReminders.length})` : ''}</button>)}</div>
            <TrazaFilterPanel key="maintenance" maintenance filters={maintenanceFilters} onChange={setMaintenanceFilters} clients={clients} types={serviceTypes} />
            {trazaLoading ? <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">Cargando mantenimientos…</div> : visibleReminders.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center"><div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><BellRing className="size-6" /></div><h3 className="font-serif text-xl font-semibold">{hasMaintenanceFilters ? 'No hay mantenimientos para estos filtros' : maintenanceFilter === 'completed' ? 'Todavía no hay mantenimientos realizados' : maintenanceFilter === 'pending' ? 'No hay mantenimientos pendientes' : 'Todavía no hay mantenimientos'}</h3><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{hasMaintenanceFilters ? 'Prueba cambiando el estado o limpiando los filtros.' : maintenanceFilter === 'pending' ? 'Programa un mantenimiento desde un servicio para seguir su fecha.' : 'Los mantenimientos aparecerán aquí cuando los registres.'}</p></div> : <section className="grid gap-3 lg:grid-cols-2">{visibleReminders.map((reminder) => {
              const service = servicesById.get(reminder.service_record_id ?? '')
              const client = clients.find((item) => item.id === service?.client_id)
              const type = serviceTypes.find((item) => item.id === service?.service_type_id)
              const overdue = reminder.status === 'pending' && reminder.due_date < todayValue
              const whatsappUrl = client && reminder.status === 'pending'
                ? maintenanceWhatsAppUrl(client, reminder, overdue)
                : null
              const dueToday = reminder.status === 'pending' && reminder.due_date === todayValue
              const label = reminder.status === 'completed' ? 'Realizado' : reminder.status === 'cancelled' ? 'Cancelado' : overdue ? 'Vencido' : dueToday ? 'Hoy' : 'Próximo'
              const statusStyle = overdue ? 'bg-destructive/10 text-destructive' : dueToday ? 'bg-accent/30 text-foreground' : 'bg-primary/10 text-primary'
              return (
                <article key={reminder.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                  <TrazaCardHeader kind="mantenimiento" date={reminder.due_date}
                    title={client?.name ?? reminder.original_service_label ?? 'Cliente no disponible'}
                    typeName={reminder.service_record_id === null ? 'Servicio eliminado' : type?.name ?? 'Tipo no disponible'}
                    onEdit={() => openEditMaintenance(reminder)}
                    onDelete={() => void deleteMaintenance(reminder)}
                    disabled={isSavingTraza}
                  />
                  <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6">{reminder.planned_work}</p>
                  {reminder.amount_charged != null && (
                    <p className="mt-3 text-sm text-muted-foreground">
                      {maintenanceIncome(reminder) ? 'Ingreso registrado' : 'Monto'} <span className="font-semibold text-foreground">{money.format(reminder.amount_charged)}</span>
                      {reminder.status === 'pending' && reminder.register_income && reminder.amount_charged > 0 && ' · Se registrará al realizarlo'}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle}`}>{label}</span>
                    {reminder.status === 'pending' && (
                      <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-3">
                        <button type="button" disabled={isSavingTraza} onClick={() => void completeMaintenance(reminder)}
                          className="inline-flex items-center gap-1.5 py-2 text-xs font-medium text-primary hover:underline disabled:opacity-60">
                          <Check className="size-4" />Marcar realizado
                        </button>
                        {client && (
                          whatsappUrl ? (
                            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
                              aria-label={`Recordar mantenimiento por WhatsApp a ${client.name}`}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary/10 px-3 text-xs font-semibold text-primary hover:bg-primary/20">
                              <MessageCircle className="size-4" />WhatsApp
                            </a>
                          ) : (
                            <button type="button" onClick={() => openEditClient(client)}
                              className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                              <MessageCircle className="size-4" />{client.phone ? 'Revisar teléfono' : 'Agregar teléfono'}
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </article>
              )
            })}</section>}
          </>}
        </div>
      ) : (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        <section className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-primary">Resumen mensual</p>
            <h2 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
              {activeModule === 'gastos' ? 'Tus gastos' : 'Tus ingresos'}
            </h2>
          </div>
          <button onClick={activeModule === 'gastos' ? openNewExpense : openNewIncome} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90">
            <Plus /> {activeModule === 'gastos' ? 'Añadir gasto' : 'Añadir ingreso'}
          </button>
        </section>

        <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-border bg-card p-2 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-3">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            <button onClick={() => { setActiveModule('gastos'); setShowFilters(false); setQuery(''); setExpenseCategory('Todas'); setActiveType('Todos') }} className={`rounded-lg px-2 py-2 text-xs font-medium transition sm:px-4 sm:text-sm ${activeModule === 'gastos' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              <span className="flex items-center justify-center gap-2"><ArrowDownUp className="size-4" /> Gastos</span>
            </button>
            <button onClick={() => { setActiveModule('ingresos'); setShowFilters(false); setQuery(''); setIncomeCategory('Todas') }} className={`rounded-lg px-2 py-2 text-xs font-medium transition sm:px-4 sm:text-sm ${activeModule === 'ingresos' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              <span className="flex items-center justify-center gap-2"><TrendingUp className="size-4" /> Ingresos</span>
            </button>
          </div>
          <label className="flex min-w-0 items-center gap-2 px-2 text-sm text-muted-foreground">
            <CalendarDays className="size-4" />
            <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="bg-transparent font-medium text-foreground outline-none" />
          </label>
        </section>

        {activeModule === 'gastos' ? (
          <>
            <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-border bg-card p-2 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-3">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
                {(['Todos', 'Profesional', 'Personal'] as const).map((item) => (
                  <button
                    key={item}
                    onClick={() => { setActiveType(item); setExpenseCategory('Todas') }}
                    className={`rounded-lg px-2 py-2 text-xs font-medium transition sm:px-4 sm:text-sm ${activeType === item ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    {item === 'Todos' ? 'Todos' : item === 'Profesional' ? (
                      <span className="flex items-center gap-2"><BriefcaseBusiness className="size-4" /> Profesional</span>
                    ) : (
                      <span className="flex items-center gap-2"><UserRound className="size-4" /> Personal</span>
                    )}
                  </button>
                ))}
              </div>
            </section>

            <section className="mb-6 grid gap-4 md:grid-cols-[1.4fr_1fr_1fr]">
              <div className="rounded-2xl bg-red-100 p-6 text-red-950 dark:bg-red-950/50 dark:text-red-100">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-red-950/70 dark:text-red-100/70">Gasto total</p>
                    <p className="mt-2 font-serif text-4xl font-semibold">{money.format(expenseTotal)}</p>
                  </div>
                  <CircleDollarSign className="size-7 shrink-0 opacity-70" />
                </div>
                <div className="mt-8 flex items-center gap-2 text-sm text-red-950/75 dark:text-red-100/75">
                  <TrendingUp className="size-4" /> Este mes · {filteredExpenses.length} movimientos
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">Profesional</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{professionalBudget > 0 ? money.format(professionalBudget) : 'Sin límite'}</span>
                    <button type="button" onClick={() => openBudgetEditor('Profesional')} className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Editar presupuesto profesional" title="Editar presupuesto"><Pencil className="size-4" /></button>
                    <BriefcaseBusiness className="size-5 text-primary" />
                  </div>
                </div>
                <p className="mt-4 font-serif text-3xl font-semibold">{money.format(professionalTotal)}</p>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${professionalPercentage > 100 ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${Math.min(professionalPercentage, 100)}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{professionalBudget > 0 ? `${Math.round(professionalPercentage)}% del presupuesto` : 'Define un presupuesto mensual'}</p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">Personal</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{personalBudget > 0 ? money.format(personalBudget) : 'Sin límite'}</span>
                    <button type="button" onClick={() => openBudgetEditor('Personal')} className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Editar presupuesto personal" title="Editar presupuesto"><Pencil className="size-4" /></button>
                    <UserRound className="size-5 text-chart-3" />
                  </div>
                </div>
                <p className="mt-4 font-serif text-3xl font-semibold">{money.format(personalTotal)}</p>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${personalPercentage > 100 ? 'bg-red-500' : 'bg-chart-3'}`} style={{ width: `${Math.min(personalPercentage, 100)}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{personalBudget > 0 ? `${Math.round(personalPercentage)}% del presupuesto` : 'Define un presupuesto mensual'}</p>
              </div>
            </section>

            <section className="mb-8 grid gap-6 lg:grid-cols-[0.9fr_1.6fr]">
              <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
                <div className="mb-5 flex items-start justify-between gap-3 sm:mb-6">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground sm:text-xs sm:tracking-widest">Distribución</p>
                    <h3 className="mt-1 font-serif text-lg font-semibold sm:text-xl">Por categoría</h3>
                  </div>
                  <BarChart3 className="size-5 shrink-0 text-muted-foreground" />
                </div>

                <div className="flex min-w-0 flex-col gap-4">
                  {topExpenseCategories.length ? (
                    topExpenseCategories.map(([name, value], index) => (
                      <div key={name}>
                        <div className="mb-1.5 flex justify-between text-sm">
                          <span className="flex items-center gap-2"><span className={`size-2.5 rounded-full ${['bg-primary', 'bg-chart-3', 'bg-chart-4', 'bg-chart-2'][index]}`} />{name}</span>
                          <span className="font-medium">{money.format(value)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div className={`h-full rounded-full ${['bg-primary', 'bg-chart-3', 'bg-chart-4', 'bg-chart-2'][index]}`} style={{ width: `${Math.min(value / maxExpenseCategory * 100, 100)}%` }} />
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No hay datos para este filtro.</p>
                  )}
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
                <div className="mb-5 flex flex-col gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground sm:text-xs sm:tracking-widest">Registro</p>
                    <h3 className="mt-1 font-serif text-lg font-semibold sm:text-xl">Últimos movimientos</h3>
                  </div>
                  <div className="flex w-full min-w-0 gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-input px-3 py-2">
                      <Search className="size-4 shrink-0 text-muted-foreground" />
                      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar gasto..." className="min-w-0 w-full bg-transparent text-sm outline-none" />
                    </div>
                    <button onClick={() => setShowFilters(!showFilters)} className={`rounded-lg border px-3 py-2 ${showFilters ? 'border-primary text-primary' : 'border-input text-muted-foreground'}`} aria-label="Mostrar filtros"><Filter className="size-4" /></button>
                  </div>
                </div>

                {showFilters && (
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    <Tag className="size-4 shrink-0 text-muted-foreground" />
                    <select value={expenseCategory} onChange={(event) => setExpenseCategory(event.target.value)} className="rounded-lg border border-input bg-background px-3 py-2 text-sm">
                      <option value="Todas">Todas</option>
                      {Array.from(new Set([...Object.values(expenseCategoryOptions).flat(), ...expenses.map(item => item.category)])).map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                    <button onClick={() => { setExpenseCategory('Todas'); setQuery('') }} className="text-xs text-muted-foreground underline">Limpiar</button>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  {filteredExpenses.length ? (
                    filteredExpenses.map((expense) => (
                      <div key={expense.id} className="group flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition hover:bg-muted/60">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${expense.type === 'Profesional' ? 'bg-primary/10 text-primary' : 'bg-accent text-accent-foreground'}`}>
                            {expense.type === 'Profesional' ? <BriefcaseBusiness className="size-4" /> : <UserRound className="size-4" />}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">{expense.description}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="rounded-full border border-border px-2 py-0.5">{expense.category}</span>
                              {expense.installmentNumber && expense.installmentCount && <span>Cuota {expense.installmentNumber} de {expense.installmentCount}</span>}
                              <span>{dateFormat.format(new Date(`${expense.date}T00:00:00`))}</span>
                              {expense.project && <span>{expense.project}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">-{money.format(expense.amount)}</span>
                          <button type="button" onClick={() => openEditExpense(expense)} className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Editar gasto"><Pencil className="size-4" /></button>
                          <button type="button" onClick={() => setDeleteExpenseTarget(expense)} className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Eliminar gasto"><Trash2 className="size-4" /></button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No hay gastos para este filtro.</p>
                  )}
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="mb-6 grid gap-4 md:grid-cols-[1.2fr_1fr_1fr]">
              <div className="rounded-2xl bg-green-100 p-6 text-green-950 dark:bg-green-950/50 dark:text-green-100">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-green-950/70 dark:text-green-100/70">Ingreso total</p>
                    <p className="mt-2 font-serif text-4xl font-semibold">{money.format(incomeTotal)}</p>
                  </div>
                  <TrendingUp className="size-7 shrink-0 opacity-70" />
                </div>
                <div className="mt-8 flex items-center gap-2 text-sm text-green-950/75 dark:text-green-100/75">
                  <Check className="size-4" /> Este mes · {filteredIncomes.length} registros
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">Balance neto</p>
                  <CircleDollarSign className="size-5 text-primary" />
                </div>
                <p className={`mt-4 font-serif text-3xl font-semibold ${netTotal >= 0 ? 'text-primary' : 'text-destructive'}`}>{money.format(netTotal)}</p>
                <p className="mt-2 text-xs text-muted-foreground">{netTotal >= 0 ? 'Flujo positivo' : 'Flujo negativo'} del mes</p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-muted-foreground">Meta de ingresos</p>
                    <button type="button" onClick={openIncomeGoalEditor} className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Editar objetivo de ingresos" title="Editar objetivo"><Pencil className="size-4" /></button>
                  </div>
                  <TrendingUp className="size-5 text-primary" />
                </div>
                <p className="mt-4 font-serif text-3xl font-semibold">{incomeGoal > 0 ? money.format(incomeGoal) : 'Sin meta'}</p>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${incomeGoalPercentage > 100 ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${Math.min(incomeGoalPercentage, 100)}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{incomeGoal > 0 ? `${Math.round(incomeGoalPercentage)}% del objetivo` : 'Define un objetivo mensual'}</p>
              </div>
            </section>

            <section className="mb-8 grid gap-6 lg:grid-cols-[0.9fr_1.6fr]">
              <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
                <div className="mb-5 flex items-start justify-between gap-3 sm:mb-6">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground sm:text-xs sm:tracking-widest">Ingresos</p>
                    <h3 className="mt-1 font-serif text-lg font-semibold sm:text-xl">Por categoría</h3>
                  </div>
                  <BarChart3 className="size-5 shrink-0 text-muted-foreground" />
                </div>

                <div className="flex min-w-0 flex-col gap-4">
                  {topIncomeCategories.length ? (
                    topIncomeCategories.map(([name, value], index) => (
                      <div key={name}>
                        <div className="mb-1.5 flex justify-between text-sm">
                          <span className="flex items-center gap-2"><span className={`size-2.5 rounded-full ${['bg-primary', 'bg-chart-3', 'bg-chart-4', 'bg-chart-2'][index]}`} />{name}</span>
                          <span className="font-medium">{money.format(value)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div className={`h-full rounded-full ${['bg-primary', 'bg-chart-3', 'bg-chart-4', 'bg-chart-2'][index]}`} style={{ width: `${Math.min(value / maxIncomeCategory * 100, 100)}%` }} />
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No hay ingresos para este filtro.</p>
                  )}
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
                <div className="mb-5 flex flex-col gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground sm:text-xs sm:tracking-widest">Registro</p>
                    <h3 className="mt-1 font-serif text-lg font-semibold sm:text-xl">Últimos ingresos</h3>
                  </div>
                  <div className="flex w-full min-w-0 gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-input px-3 py-2">
                      <Search className="size-4 shrink-0 text-muted-foreground" />
                      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar ingreso..." className="min-w-0 w-full bg-transparent text-sm outline-none" />
                    </div>
                    <button onClick={() => setShowFilters(!showFilters)} className={`rounded-lg border px-3 py-2 ${showFilters ? 'border-primary text-primary' : 'border-input text-muted-foreground'}`} aria-label="Mostrar filtros"><Filter className="size-4" /></button>
                  </div>
                </div>

                {showFilters && (
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    <Tag className="size-4 shrink-0 text-muted-foreground" />
                    <select value={incomeCategory} onChange={(event) => setIncomeCategory(event.target.value)} className="rounded-lg border border-input bg-background px-3 py-2 text-sm">
                      <option value="Todas">Todas</option>
                      {incomeCategories.map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                    <button onClick={() => { setIncomeCategory('Todas'); setQuery('') }} className="text-xs text-muted-foreground underline">Limpiar</button>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  {filteredIncomes.length ? (
                    filteredIncomes.map((income) => (
                      <div key={income.id} className="group flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition hover:bg-muted/60">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <TrendingUp className="size-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">{income.description}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="rounded-full border border-border px-2 py-0.5">{income.category}</span>
                              <span>{dateFormat.format(new Date(`${income.date}T00:00:00`))}</span>
                              {income.maintenanceId && <span className="inline-flex items-center gap-1 text-primary"><BellRing className="size-3" />Mantenimiento</span>}
                              {income.serviceId && <span className="inline-flex items-center gap-1 text-primary"><Wrench className="size-3" />Servicio</span>}
                              {income.source && <span>{income.source}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-primary">+{money.format(income.amount)}</span>
                          <button type="button" onClick={() => openEditIncome(income)} className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Editar ingreso"><Pencil className="size-4" /></button>
                          <button type="button" onClick={() => deleteIncome(income.id)} className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Eliminar ingreso"><Trash2 className="size-4" /></button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No hay ingresos para este filtro.</p>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
      )}

      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="expense-form-title" className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 shadow-2xl sm:max-w-lg sm:rounded-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 id="expense-form-title" className="font-serif text-2xl font-semibold leading-tight">{editing ? 'Editar gasto' : 'Añadir un gasto'}</h2>
              </div>
              <button type="button" onClick={() => setIsFormOpen(false)} className="rounded-lg p-3 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
            </div>

            <form onSubmit={saveExpense} className="flex flex-col gap-4">
              <label className="flex flex-col gap-2 text-sm font-medium">
                Descripción
                <input required value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Ej. Compra de pintura" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm font-medium">
                  {editing?.installmentGroupId ? 'Importe de esta cuota ($)' : isInstallmentPurchase ? 'Importe total de la compra ($)' : 'Importe ($)'}
                  <input required type="number" min={isInstallmentPurchase ? (Math.max(2, Number(installmentCount) || 2) * 0.01).toFixed(2) : '0.01'} step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder="0,00" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Fecha
                  <input required type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
                </label>
              </div>

              <div className="flex flex-col gap-2 text-sm font-medium">
                Tipo
                <div className="grid grid-cols-2 gap-2">
                  {(['Profesional', 'Personal'] as ExpenseType[]).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setForm({ ...form, type: item, category: expenseCategoryOptions[item][0] ?? '', project: item === 'Profesional' ? form.project : '' })
                        setIsAddingExpenseCategory(false)
                      }}
                      className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${form.type === item ? 'border-primary bg-primary/10 text-primary' : 'border-input text-muted-foreground hover:bg-muted'}`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-2 text-sm font-medium">
                Categoría
                <select required value={isAddingExpenseCategory ? '__new__' : form.category} onChange={(event) => {
                  const nextValue = event.target.value
                  if (nextValue === '__new__') {
                    setIsAddingExpenseCategory(true)
                    return
                  }

                  setIsAddingExpenseCategory(false)
                  setForm({ ...form, category: nextValue })
                }} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring">
                  {!form.category && <option value="">Seleccioná una categoría</option>}
                  {editing && editing.type === form.type && !expenseCategoryOptions[form.type].includes(editing.category) && (
                    <option value={editing.category}>{editing.category} (histórica)</option>
                  )}
                  {expenseCategoryOptions[form.type].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                  <option value="__new__">+ Agregar categoría</option>
                </select>
              </label>

              {isAddingExpenseCategory && (
                <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border bg-muted/40 p-3">
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Nueva categoría
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        value={newExpenseCategory}
                        onChange={(event) => setNewExpenseCategory(event.target.value)}
                        placeholder="Ej. Suscripciones"
                        className="flex-1 rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring"
                      />
                      <button type="button" onClick={addCustomExpenseCategory} className="rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">Agregar</button>
                    </div>
                  </label>
                </div>
              )}

              {form.type === 'Profesional' && (
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Proyecto / Cliente
                  <input value={form.project} onChange={(event) => setForm({ ...form, project: event.target.value })} placeholder="Nombre del proyecto" className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
                </label>
              )}

              {!editing && (
                <div className="rounded-xl border border-border p-3">
                  <label className="flex items-center gap-3 text-sm font-medium">
                    <input type="checkbox" checked={isInstallmentPurchase} onChange={(event) => setIsInstallmentPurchase(event.target.checked)} className="size-4 accent-primary" />
                    Compra en cuotas mensuales
                  </label>
                  {isInstallmentPurchase && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-2 text-sm font-medium">
                        Cantidad de cuotas
                        <input required type="number" min="2" max="48" step="1" value={installmentCount} onChange={(event) => setInstallmentCount(event.target.value)} className="rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
                      </label>
                      {Number(form.amount) > 0 && Number(installmentCount) >= 2 && Number(installmentCount) <= 48 && (
                        <p className="self-end pb-3 text-sm text-muted-foreground">
                          {money.format(splitAmountIntoInstallments(Number(form.amount), Number(installmentCount))[0])} por mes, desde la fecha elegida.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <label className="flex flex-col gap-2 text-sm font-medium">
                Notas
                <textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Observaciones adicionales" className="min-h-24 rounded-xl border border-input bg-background px-3 py-3 font-normal outline-none focus:ring-2 focus:ring-ring" />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsFormOpen(false)} className="rounded-xl border border-border px-4 py-2 text-sm font-medium hover:bg-muted">Cancelar</button>
                <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">{isInstallmentPurchase ? 'Guardar cuotas' : 'Guardar gasto'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
