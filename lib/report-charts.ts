import type { FileContent, Row, Sheet } from 'write-excel-file/browser'
import { shiftMonth, type summarize } from './report-data'

export type ChartExport = { summary: ReturnType<typeof summarize>; span: number }

const monthLabel = (month: string) => new Intl.DateTimeFormat('es-AR', {
  month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(month + '-01T00:00:00Z'))

export async function chartSheet({ summary, span }: ChartExport, month: string, currency: string): Promise<Sheet<FileContent>> {
  const months = Array.from({ length: span }, (_, index) => {
    const key = shiftMonth(month, index + 1 - span)
    return { label: monthLabel(key), ...(summary.months.get(key) ?? { services: 0, maintenance: 0 }) }
  })
  const period = span === 1 ? monthLabel(month) : `${months[0].label} – ${monthLabel(month)}`
  const money = new Intl.NumberFormat(currency === 'EUR' ? 'es-ES' : 'es-AR', { style: 'currency', currency })
  const format = (cents: number) => money.format(cents / 100)
  const services = summary.total - summary.maintenance
  const rankSize = Math.min(5, Math.max(1, summary.clients.length, summary.types.length))
  const width = 920
  const trendTop = 210 + rankSize * 49
  const height = trendTop + (span > 1 ? 90 + span * 32 : 0) + (summary.unidentified ? 32 : 0)
  const canvas = document.createElement('canvas')
  canvas.width = width * 2
  canvas.height = height * 2
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No se pudo crear el gráfico.')
  const ctx = context
  ctx.scale(2, 2)
  const ink = '#162f2a'
  const muted = '#526760'
  const green = '#10b981'
  const secondary = '#70594b'
  const track = '#e9f0ec'
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function text(label: string, x: number, y: number, size: number, color = ink, bold = false, right = false, max = width) {
    ctx.fillStyle = color
    ctx.font = `${bold ? 600 : 400} ${size}px Arial, sans-serif`
    ctx.textAlign = right ? 'right' : 'left'
    ctx.fillText(label, x, y, max)
  }
  rect(0, 0, width, height, '#ffffff')
  rect(0, 0, width, 5, green)
  text('Traza · Ingresos por actividad', 24, 43, 24, ink, true)
  text(`${period}  ·  ${currency}`, width - 24, 42, 15, muted, true, true)
  const totals = [['Total de Traza', summary.total], ['Servicios', services], ['Mantenimientos', summary.maintenance]] as const
  totals.forEach(([name, amount], index) => {
    const x = 24 + index * 295
    rect(x, 62, 282, 76, track)
    text(name, x + 14, 88, 14, muted)
    text(format(amount), x + 14, 119, 22, ink, true, false, 254)
  })
  function ranking(title: string, items: [string, number][], x: number) {
    text(title, x, 175, 17, ink, true)
    if (!items.length) text('Sin datos para clasificar', x, 207, 14, muted)
    items.slice(0, 5).forEach(([name, value], i) => {
      const y = 207 + i * 49
      const label = name.length > 32 ? name.slice(0, 31) + '…' : name
      text(`${i + 1}. ${label}`, x, y, 14, ink, false, false, 240)
      text(format(value), x + 423, y, 14, ink, true, true, 174)
      rect(x, y + 9, 423, 9, track)
      rect(x, y + 9, 423 * value / items[0][1], 9, green)
    })
  }
  ranking('Clientes por ingresos · Top 5', summary.clients, 24)
  ranking('Tipos de servicio · Top 5', summary.types, 473)
  if (span > 1) {
    text('Evolución mensual', 24, trendTop + 12, 18, ink, true)
    rect(618, trendTop + 1, 12, 12, green)
    text('Servicios', 638, trendTop + 12, 14, muted)
    rect(729, trendTop + 1, 12, 12, secondary)
    text('Mantenimientos', 749, trendTop + 12, 14, muted)
    const max = Math.max(1, ...months.map(m => m.services + m.maintenance))
    months.forEach((m, i) => {
      const y = trendTop + 50 + i * 32
      text(m.label, 24, y, 14, muted)
      rect(125, y - 12, 575, 14, track)
      const serviceWidth = 575 * m.services / max
      rect(125, y - 12, serviceWidth, 14, green)
      rect(125 + serviceWidth, y - 12, 575 * m.maintenance / max, 14, secondary)
      text(format(m.services + m.maintenance), 896, y, 14, ink, true, true, 185)
    })
  }
  if (summary.unidentified) text(`Sin servicio de origen disponible · ${format(summary.unidentified)} incluidos en el total y excluidos de los rankings.`, 24, height - 22, 14, muted)

  const content = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo generar la imagen.')), 'image/png'))
  const number = (value: number) => ({ value: value / 100, format: '#,##0.00' })
  const header = (...names: string[]): Row => names.map(value => ({ value, fontWeight: 'bold', backgroundColor: track }))
  const data: Row[] = Array.from({ length: Math.ceil(height / 18) + 2 }, () => [])
  data.push(header(`Período · ${period}`, 'Servicios', 'Mantenimientos', `Total (${currency})`))
  for (const m of months) data.push([m.label, number(m.services), number(m.maintenance), number(m.services + m.maintenance)])
  data.push(['Total', number(services), number(summary.maintenance), number(summary.total)])
  if (summary.unidentified) data.push(['Sin origen disponible', number(summary.unidentified)])
  for (const [title, items] of [['Cliente', summary.clients], ['Tipo de servicio', summary.types]] as const) {
    data.push([], header(title, `Ingresos (${currency})`))
    for (const [name, value] of items) data.push([name, number(value)])
  }
  return {
    sheet: 'Gráficos', showGridLines: false, data,
    columns: [55, 26, 26, 26].map(width => ({ width })),
    images: [{ content, contentType: 'image/png', title: 'Ingresos de Traza', description: period,
      width: canvas.width, height: canvas.height, dpi: 192, anchor: { row: 1, column: 1 } }],
  }
}
