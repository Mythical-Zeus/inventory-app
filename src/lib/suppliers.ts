import type { Part } from './db'

export interface SupplierLink { name: string; url: string }

/** {q} = maker's part # (or part #), {mfr} = manufacturer. Editable in Settings. */
export const DEFAULT_SUPPLIERS: SupplierLink[] = [
  { name: 'Grainger', url: 'https://www.grainger.com/search?searchQuery={q}' },
  { name: 'McMaster-Carr', url: 'https://www.mcmaster.com/{q}' },
  { name: 'Motion', url: 'https://www.motion.com/products/search;q={q}' },
  { name: 'MSC', url: 'https://www.mscdirect.com/browse/tn?searchterm={q}' },
  { name: 'Zoro', url: 'https://www.zoro.com/search?q={q}' },
  { name: 'Google', url: 'https://www.google.com/search?q={mfr}+{q}' },
]

export function lookupQuery(p: Pick<Part, 'mfrPartNumber' | 'partNumber'>): string {
  return (p.mfrPartNumber || p.partNumber).trim()
}

export function supplierUrl(link: SupplierLink, p: Pick<Part, 'mfrPartNumber' | 'partNumber' | 'manufacturer'>): string {
  const q = encodeURIComponent(lookupQuery(p))
  const mfr = encodeURIComponent(p.manufacturer.trim())
  return link.url.replace(/\{q\}/g, q).replace(/\{mfr\}\+?/g, mfr ? `${mfr}+` : '')
}
