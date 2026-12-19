import { splitAlts, type Part } from './db'
import { decodePart, KIND_NAME } from './sizes'

const key = (s: string | undefined) => (s ?? '').toLowerCase().replace(/[\s\-_./"'#]+/g, '')

export interface LookAlike { part: Part; why: string }

/**
 * Parts already on the phone that look like the one being added: the same number anywhere (Part #,
 * maker's #, cross-references) or the same size. The same Part # on the same shelf has its own warning.
 */
export function lookAlikes(draft: Part, all: Part[], where: (p: Part) => string): LookAlike[] {
  const nums = [draft.partNumber, draft.mfrPartNumber, ...splitAlts(draft.altNumbers)].map(key).filter((n) => n.length >= 3)
  const size = draft.partNumber || draft.mfrPartNumber || draft.description ? decodePart(draft) : undefined
  const out: LookAlike[] = []
  for (const p of all) {
    if (p.id === draft.id || p.obsolete) continue
    const theirs = [p.partNumber, p.mfrPartNumber, ...splitAlts(p.altNumbers)].map(key)
    const shared = nums.find((n) => theirs.includes(n))
    if (shared) {
      const samePn = key(p.partNumber) === key(draft.partNumber)
      const sameShelf = p.cage === draft.cage && p.location.trim().toLowerCase() === draft.location.trim().toLowerCase()
      if (samePn && sameShelf) continue
      out.push({ part: p, why: `${samePn ? 'Same Part #' : 'Same number'} at ${where(p)}` })
      continue
    }
    if (size) {
      const theirSize = decodePart(p)
      if (theirSize?.key === size.key) out.push({ part: p, why: `Same size (${KIND_NAME[size.kind].toLowerCase()} ${size.code}${theirSize.variant && theirSize.variant !== size.variant ? `, ${theirSize.variant}` : ''}) at ${where(p)}` })
    }
  }
  return out.slice(0, 4)
}
