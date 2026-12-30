'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { readLedger, readReceipts, shiftMonth, summarize } from '@/lib/report-data'

type Summary = ReturnType<typeof summarize>
const monthLabel = (month: string) => new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-01T00:00:00Z'))
const panel = 'rounded-2xl border border-border bg-card p-5 shadow-sm'
const field = 'min-h-11 min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground'

function Ranking({ title, items, format }: { title: string; items: Summary['clients']; format: (value: number) => string }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <section className={panel}>
      <h3 className="font-serif text-xl font-semibold">{title}</h3>
      {!items.length && <p className="mt-4 text-sm text-muted-foreground">Sin datos para clasificar.</p>}
      <ol className="mt-5 space-y-4">
        {items.slice(0, expanded ? items.length : 5).map(([name, value], index) => (
          <li key={name}>
            <div className="mb-1.5 flex flex-wrap justify-between gap-x-3 text-sm">
              <span className="min-w-0 break-words"><span className="mr-2 text-muted-foreground">{index + 1}.</span>{name}</span>
              <strong className="break-all font-semibold tabular-nums">{format(value)}</strong>
            </div>
            <div className="h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: value / items[0][1] * 100 + '%' }} /></div>
          </li>
        ))}
      </ol>
      {items.length > 5 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="mt-4 py-2 text-sm font-medium text-primary hover:underline">{expanded ? 'Ver menos' : `Ver todos (${items.length})`}</button>}
    </section>
  )
}

