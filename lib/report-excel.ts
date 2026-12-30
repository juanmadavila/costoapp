import writeExcelFile, { type Row } from 'write-excel-file/browser'
import type { ChartExport } from './report-charts'
import type { readLedger } from './report-data'

type Ledger = Awaited<ReturnType<typeof readLedger>>

export function ledgerSheets([incomes, expenses]: Ledger, currency: string) {
  const header = (labels: string[]): Row => labels.map(value => ({ value, fontWeight: 'bold' }))
  const date = (iso: string) => ({ value: new Date(iso + 'T00:00:00Z'), format: 'dd/mm/yyyy' })
  const money = (amount: number) => ({ value: Number(amount), format: '#,##0.00' })
  const columns = (...widths: number[]) => widths.map(width => ({ width }))
  const common = ['Fecha', 'Descripción', 'Categoría', `Monto (${currency})`]
  const sheets = []
  if (incomes) {
    sheets.push({
      sheet: 'Ingresos', stickyRowsCount: 1, columns: columns(16, 44, 24, 20, 18, 28, 40),
      data: [header([...common, 'Tipo', 'Fuente', 'Notas']), ...incomes.map((i): Row =>
        [date(i.received_on), i.description, i.category, money(i.amount),
          i.service_record_id || i.maintenance_reminder_id ? 'Profesional' : 'Personal', i.source ?? '', i.notes ?? ''])],
    })
  }
  if (expenses) {
    sheets.push({
      sheet: 'Gastos', stickyRowsCount: 1, columns: columns(16, 44, 24, 20, 18, 28, 16, 40),
      data: [header([...common, 'Tipo', 'Proyecto', 'Cuota', 'Notas']), ...expenses.map((e): Row =>
        [date(e.spent_on), e.description, e.category, money(e.amount), e.type, e.project ?? '',
          e.installment_number ? `${e.installment_number} de ${e.installment_count}` : '', e.notes ?? ''])],
    })
  }
  return sheets
}

export async function downloadLedger(data: Ledger, month: string, currency: string, charts?: ChartExport) {
  const sheets = ledgerSheets(data, currency)
  if (charts) {
    const { chartSheet } = await import('./report-charts')
    const dashboard = await chartSheet(charts, month, currency)
    return writeExcelFile([...sheets, dashboard]).toFile(`Traza-${month}.xlsx`)
  }
  return writeExcelFile(sheets).toFile(`Traza-${month}.xlsx`)
}
