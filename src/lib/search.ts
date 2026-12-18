import type { Part } from './db'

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

/** Every whitespace-separated term must appear somewhere. Exact part-number hits rank first. */
export function searchParts(parts: Part[], query: string): Part[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0)
    return [...parts].sort((a, b) => a.partNumber.localeCompare(b.partNumber, undefined, { numeric: true }))
  const q = norm(query)
  const scored: { p: Part; score: number }[] = []
  for (const p of parts) {
    const h = haystack(p)
    if (!terms.every((t) => h.includes(t) || h.includes(norm(t)))) continue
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
