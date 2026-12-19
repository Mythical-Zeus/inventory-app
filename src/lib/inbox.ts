import type { Part } from './db'
import type { FillResult } from './labelFill'
import { matchParts } from './ocr'
import { partForCode } from './barcodes'

export interface PhotoMatch { best?: Part; options: Part[]; via?: string }

/** Which part a photo shows, from what was read off it: a linked box barcode first, then part numbers. */
export function matchPhoto(parts: Part[], r: Pick<FillResult, 'upc' | 'numbers' | 'lines'>): PhotoMatch {
  if (r.upc) {
    const p = partForCode(parts, r.upc)
    if (p) return { best: p, options: [p], via: `box barcode ${r.upc}` }
  }
  const words = r.lines.flatMap((l) => l.split(/\s+/)).map((w) => w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')).filter((w) => w.length >= 3 && /\d/.test(w))
  const cands = [...new Set([...r.numbers.map((n) => n.value), ...words])]
  const m = matchParts(parts, cands)
  const sure = m[0] && m[0].score >= 85 && (!m[1] || m[1].score < m[0].score)
  return { best: sure ? m[0].part : undefined, options: m.slice(0, 5).map((x) => x.part), via: sure ? m[0].via : undefined }
}
