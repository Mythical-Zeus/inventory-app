/** Search by size: "what do I have with a 25 mm bore / for a 1-1/8″ shaft / 42″ long". */
import type { Part } from './db'
import { decodePart, type Decoded } from './sizes'
import { parseAmount } from './units'

export interface DimSearch {
  key: string
  label: string
  hint: string
  /** The size this part has for this search, in mm. */
  get: (d: Decoded) => number | undefined
  /** Exact-match tolerance: fraction of the size, and a floor in mm. */
  tol: [number, number]
}

export const SEARCHES: DimSearch[] = [
  { key: 'shaft', label: 'Shaft / bore', hint: 'Bearing bores, seal shafts, motor shafts', tol: [0.004, 0.08], get: (d) => (d.kind === 'bearing' ? d.dims?.bore : d.kind === 'seal' || d.kind === 'motor' ? d.dims?.shaft : undefined) },
  { key: 'housing', label: 'Housing bore / OD', hint: 'Bearing outside dia., seal housing bore', tol: [0.004, 0.1], get: (d) => (d.kind === 'bearing' ? d.dims?.od : d.kind === 'seal' ? d.dims?.bore : undefined) },
  { key: 'width', label: 'Width', hint: 'Bearing and seal width', tol: [0.01, 0.1], get: (d) => (d.kind === 'bearing' || d.kind === 'seal' ? d.dims?.width : undefined) },
  { key: 'oid', label: 'O-ring ID', hint: 'Inside diameter', tol: [0.015, 0.1], get: (d) => (d.kind === 'oring' ? d.dims?.id : undefined) },
  { key: 'ocs', label: 'O-ring cross-section', hint: 'Thickness', tol: [0.02, 0.05], get: (d) => (d.kind === 'oring' ? d.dims?.cs : undefined) },
  { key: 'belt', label: 'Belt length', hint: 'As marked on the belt', tol: [0.01, 2], get: (d) => (d.kind === 'belt' ? d.dims?.length : undefined) },
  { key: 'pitch', label: 'Chain pitch', hint: 'Chain and sprockets', tol: [0.005, 0.05], get: (d) => (d.kind === 'chain' || d.kind === 'sprocket' ? d.dims?.pitch : undefined) },
  { key: 'thread', label: 'Thread OD', hint: 'Bolts, pipe threads', tol: [0.02, 0.2], get: (d) => (d.kind === 'thread' ? d.dims?.od : undefined) },
]

export interface Hit { p: Part; d: Decoded; size: number; exact: boolean }

/** Stocked parts with this size: exact first, then close ones (within 3%). */
export function partsBySize(parts: Part[], s: DimSearch, mm: number): Hit[] {
  if (!(mm > 0)) return []
  const out: Hit[] = []
  for (const p of parts) {
    const d = decodePart(p)
    if (!d) continue
    const v = s.get(d)
    if (v === undefined) continue
    const off = Math.abs(v - mm)
    const exactTol = Math.max(mm * s.tol[0], s.tol[1])
    if (off <= exactTol) out.push({ p, d, size: v, exact: true })
    else if (off <= Math.max(mm * 0.03, exactTol * 2)) out.push({ p, d, size: v, exact: false })
  }
  return out.sort((a, b) => Number(b.exact) - Number(a.exact) || Math.abs(a.size - mm) - Math.abs(b.size - mm) || a.d.kind.localeCompare(b.d.kind))
}

/** "25", "25mm", "1-1/8", "1 1/8in", "2.5″" → mm. A fraction or an inch mark means inches; `unit` decides the rest. */
export function toMm(text: string, unit: 'mm' | 'in'): number | undefined {
  const t = text.trim().toLowerCase().replace(/["″]|\s*inch(es)?$/, ' in').replace(/\s+/g, ' ').trim()
  const isIn = /\bin$/.test(t) || (/\//.test(t) && !/mm$/.test(t))
  const isMm = /mm$/.test(t)
  const n = parseAmount(t.replace(/\s*(in|mm)$/, ''))
  if (n === undefined || n <= 0) return undefined
  return (isIn || (unit === 'in' && !isMm)) ? n * 25.4 : n
}

/** "bore 25", "shaft 1-1/8", "od 52mm", "belt 42in", "id 20", "pitch 1/2" typed into the lookup box. */
export function parseDimQuery(text: string): { search: DimSearch; mm: number } | undefined {
  const m = /^(bore|shaft|id|od|housing|width|w|cs|length|belt|pitch|thread)\s*[:=]?\s*(.+)$/i.exec(text.trim())
  if (!m) return undefined
  const word = m[1].toLowerCase()
  const key = word === 'bore' || word === 'shaft' ? 'shaft' : word === 'od' || word === 'housing' ? 'housing' : word === 'w' || word === 'width' ? 'width'
    : word === 'id' ? 'oid' : word === 'cs' ? 'ocs' : word === 'length' || word === 'belt' ? 'belt' : word
  const search = SEARCHES.find((s) => s.key === key)
  const mm = toMm(m[2], 'mm')
  return search && mm ? { search, mm } : undefined
}

/** Standard key for a shaft: ANSI B17.1 (inch) or DIN 6885 (metric). Undefined outside the tables. */
const KEY_IN: [number, string][] = [[7 / 16, '3/32'], [9 / 16, '1/8'], [7 / 8, '3/16'], [1.25, '1/4'], [1.375, '5/16'], [1.75, '3/8'], [2.25, '1/2'], [2.75, '5/8'], [3.25, '3/4'], [3.75, '7/8'], [4.5, '1'], [5.5, '1-1/4'], [6.5, '1-1/2']]
const KEY_MM: [number, string][] = [[8, '2 x 2'], [10, '3 x 3'], [12, '4 x 4'], [17, '5 x 5'], [22, '6 x 6'], [30, '8 x 7'], [38, '10 x 8'], [44, '12 x 8'], [50, '14 x 9'], [58, '16 x 10'], [65, '18 x 11'], [75, '20 x 12'], [85, '22 x 14'], [95, '25 x 14'], [110, '28 x 16']]
export function keyFor(mm: number, inch: boolean): string | undefined {
  if (inch) {
    const d = mm / 25.4
    if (d < 5 / 16 - 1e-6) return undefined
    const k = KEY_IN.find(([max]) => d <= max + 1e-6)
    return k ? `${k[1]}″ square key (ANSI B17.1)` : undefined
  }
  if (mm < 6) return undefined
  const k = KEY_MM.find(([max]) => mm <= max + 1e-6)
  return k ? `${k[1]} mm key (DIN 6885)` : undefined
}
