// Los móviles sin prefijo internacional se interpretan como argentinos.
export function whatsappNumber(phone: string) {
  const compact = phone.replace(/[\s().-]/g, '')
  if (!/^\+?\d+$/.test(compact)) return null
  const international = /^(\+|00)/.test(compact)
  const digits = compact.replace(/^(\+|00)/, '')
  if (/^549[123]\d{9}$/.test(digits)) return digits
  if (international) {
    if (digits.startsWith('54')) return /^54[123]\d{9}$/.test(digits) ? digits : null
    return /^[1-9]\d{7,14}$/.test(digits) ? digits : null
  }
  const local = digits.replace(/^0/, '')
  if (/^54[123]\d{9}$/.test(local)) return '549' + local.slice(2)
  const national = local.length === 12 ? local.replace(/^([123]\d{1,3})15(\d{6,8})$/, '$1$2') : local
  return /^[123]\d{9}$/.test(national) ? '549' + national : null
}

export function maintenanceWhatsAppUrl(client: { name: string; phone: string | null },
  reminder: { due_date: string; planned_work: string }, overdue: boolean) {
  const number = whatsappNumber(client.phone ?? '')
  if (!number) return null
  const date = reminder.due_date.split('-').reverse().join('/')
  const work = reminder.planned_work.trim()
  const summary = work.length > 300 ? Array.from(work).slice(0, 300).join('') + '…' : work
  const intro = overdue
    ? `Te escribo por el mantenimiento que quedó pendiente del ${date}.`
    : `Te recuerdo que tenemos un mantenimiento programado para el ${date}.`
  const question = overdue ? '¿Coordinamos una nueva fecha?' : '¿Me confirmás si te queda bien?'
  const message = `¡Hola, ${client.name}! ${intro}\n\n${summary}\n\n${question}`
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
