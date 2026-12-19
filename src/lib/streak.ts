import { locKey, natural, type Part } from './db'

export interface StreakHit { id: string; at: number }
export interface Shelf { cage: Part['cage']; loc: string }

const KEY = 'inv.streak'
export function loadStreak(): { hits: StreakHit[]; shelf?: Shelf } {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? '') } catch { return { hits: [] } }
}
export function saveStreak(s: { hits: StreakHit[]; shelf?: Shelf }): void {
  sessionStorage.setItem(KEY, JSON.stringify(s))
}

/** The path from one of this app's QR labels, as a part id or a shelf. */
export function readLabelPath(path: string): { partId?: string; shelf?: Shelf } {
  const [, kind, a, b] = path.split('/')
  if (kind === 'part' && a) return { partId: decodeURIComponent(a) }
  if (kind === 'shelf' && a && b !== undefined && ['1', '2', '3'].includes(a)) return { shelf: { cage: a as Shelf['cage'], loc: decodeURIComponent(b) } }
  return {}
}

const sameShelf = (p: Part, s: Shelf) => p.cage === s.cage && locKey(p).toLowerCase() === (s.loc.trim() || locKey({ location: '' })).toLowerCase()

/**
 * After a streak along a shelf: which shelf it was (a scanned shelf label, else where most scanned parts
 * live), what on that shelf wasn't scanned, and what was scanned but belongs somewhere else.
 */
export function shelfCheck(scanned: Part[], all: Part[], shelf?: Shelf): { shelf?: Shelf; missing: Part[]; elsewhere: Part[] } {
  let s = shelf
  if (!s && scanned.length) {
    const n = new Map<string, { shelf: Shelf; n: number }>()
    for (const p of scanned) {
      const k = `${p.cage}|${locKey(p).toLowerCase()}`
      const e = n.get(k) ?? { shelf: { cage: p.cage, loc: p.location.trim() }, n: 0 }
      e.n++
      n.set(k, e)
    }
    const best = [...n.values()].sort((a, b) => b.n - a.n)[0]
    // Only a shelf when most of the scans were there: a mixed walk has no shelf to check.
    if (best && best.shelf.loc && best.n * 2 > scanned.length) s = best.shelf
  }
  if (!s) return { missing: [], elsewhere: [] }
  const ids = new Set(scanned.map((p) => p.id))
  const missing = all.filter((p) => !p.obsolete && sameShelf(p, s!) && !ids.has(p.id)).sort((a, b) => natural(a.partNumber, b.partNumber))
  const elsewhere = scanned.filter((p) => !sameShelf(p, s!))
  return { shelf: s, missing, elsewhere }
}
