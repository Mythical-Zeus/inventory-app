import { db, withReason, type Part } from './db'

/** Parts that can be used in place of this one (links to deleted parts are skipped). */
export function standInsOf(part: Pick<Part, 'id' | 'standIns'>, byId: Map<string, Part>): Part[] {
  return (part.standIns ?? []).filter((id) => id !== part.id).map((id) => byId.get(id)).filter((p): p is Part => !!p)
}

/** Search hits with the in-stock stand-ins of each out-of-stock hit put right after it. */
export function withStandIns(hits: Part[], all: Part[]): Part[] {
  if (!hits.some((p) => p.quantity <= 0 && p.standIns?.length)) return hits
  const byId = new Map(all.map((p) => [p.id, p]))
  const have = new Set(hits.map((p) => p.id))
  const out: Part[] = []
  for (const p of hits) {
    out.push(p)
    if (p.quantity > 0) continue
    for (const s of standInsOf(p, byId)) if (s.quantity > 0 && !s.obsolete && !have.has(s.id)) { out.push(s); have.add(s.id) }
  }
  return out
}

const label = (p: Part) => p.partNumber || p.description || 'part'

/** Links parts as able to stand in for each other: every one gets every other (links go both ways). */
export async function linkStandIns(id: string, others: string[]): Promise<number> {
  const ids = [...new Set([id, ...others])]
  let added = 0
  await withReason('Edited', () => db.transaction('rw', [db.parts, db.history], async () => {
    const parts = (await db.parts.bulkGet(ids)).filter((p): p is Part => !!p)
    const now = Date.now()
    for (const p of parts) {
      const want = parts.filter((o) => o.id !== p.id && (p.id === id || o.id === id)).map((o) => o.id)
      const next = [...new Set([...(p.standIns ?? []), ...want])]
      if (next.length === (p.standIns ?? []).length) continue
      if (p.id === id) added = next.length - (p.standIns ?? []).length
      await db.parts.update(p.id, { standIns: next, updatedAt: now })
      const names = parts.filter((o) => want.includes(o.id) && !(p.standIns ?? []).includes(o.id)).map(label)
      await db.history.add({ partId: p.id, at: now, reason: 'Edited', changes: [{ field: 'Can use instead', from: '', to: names.join(', ') }] })
    }
  }))
  return added
}

/** Removes the link between two parts (both sides). */
export async function unlinkStandIn(a: string, b: string): Promise<void> {
  await db.transaction('rw', [db.parts, db.history], async () => {
    const [pa, pb] = await db.parts.bulkGet([a, b])
    const now = Date.now()
    for (const [p, o] of [[pa, pb], [pb, pa]] as const) {
      if (!p?.standIns?.includes(o?.id ?? (p === pa ? b : a))) continue
      const gone = p === pa ? b : a
      const next = p.standIns.filter((x) => x !== gone)
      await db.parts.update(p.id, { standIns: next.length ? next : undefined, updatedAt: now })
      await db.history.add({ partId: p.id, at: now, reason: 'Edited', changes: [{ field: 'Can use instead', from: o ? label(o) : '?', to: '' }] })
    }
  })
}

/** Is `p` listed right under `prev` because `prev` is out and `p` can stand in for it? (for the row tag) */
export const standsInFor = (prev: Part | undefined, p: Part) => !!prev && prev.id !== p.id && prev.quantity <= 0 && !!prev.standIns?.includes(p.id)

export interface StandInIdea { part: Part; why: string; exact: boolean }

/** Parts that may stand in for this one: the same size by its code (any brand; same seals first), or listed under
 *  each other's numbers. Only suggestions: the user links the ones that really fit. */
export function suggestStandIns(part: Part, all: Part[], decode: (p: Part) => { key: string; variant?: string; code: string } | undefined): StandInIdea[] {
  const linked = new Set([part.id, ...(part.standIns ?? []), part.replacedBy ?? ''])
  const d = decode(part)
  const nums = (p: Part) => [p.partNumber, p.mfrPartNumber, ...splitNums(p.altNumbers)].map(numKey).filter((k) => k.length >= 4)
  const mine = new Set(nums(part))
  const out: StandInIdea[] = []
  for (const o of all) {
    if (linked.has(o.id) || o.obsolete || o.replacedBy) continue
    const od = d && decode(o)
    if (d && od && od.key === d.key) {
      const exact = (od.variant ?? '') === (d.variant ?? '')
      out.push({ part: o, exact, why: exact ? `Same size and type (${od.code})` : `Same size, ${od.variant || 'open'} not ${d.variant || 'open'} (${od.code})` })
      continue
    }
    if (nums(o).some((k) => mine.has(k))) { out.push({ part: o, exact: true, why: 'Listed under the same number' }); continue }
    // No size code (filters, fuses, belts…): the same kind of item with every number in the description the same.
    if (!d && sameSpecs(part.description, o.description)) out.push({ part: o, exact: false, why: 'Same kind, same numbers in the description' })
  }
  return out.sort((a, b) => Number(b.exact) - Number(a.exact) || Number(b.part.quantity > 0) - Number(a.part.quantity > 0) || b.part.quantity - a.part.quantity).slice(0, 5)
}
const numKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
const splitNums = (s: string | undefined) => (s ?? '').split(/[;,\n]+/)

/** "FILTER ELEMENT, 10 MICRON, 20IN" and "FILTER ELEMENT 20 IN 10MICRON": the first word the same, and the numbers
 *  (with their units) the same both ways, at least one of them. */
export function sameSpecs(a: string, b: string): boolean {
  const first = (s: string) => s.trim().toUpperCase().match(/^[A-Z]+/)?.[0] ?? ''
  const specs = (s: string) => new Set((s.toUpperCase().replace(/(\d)\s+(?=[A-Z"']{1,6}\b)/g, '$1').match(/\d+(?:[./]\d+)?[A-Z"']*/g) ?? []))
  const fa = first(a)
  if (fa.length < 3 || fa !== first(b)) return false
  const sa = specs(a), sb = specs(b)
  return sa.size > 0 && sa.size === sb.size && [...sa].every((x) => sb.has(x))
}
