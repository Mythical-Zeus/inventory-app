import type { Part } from './db'

/** Part numbers compared without case, spaces or punctuation: "6203-2RS" = "6203 2rs". */
export const pnKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

const usable = (k: string) => k.length >= 4 && /\d/.test(k)

/** Every number a part is known by, as keys. */
export function partKeys(p: Part): string[] {
  const all = [p.partNumber, p.mfrPartNumber, p.vendorPn, ...p.altNumbers.split(/[,;|\n]+/)]
  return [...new Set(all.map(pnKey).filter(usable))]
}

/** Does a word on the page look like a part number (not a page number, size or date)? */
export function looksLikePn(word: string): boolean {
  const w = word.replace(/^[(\["'#:]+|[)\]"',.;:]+$/g, '')
  const k = pnKey(w)
  if (k.length < 4 || k.length > 24 || !/\d/.test(k)) return false
  if (/^\d+([.,]\d+)?$/.test(w)) return k.length >= 5 && !/[.,]/.test(w) // plain numbers: 5+ digits, no decimals
  if (/^\d{1,4}[/-]\d{1,2}[/-]\d{2,4}$/.test(w)) return false // dates
  if (/^\d+([.,]\d+)?(mm|in|cm|m|v|vac|vdc|a|hz|kw|hp|w|rpm|psi|bar|lb|lbs|kg|ft|°[cf]?)$/i.test(w)) return false // measurements
  return true
}

export interface ManualHit { part: Part; page: number; line: string }
export interface ManualOther { number: string; page: number; line: string }
export interface ManualResult { hits: ManualHit[]; others: ManualOther[]; words: number }

/** Finds the parts a manual mentions. pages[i] is the text lines of page i + 1.
 * Words are tried alone and in pairs, so "6203 2RS" on the page finds part 6203-2RS. */
export function matchManual(pages: string[][], parts: Part[]): ManualResult {
  const byKey = new Map<string, Part>()
  for (const p of parts) for (const k of partKeys(p)) if (!byKey.has(k)) byKey.set(k, p)
  const hits = new Map<string, ManualHit>()
  const others = new Map<string, ManualOther>()
  let words = 0
  pages.forEach((lines, pi) => {
    for (const raw of lines) {
      const line = raw.replace(/\s+/g, ' ').trim()
      const ws = line.split(' ').filter(Boolean)
      words += ws.length
      const used = new Set<number>()
      for (let i = 0; i < ws.length; i++) {
        for (const span of [3, 2, 1]) {
          if (i + span > ws.length) continue
          const k = pnKey(ws.slice(i, i + span).join(''))
          const p = usable(k) ? byKey.get(k) : undefined
          if (p) {
            if (!hits.has(p.id)) hits.set(p.id, { part: p, page: pi + 1, line })
            for (let j = i; j < i + span; j++) used.add(j)
            break
          }
        }
      }
      ws.forEach((w, i) => {
        if (used.has(i) || !looksLikePn(w)) return
        const k = pnKey(w)
        if (!others.has(k)) others.set(k, { number: w.replace(/^[(\["'#:]+|[)\]"',.;:]+$/g, ''), page: pi + 1, line })
      })
    }
  })
  // A number that is part of a found part's number ("6203" next to "6203-2RS") isn't worth listing.
  const found = [...hits.values()].flatMap((h) => partKeys(h.part))
  const rest = [...others.entries()].filter(([k]) => !found.some((f) => f.includes(k))).map(([, o]) => o)
  return { hits: [...hits.values()], others: rest, words }
}

/** Groups pdf.js text items into lines (new line on an end-of-line mark or when the baseline moves). */
export function itemsToLines(items: { str: string; hasEOL?: boolean; transform?: number[] }[]): string[] {
  const lines: string[] = []
  let cur = ''
  let y: number | undefined
  for (const it of items) {
    const iy = it.transform?.[5]
    if (y !== undefined && iy !== undefined && Math.abs(iy - y) > 2 && cur.trim()) { lines.push(cur); cur = '' }
    if (iy !== undefined) y = iy
    cur += (cur && !cur.endsWith(' ') && it.str && !it.str.startsWith(' ') ? ' ' : '') + it.str
    if (it.hasEOL) { if (cur.trim()) lines.push(cur); cur = '' }
  }
  if (cur.trim()) lines.push(cur)
  return lines
}
