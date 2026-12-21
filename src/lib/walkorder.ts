import { db, type CountEntry, type CountRun } from './db'

/**
 * The order the user really walks each cage, learned from count runs: in each run, the order each shelf was
 * first counted, as a position from 0 (first) to 1 (last), averaged over the runs it appears in (the last 12
 * per cage, so a new layout wins out). Key: "cage|location". Shelves never counted in a run are absent:
 * callers fall back to the A-1, A-2 order. A run that touched fewer than 3 shelves teaches nothing.
 */
export function learnWalk(runs: Pick<CountRun, 'id' | 'cage' | 'startedAt'>[], counts: Pick<CountEntry, 'runId' | 'location' | 'at'>[]): Map<string, number> {
  const byRun = new Map<string, Pick<CountEntry, 'location' | 'at'>[]>()
  for (const c of counts) {
    const l = byRun.get(c.runId)
    if (l) l.push(c)
    else byRun.set(c.runId, [c])
  }
  const sum = new Map<string, { s: number; n: number }>()
  const perCage = new Map<string, number>()
  for (const r of [...runs].sort((a, b) => b.startedAt - a.startedAt)) {
    const cs = byRun.get(r.id)
    if (!cs) continue
    const seen: string[] = []
    for (const c of [...cs].sort((a, b) => a.at - b.at)) {
      const loc = c.location.trim()
      if (loc && !seen.includes(loc)) seen.push(loc)
    }
    if (seen.length < 3) continue
    const k = perCage.get(r.cage) ?? 0
    if (k >= 12) continue
    perCage.set(r.cage, k + 1)
    seen.forEach((loc, i) => {
      const key = `${r.cage}|${loc}`
      const e = sum.get(key) ?? { s: 0, n: 0 }
      e.s += i / (seen.length - 1)
      e.n++
      sum.set(key, e)
    })
  }
  return new Map([...sum].map(([k, e]) => [k, e.s / e.n]))
}

export async function walkOrder(): Promise<Map<string, number>> {
  const [runs, counts] = await Promise.all([db.runs.toArray(), db.counts.toArray()])
  return learnWalk(runs, counts)
}

/**
 * Compare two shelves in one cage by the learned walk. Learned shelves go in walk order; an unlearned shelf
 * sits after the learned one it would follow alphabetically (so new shelves don't all pile up at the end).
 * Returns 0 when neither is learned: the caller's own order decides.
 */
export function byWalk(walk: Map<string, number>, cage: string, a: string, b: string, fallback: (a: string, b: string) => number): number {
  const wa = walk.get(`${cage}|${a}`)
  const wb = walk.get(`${cage}|${b}`)
  if (wa === undefined && wb === undefined) return fallback(a, b)
  if (wa !== undefined && wb !== undefined) return wa - wb || fallback(a, b)
  // One learned, one not: place the unlearned one by its alphabetical neighbour's position.
  const near = (loc: string) => {
    let best: number | undefined
    for (const [k, v] of walk) {
      if (!k.startsWith(`${cage}|`)) continue
      const l = k.slice(cage.length + 1)
      if (fallback(l, loc) <= 0 && (best === undefined || v > best)) best = v
    }
    return best ?? -1
  }
  const pa = wa ?? near(a) + 1e-6
  const pb = wb ?? near(b) + 1e-6
  return pa - pb || fallback(a, b)
}
