import { supabase } from './supabase'

export function shiftMonth(month: string, offset: number) {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7)
}

// El límite de filas de Supabase puede ser menor que el tamaño solicitado.
async function readPages<T>(read: (from: number, to: number) => PromiseLike<{
  data: T[] | null
  error: unknown
  count: number | null
}>) {
  const rows: T[] = []
  let total = 0
  do {
    const { data, error, count } = await read(rows.length, rows.length + 499)
    if (error || !data || (!data.length && rows.length < total)) throw new Error('Consulta incompleta')
    rows.push(...data)
    total = count ?? total
  } while (rows.length < total)
  return rows
}

type Origin = { client: { name: string }; type: { name: string } }
type Receipt = {
  received_on: string
  amount: number
  service: Origin | null
  maintenance: { service: Origin | null } | null
}

export function readReceipts(userId: string, from: string, month: string, signal: AbortSignal) {
  const origin = 'client:clients(name),type:service_types(name)'
  return readPages<Receipt>((start, end) => supabase.from('incomes')
    .select(`received_on,amount,service:service_records(${origin}),maintenance:maintenance_reminders(service:service_records(${origin}))`,
      { count: start === 0 ? 'exact' : undefined })
    .eq('user_id', userId).gte('received_on', from + '-01').lt('received_on', shiftMonth(month, 1) + '-01')
    .or('service_record_id.not.is.null,maintenance_reminder_id.not.is.null')
    .order('received_on').order('id').range(start, end).abortSignal(signal).overrideTypes<Receipt[], { merge: false }>())
}

export function readLedger(userId: string, month: string, selection: { incomes: boolean; expenses: boolean; personal: boolean; professional: boolean }, signal: AbortSignal) {
  const types: ('Personal' | 'Profesional')[] = []
  if (selection.personal) types.push('Personal')
  if (selection.professional) types.push('Profesional')
  const from = month + '-01'
  const until = shiftMonth(month, 1) + '-01'
  return Promise.all([
    selection.incomes ? readPages((start, end) => {
      const query = supabase.from('incomes')
        .select('received_on,description,category,amount,source,notes,service_record_id,maintenance_reminder_id', { count: start === 0 ? 'exact' : undefined })
        .eq('user_id', userId).gte('received_on', from).lt('received_on', until)
      if (!selection.personal) query.or('service_record_id.not.is.null,maintenance_reminder_id.not.is.null')
      if (!selection.professional) query.is('service_record_id', null).is('maintenance_reminder_id', null)
      return query.order('received_on').order('id').range(start, end).abortSignal(signal)
    }) : null,
    selection.expenses ? readPages((start, end) => supabase.from('expenses')
      .select('spent_on,description,category,amount,type,project,notes,installment_number,installment_count', { count: start === 0 ? 'exact' : undefined })
      .eq('user_id', userId).in('type', types).gte('spent_on', from).lt('spent_on', until)
      .order('spent_on').order('id').range(start, end).abortSignal(signal)) : null,
  ])
}

export function summarize(rows: Receipt[]) {
  const clients = new Map<string, number>()
  const types = new Map<string, number>()
  const months = new Map<string, { services: number; maintenance: number }>()
  let total = 0
  let maintenance = 0
  let unidentified = 0
  for (const row of rows) {
    const origin = row.service ?? row.maintenance?.service
    const cents = Math.round(row.amount * 100)
    const key = row.received_on.slice(0, 7)
    const period = months.get(key) ?? { services: 0, maintenance: 0 }
    total += cents
    if (row.maintenance) {
      maintenance += cents
      period.maintenance += cents
    } else period.services += cents
    months.set(key, period)
    if (!origin) {
      unidentified += cents
      continue
    }
    const client = origin.client.name
    const type = origin.type.name
    clients.set(client, (clients.get(client) ?? 0) + cents)
    types.set(type, (types.get(type) ?? 0) + cents)
  }
  const rank = (items: Map<string, number>) => [...items].sort((a, b) => b[1] - a[1])
  return { total, maintenance, unidentified, clients: rank(clients), types: rank(types), months }
}
