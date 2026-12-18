import { db, type Part } from './db'

export const DAY = 86_400_000

/** Last time each part was counted (any run). Parts never counted are absent. */
export async function lastCountedMap(): Promise<Map<string, number>> {
  const m = new Map<string, number>()
  await db.counts.each((c) => {
    if ((m.get(c.partId) ?? 0) < c.at) m.set(c.partId, c.at)
  })
  return m
}

/** True when the part hasn't been counted in `days` days (or ever). */
export function isDue(p: Part, last: Map<string, number>, days: number, now = Date.now()): boolean {
  const t = last.get(p.id)
  return t === undefined || now - t >= days * DAY
}

export function agoText(t: number | undefined, now = Date.now()): string {
  if (t === undefined) return 'Never counted'
  const d = Math.floor((now - t) / DAY)
  return d === 0 ? 'Counted today' : d === 1 ? 'Counted yesterday' : `Last counted ${d}d ago`
}
