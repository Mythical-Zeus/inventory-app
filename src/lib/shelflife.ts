/** Use-by dates: parts that age on the shelf (O-rings, seals, adhesives, sealants, batteries, hose). */

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** A date from text: 2Q24, Q2 2024, 2024-05, 05/2024, 5/24, 2024-05-17, 5/17/24. Quarters give the first day of the quarter (the safe side). */
export function parseCure(text: string): Date | undefined {
  const t = text.trim().toUpperCase().replace(/\s+/g, ' ')
  if (!t) return undefined
  const yr = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y))
  let m = /^([1-4])Q ?(\d{2}|\d{4})$/.exec(t) ?? /^Q([1-4]) ?[-/]?(\d{2}|\d{4})$/.exec(t)
  if (m) return new Date(yr(m[2]), (Number(m[1]) - 1) * 3, 1)
  m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(t)
  if (m) return ymd(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : 1)
  // US full date on a bag or tube: 5/17/24, 05/17/2024
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t)
  if (m) return ymd(yr(m[3]), Number(m[1]), Number(m[2]))
  m = /^(\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t)
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return new Date(yr(m[2]), Number(m[1]) - 1, 1)
  return undefined
}

/** A real calendar date, or undefined (no 2024-02-31 rolling into March). */
function ymd(y: number, mo: number, d: number): Date | undefined {
  const r = new Date(y, mo - 1, d)
  return r.getFullYear() === y && r.getMonth() === mo - 1 && r.getDate() === d ? r : undefined
}

export function addMonths(d: Date, months: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth() + months, 1)
  r.setDate(Math.min(d.getDate(), new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()))
  return r
}

/** Whole days from today to the use-by date (negative = past). */
export function daysLeft(useBy: string, now = new Date()): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(useBy ?? '')
  if (!m) return undefined
  const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((end.getTime() - today.getTime()) / 86400000)
}

export type Life = 'expired' | 'soon' | 'later' | 'ok'
/** Expired; within 30 days; within 90 days; fine. */
export const lifeStatus = (days: number): Life => (days < 0 ? 'expired' : days <= 30 ? 'soon' : days <= 90 ? 'later' : 'ok')

export function lifeText(days: number): string {
  if (days < 0) return days === -1 ? 'Expired yesterday' : days > -60 ? `Expired ${-days} days ago` : `Expired ${Math.round(-days / 30.4)} months ago`
  if (days === 0) return 'Use by today'
  if (days === 1) return 'Use by tomorrow'
  if (days < 60) return `${days} days left`
  const mo = Math.round(days / 30.4)
  return mo < 24 ? `${mo} months left` : `${(days / 365).toFixed(1)} years left`
}
