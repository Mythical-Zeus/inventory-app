import { db, NO_LOCATION, type CountEntry, type CountRun } from './db'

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
 * Sorts shelves in one cage by the learned walk. Learned shelves go in walk order; a new shelf goes right after its
 * nearest learned neighbour in the A-1, A-2 order (or before the next one, if it comes first), so new shelves don't
 * pile up at the end. A cage with nothing learned, and parts with no location, keep the caller's own order.
 * Each shelf's place is worked out once, so sorting thousands of parts stays quick.
 */
export function walkSort(walk: Map<string, number>, fallback: (a: string, b: string) => number): (cage: string, a: string, b: string) => number {
  const cages = new Map<string, { loc: string; at: number }[]>()
  for (const [k, at] of walk) {
    const i = k.indexOf('|')
    const cage = k.slice(0, i)
    const l = cages.get(cage)
    if (l) l.push({ loc: k.slice(i + 1), at })
    else cages.set(cage, [{ loc: k.slice(i + 1), at }])
  }
  for (const l of cages.values()) l.sort((a, b) => fallback(a.loc, b.loc))
  const places = new Map<string, number>()
  const place = (cage: string, loc: string, learned: { loc: string; at: number }[]) => {
    const key = `${cage}|${loc}`
    let p = walk.get(key) ?? places.get(key)
    if (p === undefined) {
      if (loc === NO_LOCATION) p = 2
      else {
        const next = learned.findIndex((x) => fallback(x.loc, loc) > 0)
        p = next === 0 ? learned[0].at - 1e-6 : learned[next < 0 ? learned.length - 1 : next - 1].at + 1e-6
      }
      places.set(key, p)
    }
    return p
  }
  return (cage, a, b) => {
    const learned = cages.get(cage)
    return (learned ? place(cage, a, learned) - place(cage, b, learned) : 0) || fallback(a, b)
  }
}
