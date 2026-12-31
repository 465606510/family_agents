export function getCurrentMonth(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function shiftMonth(month: string, delta: number): string {
  const [yStr, mStr] = month.split('-')
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function formatMonthLabel(month: string): string {
  const [y, m] = month.split('-')
  return `${y}年${Number(m)}月`
}

/** 生成 <input type="datetime-local"> 所需的本地时间字符串 YYYY-MM-DDTHH:mm */
export function getLocalDateTimeInputValue(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d}T${hh}:${mm}`
}

export function formatDayHeading(day: string): string {
  const today = getLocalDateTimeInputValue().slice(0, 10)
  const yesterdayDate = new Date()
  yesterdayDate.setDate(yesterdayDate.getDate() - 1)
  const yesterday = getLocalDateTimeInputValue(yesterdayDate).slice(0, 10)

  const [, m, d] = day.split('-')
  const base = `${Number(m)}月${Number(d)}日`
  if (day === today) return `${base} · 今天`
  if (day === yesterday) return `${base} · 昨天`
  return base
}

export function formatCurrency(amount: number): string {
  return Number(amount || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}
