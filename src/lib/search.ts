import type { Part } from './db'
import { getSettings } from './settings'

function norm(s: string): string {
  return s.toLowerCase().replace(/[\s\-_./"'#]+/g, '')
}

/** Haystack per part: fields joined, also a punctuation-free version so "ab-12/3" matches "ab123".
 * Kept per part object: a changed part comes back from the database as a new object, so it is rebuilt. */
const hayCache = new WeakMap<Part, string>()
export function haystack(p: Part): string {
  let h = hayCache.get(p)
  if (h === undefined) { h = buildHaystack(p); hayCache.set(p, h) }
  return h
}
function buildHaystack(p: Part): string {
  const raw = [p.partNumber, p.description, p.manufacturer, p.mfrPartNumber, p.location, p.notes, p.whereUsed, p.vendor, p.vendorPn, p.altNumbers, p.id, p.labelText ?? '', p.category ?? '', ...(p.barcodes ?? []), p.docWords ?? '']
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

// ---------- Search tolerance: the same number written another way ----------

/** Characters people and label readers swap: O/0, I/L/1, S/5, B/8, Z/2. */
const conf = (t: string) => norm(t).replace(/o/g, '0').replace(/[il]/g, '1').replace(/s/g, '5').replace(/b/g, '8').replace(/z/g, '2')

const FRACTIONS: [string, number][] = []
for (const d of [2, 4, 8, 16, 32, 64]) for (let n = 1; n < d; n += 2) FRACTIONS.push([`${n}/${d}`, n / d])
const decText = (v: number) => String(+v.toFixed(4))
/** A decimal as a fraction of an inch, if it is one (0.375 → 3/8, 1.5 → 1-1/2). */
function asFraction(v: number): string[] {
  const whole = Math.floor(v + 1e-9), rest = v - whole
  const f = FRACTIONS.find(([, x]) => Math.abs(x - rest) < 1e-4)
  if (!f) return []
  return whole ? [`${whole}-${f[0]}`, `${whole} ${f[0]}`] : [f[0]]
}
/** A fraction as a decimal (3/8 → 0.375, 1-1/2 → 1.5). */
function asDecimal(t: string): number | undefined {
  const m = /^(?:(\d+)[- ])?(\d+)\/(\d+)$/.exec(t)
  if (!m || !+m[3]) return undefined
  return (+(m[1] ?? 0)) + +m[2] / +m[3]
}
const numRe = (lit: string) => new RegExp(`(^|[^0-9./\\-])${escRe(lit)}(?![0-9]|/\\d)`)
const decRe = (v: number) => {
  const [w, f = ''] = decText(v).split('.')
  return new RegExp(`(^|[^0-9./\\-])${w === '0' ? '0?' : w}\\.${f}0*(?![0-9])`)
}

/** Other ways the shop writes the same term, each a test on the haystack. */
export function looseTests(term: string): ((h: string) => boolean)[] {
  const out: ((h: string) => boolean)[] = []
  // Inch marks and words: 1/2" = 1/2in = 1/2 inch = 1/2.
  const t = term.replace(/(\d)\s*(?:"|''|in\.?|inch(?:es)?)$/, '$1')
  if (t !== term) { const nt = norm(t); out.push((h) => h.includes(t) || h.includes(nt)) }
  // Fractions and decimals: 3/8 = .375 = 0.375; 1-1/2 = 1.5.
  const dec = asDecimal(t)
  if (dec !== undefined) { const re = decRe(dec); out.push((h) => re.test(h)) }
  else if (/^\d*\.\d+$/.test(t)) for (const f of asFraction(+t)) { const re = numRe(f); out.push((h) => re.test(h)) }
  // Leading zeros: 06205 = 6205.
  if (/^0+[1-9a-z]/.test(t) && /\d/.test(t)) { const z = norm(t.replace(/^0+/, '')); out.push((h) => h.includes(z)) }
  return out
}

/** Part #s with look-alike characters folded (O→0, I→1…), for terms that hold a digit. */
const confCache = new WeakMap<Part, string>()
function confNumbers(p: Part): string {
  let c = confCache.get(p)
  if (c === undefined) {
    c = [p.partNumber, p.mfrPartNumber, p.vendorPn, p.id, ...(p.altNumbers ?? '').split(/[;,\n]+/)].map((x) => conf(x ?? '')).join(' ')
    confCache.set(p, c)
  }
  return c
}

/** One term's test: plain substring as before, a shorthand twin as a whole word, or the same number written another way. */
function termMatcher(t: string): (h: string, p?: Part) => boolean {
  const alts = groupsFor(t)
  // A decimal keeps its point: 0.5 must not find 6205.
  const nt = /^\d*\.\d+$/.test(t) ? t : norm(t)
  const re = alts.length ? new RegExp(`(^|[^a-z0-9])(${alts.map(escRe).join('|')})(?![a-z0-9])`) : undefined
  const loose = looseTests(t)
  const ct = /\d/.test(t) && nt.length >= 4 ? conf(t) : ''
  return (h, p) => h.includes(t) || h.includes(nt) || !!re?.test(h) || loose.some((f) => f(h)) || (!!ct && !!p && confNumbers(p).includes(ct))
}

const pnOrder = new Intl.Collator(undefined, { numeric: true })
const plainOrder = new Intl.Collator()

/** Every whitespace-separated term must appear somewhere. Exact part-number hits rank first. */
export function searchParts(parts: Part[], query: string): Part[] {
  // "1/2 inch" is one term, not "1/2" and "inch".
  const terms = query.toLowerCase().replace(/(\d)\s+(?:inch(?:es)?|in\.?)(?=\s|$)/g, '$1in').split(/\s+/).filter(Boolean)
  if (terms.length === 0)
    return [...parts].sort((a, b) => pnOrder.compare(a.partNumber, b.partNumber))
  const q = norm(query)
  const tests = terms.map(termMatcher)
  const scored: { p: Part; score: number }[] = []
  for (const p of parts) {
    const h = haystack(p)
    if (!tests.every((test) => test(h, p))) continue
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
  scored.sort((a, b) => b.score - a.score || plainOrder.compare(a.p.partNumber, b.p.partNumber))
  return scored.map((s) => s.p)
}

// ---------- "Did you mean…?" when a search finds nothing ----------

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

/** Every word on the parts (3+ letters), kept for the same list of parts. */
let vocabFor: Part[] | undefined
let vocabSet = new Set<string>()
function vocabOf(parts: Part[]): Set<string> {
  if (parts === vocabFor) return vocabSet
  const v = new Set<string>()
  for (const p of parts) for (const w of `${p.description} ${p.manufacturer} ${p.category ?? ''} ${p.partNumber} ${p.mfrPartNumber}`.toLowerCase().split(/[^a-z0-9.-]+/)) if (w.length >= 3) v.add(w)
  vocabFor = parts; vocabSet = v
  return v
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
  const vocab = vocabOf(parts)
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
