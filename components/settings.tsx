'use client'

import { useState } from 'react'
import { Ban, Moon, Pencil, RotateCcw, Sun } from 'lucide-react'

export type Scope = 'Ingresos' | 'Personal' | 'Profesional'
export type Category = { id: string; scope: Scope; name: string; active: boolean }
export type Preferences = { currency: 'ARS' | 'EUR'; dark_mode: boolean }
type Props = {
  preferences: Preferences
  categories: Category[]
  loading: boolean
  error: string
  retry: () => void
  save: (change: Partial<Preferences>) => Promise<void>
  reactivate: (category: Category) => Promise<void>
  manage: (category: Category, name: string | null) => Promise<void>
}

const card = 'rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6'
const input = 'min-h-11 min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground'
const groups = { Ingresos: 'Ingresos y servicios', Personal: 'Gastos personales', Profesional: 'Gastos profesionales' }

export default function Settings({ preferences, categories, loading, error, retry, save, manage, reactivate }: Props) {
  const [scope, setScope] = useState<Scope>('Ingresos')
  const [editing, setEditing] = useState<Category | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const items = categories.filter(item => item.scope === scope).sort((a, b) =>
    Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'es'))

  async function run(action: () => Promise<void>, message: string) {
    if (busy) return
    setBusy(true)
    setFailure('')
    setNotice('')
    try {
      await action()
      setNotice(message)
      setEditing(null)
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  function change(item: Category, next: string | null) {
    if (next !== null && (!next || items.some(other => other.id !== item.id && other.name.toLowerCase() === next.toLowerCase()))) {
      setFailure('Escribí un nombre que no esté en uso en este grupo.')
      return
    }
    const question = next === null
      ? `¿Desactivar «${item.name}» en ${groups[scope]}? Se conservará el historial. Podrás reactivarla desde Configuración.`
      : `¿Renombrar «${item.name}» a «${next}» en ${groups[scope]}? También se actualizará el historial de este grupo.`
    if (window.confirm(question)) void run(() => manage(item, next), next ? 'Categoría renombrada.' : 'Categoría desactivada. Se conservó el historial.')
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:py-10">
      <h2 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Configuración</h2>
      {error && <p role="alert" className="text-sm text-destructive">{error} <button type="button" onClick={retry} className="underline">Reintentar</button></p>}
      {loading && <p role="status">Cargando configuración…</p>}
      {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
      {(notice || busy) && <p role="status" className="text-sm text-primary">{busy ? 'Guardando…' : notice}</p>}
      {!loading && !error && <fieldset disabled={busy} className="min-w-0 space-y-5 disabled:opacity-70">
        <div className={card + ' grid gap-5 sm:grid-cols-2'}>
          <div>
            <p className="mb-2 text-sm font-medium">Apariencia</p>
            <div className="flex rounded-xl bg-muted p-1">
              {[false, true].map(dark => (
                <button key={String(dark)} type="button" aria-pressed={preferences.dark_mode === dark}
                  onClick={() => void run(() => save({ dark_mode: dark }), 'Apariencia guardada.')}
                  className={`flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-medium ${preferences.dark_mode === dark ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}>
                  {dark ? <Moon className="size-4" /> : <Sun className="size-4" />}{dark ? 'Oscuro' : 'Claro'}
                </button>
              ))}
            </div>
          </div>
          <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">Moneda
            <select className={input} value={preferences.currency} onChange={e => {
              const currency = e.target.value === 'EUR' ? 'EUR' : 'ARS'
              void run(() => save({ currency }), 'Moneda guardada.')
            }}>
              <option value="ARS">Peso argentino (ARS)</option>
              <option value="EUR">Euro (EUR)</option>
            </select>
            <span className="text-xs font-normal text-muted-foreground">Cambia el formato sin convertir importes.</span>
          </label>
        </div>
        <section className={card}>
          <h3 className="mb-4 font-serif text-2xl font-semibold">Gestión de categorías</h3>
          <select aria-label="Grupo de categorías" className={input + ' mb-3 w-full sm:w-auto'} value={scope} onChange={e => {
            setScope(e.target.value as Scope)
            setEditing(null)
            setFailure('')
            setNotice('')
          }}>
            {Object.entries(groups).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
          {!items.length && <p className="py-4 text-sm text-muted-foreground">No hay categorías en este grupo.</p>}
          <ul className="divide-y divide-border">
            {items.map(item => <li key={item.id} className="flex items-center justify-between gap-2 py-2">
              {editing?.id === item.id ? (
                <form className="flex w-full flex-wrap gap-2" onSubmit={e => { e.preventDefault(); change(item, name.trim()) }}>
                  <input autoFocus required maxLength={100} aria-label="Nuevo nombre" className={input + ' w-full sm:w-auto sm:flex-1'} value={name} onChange={e => setName(e.target.value)} />
                  <button type="button" className="rounded-xl border border-border px-3 py-2 text-sm" onClick={() => { setEditing(null); setFailure('') }}>Cancelar</button>
                  <button type="submit" disabled={!name.trim() || name.trim() === item.name} className="rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">Guardar</button>
                </form>
              ) : <>
                <span className="min-w-0 break-words text-sm font-medium">{item.name}</span>
                {item.active ? <div className="flex shrink-0">
                  <button type="button" title="Renombrar" aria-label={`Renombrar ${item.name}`} className="rounded-lg p-3 text-muted-foreground hover:bg-muted" onClick={() => { setEditing(item); setName(item.name); setFailure(''); setNotice('') }}><Pencil className="size-4" /></button>
                  <button type="button" title="Desactivar" aria-label={`Desactivar ${item.name}`} className="rounded-lg p-3 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => change(item, null)}><Ban className="size-4" /></button>
                </div> : (
                  <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                    <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">Inactiva</span>
                    <button type="button" aria-label={`Reactivar ${item.name}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10"
                      onClick={() => void run(() => reactivate(item), `Se reactivó «${item.name}».`)}>
                      <RotateCcw className="size-4" />Reactivar
                    </button>
                  </div>
                )}
              </>}
            </li>)}
          </ul>
        </section>
      </fieldset>}
    </div>
  )
}
