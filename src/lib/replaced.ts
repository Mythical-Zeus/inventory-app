import { db, savePart, splitAlts, withReason, type Part } from './db'

/** The part that replaced this one, following a chain (A → B → C) to its end. Undefined if none, or it was deleted. */
export function replacementOf(part: Pick<Part, 'id' | 'replacedBy'>, byId: Map<string, Part>): Part | undefined {
  let cur: Part | undefined
  let next = part.replacedBy
  const seen = new Set([part.id])
  while (next && !seen.has(next)) {
    const p = byId.get(next)
    if (!p) break
    seen.add(next)
    cur = p
    next = p.replacedBy
  }
  return cur
}

/** Parts that this one replaced (directly). */
export const replacesOf = (id: string, parts: Part[]) => parts.filter((p) => p.replacedBy === id)

/** Could `newId` replace `oldId`? Not itself, and not a part that is (through a chain) already replaced by it. */
export function canReplace(oldId: string, newId: string, byId: Map<string, Part>): boolean {
  if (oldId === newId) return false
  const n = byId.get(newId)
  return !!n && replacementOf(n, byId)?.id !== oldId && n.replacedBy !== oldId
}

/** Search hits with each replaced part's replacement put right after it (when it isn't a hit already). */
export function withReplacements(hits: Part[], all: Part[]): Part[] {
  if (!hits.some((p) => p.replacedBy)) return hits
  const byId = new Map(all.map((p) => [p.id, p]))
  const have = new Set(hits.map((p) => p.id))
  const out: Part[] = []
  for (const p of hits) {
    out.push(p)
    const r = p.replacedBy ? replacementOf(p, byId) : undefined
    if (r && !have.has(r.id)) { out.push(r); have.add(r.id) }
  }
  return out
}

/**
 * Links an old part to the one that replaced it. Optionally marks the old one obsolete (left out of counts)
 * and adds its Part # to the new part's "Also known as", so either number finds the new part.
 */
export async function setReplacedBy(oldId: string, newId: string, opts: { obsolete: boolean; addAlt: boolean }) {
  const [o, n] = await db.parts.bulkGet([oldId, newId])
  if (!o || !n) return
  // Never a loop (the new part already, through a chain, replaced by the old one).
  const all = await db.parts.toArray()
  if (!canReplace(oldId, newId, new Map(all.map((p) => [p.id, p])))) throw new Error('That part is already replaced by this one.')
  await withReason('Replaced', async () => {
    await db.transaction('rw', [db.parts, db.history], async () => {
      await savePart({ ...o, replacedBy: newId, obsolete: opts.obsolete ? true : o.obsolete })
      const pn = o.partNumber.trim()
      if (opts.addAlt && pn && pn !== n.partNumber.trim() && !splitAlts(n.altNumbers).includes(pn))
        await savePart({ ...n, altNumbers: [...splitAlts(n.altNumbers), pn].join('; ') })
      await db.history.add({ partId: oldId, at: Date.now(), reason: 'Replaced', changes: [{ field: 'Replaced by', from: '', to: n.partNumber || n.description }] })
    })
  })
}

export async function clearReplacedBy(oldId: string) {
  const o = await db.parts.get(oldId)
  if (!o?.replacedBy) return
  const was = await db.parts.get(o.replacedBy)
  await db.transaction('rw', [db.parts, db.history], async () => {
    await db.parts.update(oldId, { replacedBy: undefined, updatedAt: Date.now() })
    await db.history.add({ partId: oldId, at: Date.now(), reason: 'Edited', changes: [{ field: 'Replaced by', from: was?.partNumber || was?.description || '?', to: '' }] })
  })
}
