import type { Part } from './db'
import type { BoxWord } from './ocr'
import { PAGE_RE, SHEET_RE, type SheetRecord } from './countSheet'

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

export interface Rect { x0: number; y0: number; x1: number; y1: number; /** Digit boxes across (read one by one). */ cells?: number }
export interface SheetRow { part: Part; value?: number; raw?: string; /** Where its count boxes are in the photo (when known). */ box?: Rect }
export interface SheetRead {
  rows: SheetRow[]
  header: boolean
  /** The printed sheet this photo is of, when its code was read and this phone made it. */
  sheet?: { id: string; page: number; pages: number; known: boolean }
  /** Rows on this page whose place couldn't be worked out. */
  lost: number
}

/** The printed sheet code and page in a photo ("SHEET K7Q2  PAGE 2 OF 3"). */
export function sheetCode(lines: BoxWord[][]): { id: string; page?: number; pages?: number } | undefined {
  const texts = [...lines.map((l) => l.map((w) => w.text).join(' ')), lines.flat().map((w) => w.text).join(' ')]
  for (const raw of texts) {
    const t = raw.toUpperCase().replace(/0F\b/g, 'OF')
    const m = SHEET_RE.exec(t)
    if (!m) continue
    const p = PAGE_RE.exec(t)
    return { id: m[1], page: p ? Number(p[1]) : undefined, pages: p ? Number(p[2]) : undefined }
  }
  return undefined
}

/** Least squares line through points: y = a + b·x. */
function fitLine(pts: [number, number][]): { a: number; b: number } | undefined {
  if (pts.length < 2) return undefined
  const n = pts.length
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n
  const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0)
  if (sxx < 1e-9) return undefined
  const b = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx
  return { a: my - b * mx, b }
}

/**
 * Reads a photo of a filled-in count sheet. Each printed Part # is found; with the sheet's saved layout (sheets
 * this phone printed) every row's count boxes are placed from the rows that were found, even rows whose Part #
 * didn't read. Numbers OCR saw in the boxes are filled in; the caller reads each row's boxes again more closely.
 */
