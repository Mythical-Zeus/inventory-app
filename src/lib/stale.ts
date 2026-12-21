import { db } from './db'

const MONTH = 30.44 * 86_400_000

/**
 * When each part's quantity last moved: added, a quantity change (edit, − / +, import), or a count that
 * found a different number. A count that matched isn't movement. Starts from when the part was added to the app.
 */
export async function lastMoved(): Promise<Map<string, number>> {
  const at = new Map<string, number>()
  const bump = (id: string, t: number) => { if (t > (at.get(id) ?? 0)) at.set(id, t) }
  const [parts, hist, counts] = await Promise.all([db.parts.toArray(), db.history.toArray(), db.counts.toArray()])
  for (const p of parts) bump(p.id, p.createdAt || 0)
  for (const h of hist) if (h.changes.some((c) => c.field === 'Quantity')) bump(h.partId, h.at)
  for (const c of counts) if (c.counted !== c.expected) bump(c.partId, c.at)
  return at
}

export const STALE_CHOICES = [[6, '6 months'], [12, '1 year'], [24, '2 years']] as const

export const monthsSince = (t: number, now = Date.now()) => Math.floor((now - t) / MONTH)
export const staleBefore = (months: number, now = Date.now()) => now - months * MONTH

/** "No change in 14 months" / "in 2 years". */
export function staleText(t: number, now = Date.now()): string {
  if (!t) return 'No change on record'
  const days = (now - t) / 86_400_000
  return days >= 730 ? `No change in ${Math.floor(days / 365)} years` : `No change in ${monthsSince(t, now)} months`
}
