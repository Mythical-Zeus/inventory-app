import type { Part } from './db'
import { getSettings } from './settings'

function norm(s: string): string {
  return s.toLowerCase().replace(/[\s\-_./]+/g, '')
}

/** Haystack per part: fields joined, also a punctuation-free version so "ab-12/3" matches "ab123". */
export function haystack(p: Part): string {
  const raw = [p.partNumber, p.description, p.manufacturer, p.mfrPartNumber, p.location, p.notes, p.whereUsed, p.vendor, p.vendorPn, p.altNumbers, p.id, p.labelText ?? '', p.category ?? '']
    .join(' ')
    .toLowerCase()
  return raw + ' ' + norm(raw)
}

// ---------- Shop shorthand: BRG finds "bearing", "bearing" finds BRG ----------

/** Built-in groups of words that mean the same in a parts room. Short ones only match as whole words. */
export const SHORTHAND: string[][] = [
  ['bearing', 'brg', 'brgs', 'bearings'], ['stainless', 'ss', 'sst', 's/s'], ['galvanized', 'galv'], ['bolt', 'blt'], ['screw', 'scr'],
  ['socket head cap screw', 'shcs'], ['washer', 'wshr', 'wsh'], ['flange', 'flg'], ['coupling', 'cplg', 'cpl'], ['sprocket', 'sprkt', 'spkt'],
  ['motor', 'mtr'], ['transformer', 'xfmr', 'xfmer'], ['solenoid', 'sol'], ['valve', 'vlv'], ['assembly', 'assy'],
  ['elbow', 'elb', 'ell'], ['fitting', 'ftg', 'fitg'], ['adapter', 'adptr', 'adpt', 'adaptor'], ['hydraulic', 'hyd'], ['pneumatic', 'pneu'],
  ['cylinder', 'cyl'], ['thread', 'thd'], ['quick disconnect', 'qd'], ['contactor', 'cntr'], ['control', 'ctrl'], ['pressure', 'press.'],
  ['temperature', 'temp'], ['regulator', 'regltr'], ['gasket', 'gskt'], ['diameter', 'dia'], ['aluminum', 'alum'],
  ['female', 'fem', 'fnpt'], ['male', 'mnpt'], ['nipple', 'nip'], ['bushing', 'bush', 'bshg'], 
  ['sensor', 'snsr'], ['proximity', 'prox'], ['photoeye', 'photo eye'], ['circuit breaker', 'breaker'],
]

let customText: string | undefined
let customGroups: string[][] = []
/** The user's own list from Settings: one group per line, "BRG = bearing, bearings". */
export function parseShorthand(text: string): string[][] {
  return text.split(/\n+/).map((line) => line.split(/[=,]/).map((w) => w.trim().toLowerCase()).filter(Boolean)).filter((g) => g.length > 1)
}
function groupsFor(term: string): string[] {
  const text = getSettings().shorthand ?? ''
  if (text !== customText) { customText = text; customGroups = parseShorthand(text) }
  const out = new Set<string>()
  for (const g of [...customGroups, ...SHORTHAND]) if (g.includes(term)) for (const w of g) if (w !== term) out.add(w)
  return [...out]
}
const escRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

/** One term's test: plain substring as before, or any shorthand twin as a whole word. */
function termMatcher(t: string): (h: string) => boolean {
  const alts = groupsFor(t)
  const nt = norm(t)
  if (!alts.length) return (h) => h.includes(t) || h.includes(nt)
  const re = new RegExp(`(^|[^a-z0-9])(${alts.map(escRe).join('|')})(?![a-z0-9])`)
  return (h) => h.includes(t) || h.includes(nt) || re.test(h)
}

/** Every whitespace-separated term must appear somewhere. Exact part-number hits rank first. */
export function searchParts(parts: Part[], query: string): Part[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0)
    return [...parts].sort((a, b) => a.partNumber.localeCompare(b.partNumber, undefined, { numeric: true }))
  const q = norm(query)
  const tests = terms.map(termMatcher)
  const scored: { p: Part; score: number }[] = []
  for (const p of parts) {
    const h = haystack(p)
    if (!tests.every((test) => test(h))) continue
    let score = 0
    const pn = norm(p.partNumber)
    const mpn = norm(p.mfrPartNumber)
    const alts = (p.altNumbers ?? '').split(/[;,\n]+/).map(norm).filter(Boolean)
    if (pn === q || mpn === q || p.id.toLowerCase() === q) score += 100
    else if (alts.includes(q)) score += 90
    else if (pn.startsWith(q) || mpn.startsWith(q)) score += 50
    else if (pn.includes(q) || mpn.includes(q)) score += 20
    scored.push({ p, score })
  }
  scored.sort((a, b) => b.score - a.score || a.p.partNumber.localeCompare(b.p.partNumber))
  return scored.map((s) => s.p)
}

// ---------- "Did you mean…?" when a search finds nothing ----------

/** Characters people and label readers swap: O/0, I/L/1, S/5, B/8, Z/2. */
const conf = (t: string) => norm(t).replace(/o/g, '0').replace(/[il]/g, '1').replace(/s/g, '5').replace(/b/g, '8').replace(/z/g, '2')

/** Typos between two strings, a swapped pair of letters counting as one; stops early past `max`. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1)
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    before = prev
    prev = cur
  }
  return prev[b.length]
}

export interface Suggestion { query?: string; parts: Part[] }

/** For a search with no hits: Part #s one slip away, and the query with each unknown word swapped for the nearest known one. */
export function suggest(parts: Part[], query: string): Suggestion {
  const q = query.trim().toLowerCase()
  if (!q) return { parts: [] }
  const nq = norm(q)
  const cq = conf(q)
  const allow = (n: number) => (n >= 8 ? 2 : n >= 4 ? 1 : 0)
  // Part #s (own, maker's, cross-references) that look the same or are one or two keystrokes off.
  const near: { p: Part; d: number }[] = []
  for (const p of parts) {
    let d = 99
    for (const pn of [p.partNumber, p.mfrPartNumber, ...(p.altNumbers ?? '').split(/[;,\n]+/)]) {
      const n = norm(pn ?? '')
      if (!n) continue
      if (conf(n) === cq) d = Math.min(d, 0)
      else if (allow(nq.length)) d = Math.min(d, editDistance(nq, n, allow(nq.length)))
    }
    if (d <= allow(nq.length)) near.push({ p, d })
  }
  near.sort((a, b) => a.d - b.d || a.p.partNumber.localeCompare(b.p.partNumber))
  // Word by word: keep words that occur, replace the others with the closest word on any part.
  const vocab = new Set<string>()
  for (const p of parts) for (const w of `${p.description} ${p.manufacturer} ${p.category ?? ''} ${p.partNumber} ${p.mfrPartNumber}`.toLowerCase().split(/[^a-z0-9.-]+/)) if (w.length >= 3) vocab.add(w)
  const words = q.split(/\s+/)
  let changed = false
  const fixed = words.map((w) => {
    const has = termMatcher(w)
    if (w.length < 4 || parts.some((p) => has(haystack(p)))) return w
    let best = w, bd = allow(w.length) + 1
    for (const v of vocab) {
      const d = editDistance(w, v, allow(w.length))
      if (d < bd || (d === bd && best !== w && v < best)) { bd = d; best = v }
    }
    if (best !== w) changed = true
    return best
  })
  const fq = fixed.join(' ')
  return { query: changed && searchParts(parts, fq).length ? fq : undefined, parts: near.slice(0, 4).map((x) => x.p) }
}
