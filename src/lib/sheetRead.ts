import type { Part } from './db'
import type { BoxWord } from './ocr'

const key = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** OCR swaps on printed part numbers. */
const loose = (s: string) => key(s).replace(/O/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2')

/** A handwritten count as OCR reads it: digits, with the usual letter-for-digit mistakes put right. */
export function readNumber(raw: string): number | undefined {
  const t = raw.trim().replace(/^[^\dOoIlSsBZz|]+|[^\dOoIlSsBZz|]+$/g, '')
    .replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8').replace(/[Zz]/g, '2').replace(',', '.')
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(t)) return undefined
  return Number(t)
}

export interface SheetRow { part: Part; value?: number; raw?: string }

/**
 * Reads a photo of a filled-in count sheet: each printed Part # is found, then the handwritten number on the same
 * row in the "Counted" column (to the right of where that header is). Rows with nothing written come back without a value.
 */
export function readSheet(lines: BoxWord[][], parts: Part[]): { rows: SheetRow[]; header: boolean } {
  const all = lines.flat()
  const W = Math.max(1, ...all.map((w) => w.x1))
  const head = all.find((w) => /^count(ed)?$/i.test(w.text.replace(/[^A-Za-z]/g, '')))
  // Without the header found, the counted column is the right fifth of the page.
  const colX = head ? head.x0 - (head.x1 - head.x0) * 0.4 : W * 0.8
  const byKey = new Map<string, Part>(), byLoose = new Map<string, Part>()
  for (const p of parts) {
    const k = key(p.partNumber)
    if (k.length < 3) continue
    if (!byKey.has(k)) byKey.set(k, p)
    if (!byLoose.has(loose(p.partNumber))) byLoose.set(loose(p.partNumber), p)
  }
  const found = new Map<string, { part: Part; cy: number; h: number }>()
  for (const line of lines) {
    const left = line.filter((w) => w.x1 < colX)
    for (let i = 0; i < left.length; i++) {
      for (const span of [3, 2, 1]) {
        if (i + span > left.length) continue
        const ws = left.slice(i, i + span)
        const t = ws.map((w) => w.text).join('')
        const p = byKey.get(key(t)) ?? byLoose.get(loose(t))
        if (p && !found.has(p.id)) {
          const y0 = Math.min(...ws.map((w) => w.y0)), y1 = Math.max(...ws.map((w) => w.y1))
          found.set(p.id, { part: p, cy: (y0 + y1) / 2, h: y1 - y0 })
          i += span - 1
          break
        }
      }
    }
  }
  // Numbers in the counted column, each given to the nearest row (within most of a row's height).
  const nums = all.filter((w) => (w.x0 + w.x1) / 2 > colX && readNumber(w.text) !== undefined && w !== head)
  const rows = [...found.values()].sort((a, b) => a.cy - b.cy)
  const got: { x: number; text: string }[][] = rows.map(() => [])
  const pitch = rows.length > 1 ? Math.min(...rows.slice(1).map((r, i) => r.cy - rows[i].cy).filter((d) => d > 0)) : Infinity
  for (const n of nums) {
    const cy = (n.y0 + n.y1) / 2
    let best = -1, bestD = Infinity
    rows.forEach((r, i) => { const d = Math.abs(r.cy - cy); if (d < bestD) { bestD = d; best = i } })
    if (best < 0) continue
    const reach = Math.max(rows[best].h, Math.min(pitch * 0.6, rows[best].h * 2.5))
    if (bestD <= reach) got[best].push({ x: n.x0, text: n.text })
  }
  // Pieces of one number read apart ("1" "2") are joined in reading order.
  const out: SheetRow[] = rows.map((r, i) => {
    const raw = got[i].sort((a, b) => a.x - b.x).map((g) => g.text).join('')
    return raw ? { part: r.part, raw, value: readNumber(raw) } : { part: r.part }
  })
  return { rows: out, header: !!head }
}