function Charts({ data, money, month, span }: { data: Summary; money: Intl.NumberFormat; month: string; span: number }) {
  const format = (cents: number) => money.format(cents / 100)
  if (!data.total) return <p className={panel}>No hay ingresos de servicios o mantenimientos en este período.</p>
  const maximum = Math.max(...Array.from(data.months.values(), row => row.services + row.maintenance))
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        {([['Total de Traza', data.total], ['Servicios', data.total - data.maintenance], ['Mantenimientos', data.maintenance]] as const).map(([title, value]) => (
          <div key={title} className={panel}>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="mt-1 break-all font-serif text-2xl font-semibold tabular-nums">{format(value)}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Ranking title="Clientes por ingresos" items={data.clients} format={format} />
        <Ranking title="Tipos de servicio por ingresos" items={data.types} format={format} />
      </div>
      {data.unidentified > 0 && <p className="text-sm text-muted-foreground">El total incluye {format(data.unidentified)} sin servicio de origen disponible. Este importe queda fuera de los rankings.</p>}
      {span > 1 && <section className={panel}>
        <h3 className="font-serif text-xl font-semibold">Evolución mensual</h3>
        <div className="my-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
          <span><span className="mr-2 inline-block size-2 rounded-full bg-primary" />Servicios</span>
          <span><span className="mr-2 inline-block size-2 rounded-full bg-chart-3" />Mantenimientos</span>
        </div>
        {Array.from({ length: span }, (_, index) => {
          const key = shiftMonth(month, index - span + 1)
          const { services, maintenance } = data.months.get(key) ?? { services: 0, maintenance: 0 }
          return <div key={key} className="mt-3 grid items-center gap-1 text-sm sm:grid-cols-[6rem_1fr_auto] sm:gap-3">
            <span>{monthLabel(key)}</span>
            <div className="flex h-3 overflow-hidden rounded-full bg-muted">
              <span className="bg-primary" style={{ width: services / maximum * 100 + '%' }} />
              <span className="bg-chart-3" style={{ width: maintenance / maximum * 100 + '%' }} />
            </div>
            <span className="text-xs tabular-nums">Servicios {format(services)} · Mantenimientos {format(maintenance)}</span>
          </div>
        })}
      </section>}
    </>
  )
}

export default function Reports({ userId, initialMonth, money }: { userId: string; initialMonth: string; money: Intl.NumberFormat }) {
  const [month, setMonth] = useState(initialMonth)
  const [span, setSpan] = useState(1)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [selection, setSelection] = useState({ incomes: true, expenses: true, charts: false, personal: true, professional: true })
  const hasLedger = selection.incomes || selection.expenses
  const hasSelection = hasLedger || selection.charts
  const missingType = hasLedger && !selection.personal && !selection.professional
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const disabled = busy || !hasSelection || missingType || (selection.charts && !summary?.total)
  const exporting = useRef<AbortController | null>(null)
  useEffect(() => () => exporting.current?.abort(), [])
  useEffect(() => {
    const controller = new AbortController()
    setSummary(null)
    setFailed(false)
    readReceipts(userId, shiftMonth(month, 1 - span), month, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setSummary(summarize(rows)) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [month, span, userId, retry])

  async function download() {
    if (disabled) return
    const controller = new AbortController()
    exporting.current = controller
    setBusy(true)
    setNotice('')
    try {
      const ledger = await readLedger(userId, month, selection, controller.signal)
      if (!selection.charts && !ledger[0]?.length && !ledger[1]?.length) {
        setNotice('No hay movimientos para esta selección en el mes elegido.')
        return
      }
      const { downloadLedger } = await import('@/lib/report-excel')
      if (controller.signal.aborted) return
      await downloadLedger(ledger, month, money.resolvedOptions().currency ?? 'ARS',
        selection.charts && summary ? { summary, span } : undefined)
      setNotice('Archivo generado para ' + monthLabel(month) + '.')
    } catch {
      if (!controller.signal.aborted) setNotice('No se pudo generar el Excel. Volvé a intentarlo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <h2 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Reportes</h2>
      <div className={panel}>
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">Mes de referencia
            <input type="month" min="1900-01" max="9998-12" disabled={busy} className={field} value={month} onChange={event => {
              if (event.target.value && event.target.validity.valid) { setMonth(event.target.value); setNotice('') }
            }} />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">Período de los gráficos
            <select disabled={busy} className={field} value={span} onChange={event => { setSpan(Number(event.target.value)); setNotice('') }}>
              <option value="1">Mes seleccionado</option>
              {[3, 6, 12].map(n => <option key={n} value={n}>{n} meses hasta {monthLabel(month)}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end">
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            {([
              { label: `Incluir en el Excel de ${monthLabel(month)}`, visible: true, options: [['incomes', 'Ingresos'], ['expenses', 'Gastos'], ['charts', 'Gráficos estadísticos']] },
              { label: 'Tipo de movimiento', visible: hasLedger, options: [['personal', 'Personal'], ['professional', 'Profesional']] },
            ] as const).map(group => group.visible && (
              <fieldset key={group.label} disabled={busy}>
                <legend className="text-sm font-medium">{group.label}</legend>
                <div className="flex flex-wrap gap-x-5">
                  {group.options.map(([key, label]) => (
                    <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" className="size-4 accent-primary" checked={selection[key]}
                        onChange={event => {
                          setSelection({ ...selection, [key]: event.target.checked })
                          setNotice('')
                        }} />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <button type="button" disabled={disabled} onClick={download} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:ml-auto">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            {busy ? 'Generando Excel…' : selection.charts ? 'Descargar Excel' : 'Descargar Excel mensual'}
          </button>
        </div>
        {selection.charts && <p role="status" className="mt-2 text-sm text-muted-foreground">
          {failed ? 'No se pudieron cargar los gráficos. Reintentá o desmarcá la opción para descargar los movimientos.'
            : !summary ? 'Preparando los gráficos…'
            : !summary.total ? 'No hay gráficos para este período. Elegí otro período o desmarcá la opción.'
            : `Los gráficos incluyen todos los cobros de Traza de ${span === 1 ? monthLabel(month) : monthLabel(shiftMonth(month, 1 - span)) + ' a ' + monthLabel(month)}. Los filtros Personal y Profesional solo se aplican a los movimientos del mes.`}
        </p>}
        {selection.incomes && <p className="mt-2 text-sm text-muted-foreground">Los ingresos vinculados a servicios o mantenimientos se incluyen en Profesional. Los demás se incluyen en Personal.</p>}
        {!hasSelection && <p role="status" className="mt-2 text-sm text-muted-foreground">Seleccioná al menos una opción para descargar el Excel.</p>}
        {missingType && <p role="status" className="mt-2 text-sm text-muted-foreground">Seleccioná Personal, Profesional o ambos para descargar el Excel.</p>}
        {notice && <p role="status" className="mt-2 text-sm">{notice}</p>}
      </div>
      <p className="text-sm text-muted-foreground">Los gráficos muestran solo los cobros de servicios y mantenimientos registrados en Finanzas, según la fecha del ingreso.</p>
      {failed ? <div role="alert" className={panel}>No se pudieron cargar los gráficos. <button type="button" className="font-medium text-primary hover:underline" onClick={() => setRetry(retry + 1)}>Reintentar</button></div>
        : summary ? <Charts data={summary} month={month} span={span} money={money} /> : <p role="status">Cargando reportes…</p>}
    </div>
  )
}