export function readSheet(lines: BoxWord[][], parts: Part[], rec?: SheetRecord): SheetRead {
  const all = lines.flat()
  const W = Math.max(1, ...all.map((w) => w.x1))
  // The "Counted" column heading: level with "Description" (OCR can split that row; the title and notes say "count" too).
  const isCounted = (w: BoxWord) => /^count(ed)?$/i.test(w.text.replace(/[^A-Za-z]/g, ''))
  const desc = all.find((w) => /^descr/i.test(w.text))
  const cy = (w: BoxWord) => (w.y0 + w.y1) / 2
  const head = (desc
    ? all.filter((w) => isCounted(w) && w.x0 > desc.x1 && Math.abs(cy(w) - cy(desc)) < 1.6 * (desc.y1 - desc.y0) && w.text.replace(/[^A-Za-z.]/g, "").slice(-1) !== ".")
    : all.filter((w) => w.text === "Counted")).sort((x, y) => x.x0 - y.x0)[0]
  const code = sheetCode(lines)
  const pageRows = rec && code?.id === rec.id && code.page ? rec.pages[code.page - 1] : undefined
  const onPage = pageRows ? new Set(pageRows.map((r) => r.partId)) : undefined
  const pool = onPage ? parts.filter((p) => onPage.has(p.id)) : parts
  // Without the header found, the counted column is the right fifth of the page.
  const colX = head ? head.x0 - (head.x1 - head.x0) * 0.4 : W * 0.8
  const byKey = new Map<string, Part>(), byLoose = new Map<string, Part>()
  for (const p of pool) {
    const k = key(p.partNumber)
    if (k.length < (onPage ? 2 : 3)) continue
    if (!byKey.has(k)) byKey.set(k, p)
    if (!byLoose.has(loose(p.partNumber))) byLoose.set(loose(p.partNumber), p)
  }
  const found = new Map<string, { part: Part; cy: number; h: number; x0: number }>()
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
          found.set(p.id, { part: p, cy: (y0 + y1) / 2, h: y1 - y0, x0: ws[0].x0 })
          i += span - 1
          break
        }
      }
    }
  }

  // Rows in page order, each with where its boxes are.
  type Placed = { part: Part; cy: number; h: number; box?: Rect }
  let placed: Placed[] = []
  let lost = 0
  const byId = new Map(parts.map((p) => [p.id, p]))
  const fy = pageRows && fitLine(pageRows.filter((r) => found.has(r.partId)).map((r) => [r.y, found.get(r.partId)!.cy]))
  if (pageRows && rec && fy && fy.b > 0) {
    const fx = [...found.values()]
    const pnPx = fx.reduce((s, f) => s + f.x0, 0) / fx.length
    // Inches → pixels across: from the Part # column and the "Counted" heading; or the same scale as down the page.
    const d = head && head.x0 > pnPx ? (head.x0 - pnPx) / (rec.boxX - rec.pnX) : fy.b
    const c = pnPx - d * rec.pnX
    const hText = fx.reduce((s, f) => s + f.h, 0) / fx.length
    // A tilted photo: the heading row's slope (Part # … Counted) moves the boxes up or down across the page.
    const partWord = all.find((w) => /^part$/i.test(w.text) && (!head || Math.abs(w.y0 - head.y0) < 4 * (head.y1 - head.y0)))
    const tilt = head && partWord && head.x0 > partWord.x1 ? ((head.y0 + head.y1) / 2 - (partWord.y0 + partWord.y1) / 2) / (head.x0 - partWord.x0) : 0
    const lift = Math.abs(tilt) < 0.15 ? tilt * (c + d * rec.boxX - pnPx) : 0
    for (const r of pageRows) {
      const part = byId.get(r.partId)
      if (!part) { lost++; continue }
      // Boxes sit from 0.22 in above the text line to 0.06 in below it; the text's middle is ~0.04 in above it.
      const at = (inch: number) => fy.a + fy.b * (inch + 0.04) + lift
      placed.push({ part, cy: found.get(r.partId)?.cy ?? at(r.y), h: hText, box: { x0: c + d * rec.boxX, x1: c + d * (rec.boxX + rec.boxW * rec.boxes), y0: at(r.y - 0.25), y1: at(r.y + 0.08), cells: rec.boxes } })
    }
  } else {
    placed = [...found.values()].sort((a, b) => a.cy - b.cy).map((f) => ({ part: f.part, cy: f.cy, h: f.h }))
    if (pageRows) lost = pageRows.length - placed.length
  }

  // Numbers OCR saw in the counted column, each given to the nearest row (within most of a row's spacing).
  const nums = all.filter((w) => (w.x0 + w.x1) / 2 > colX && readNumber(w.text) !== undefined && w !== head && w.y0 > (head?.y1 ?? 0))
  const pitch = placed.length > 1 ? Math.min(...placed.slice(1).map((r, i) => r.cy - placed[i].cy).filter((d) => d > 0)) : Infinity
  const got: { x: number; text: string }[][] = placed.map(() => [])
  for (const n of nums) {
    const cy = (n.y0 + n.y1) / 2
    let best = -1, bestD = Infinity
    placed.forEach((r, i) => { const dd = Math.abs((r.box ? (r.box.y0 + r.box.y1) / 2 : r.cy) - cy); if (dd < bestD) { bestD = dd; best = i } })
    if (best < 0) continue
    const reach = Math.max(placed[best].h, Math.min(pitch * 0.6, placed[best].h * 2.5))
    if (bestD <= reach) got[best].push({ x: n.x0, text: n.text })
  }
  // Pieces of one number read apart ("1" "2") are joined in reading order.
  const rows: SheetRow[] = placed.map((r, i) => {
    const raw = got[i].sort((a, b) => a.x - b.x).map((g) => g.text).join('')
    return { part: r.part, ...(r.box ? { box: r.box } : {}), ...(raw ? { raw, value: readNumber(raw) } : {}) }
  })
  return { rows, header: !!head, sheet: code?.page ? { id: code.id, page: code.page, pages: code.pages ?? code.page, known: !!pageRows } : undefined, lost }
}
