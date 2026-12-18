import { db, natural, restoreSnapshot, shelfKey, snapshot, withReason, type Cage, type Part, type ShelfPhoto } from './db'

/** A-01, a1, "A 1" and A.1 are the same shelf: upper case, one separator, no leading zeros. */
export function locNorm(loc: string): string {
  return loc.trim().toUpperCase()
    .replace(/([A-Z])(?=\d)|(\d)(?=[A-Z])/g, '$1$2-')
    .split(/[\s._/\\-]+/).filter(Boolean)
    .map((seg) => (/^\d+$/.test(seg) ? String(Number(seg)) : seg))
    .join('-')
}

export interface LocGroup { cage: Cage; key: string; spellings: { loc: string; parts: number }[]; suggest: string }

/** Shelves written more than one way, per cage. Suggests the spelling most parts use (ties: the padded one, A-01). */
export function locationGroups(parts: Part[]): LocGroup[] {
  const m = new Map<string, Map<string, number>>()
  for (const p of parts) {
    const loc = p.location.trim()
    if (!loc) continue
    const k = `${p.cage}|${locNorm(loc)}`
    const g = m.get(k) ?? new Map<string, number>()
    g.set(loc, (g.get(loc) ?? 0) + 1)
    m.set(k, g)
  }
  const out: LocGroup[] = []
  for (const [k, g] of m) {
    if (g.size < 2) continue
    const spellings = [...g].map(([loc, n]) => ({ loc, parts: n })).sort((a, b) => b.parts - a.parts || b.loc.length - a.loc.length || natural(a.loc, b.loc))
    const [cage, key] = k.split('|') as [Cage, string]
    out.push({ cage, key, spellings, suggest: spellings[0].loc })
  }
  return out.sort((a, b) => a.cage.localeCompare(b.cage) || natural(a.key, b.key))
}

/** Renames every spelling in each group to its target. Shelf photos follow when the target has none. Returns an undo. */
export async function applyLocations(groups: { g: LocGroup; to: string }[]): Promise<{ parts: number; undo: () => Promise<void> }> {
  const all = await db.parts.toArray()
  const moves: { p: Part; to: string }[] = []
  for (const { g, to } of groups) for (const p of all) if (p.cage === g.cage && p.location.trim() && p.location.trim() !== to && `${p.cage}|${locNorm(p.location)}` === `${g.cage}|${g.key}`) moves.push({ p, to })
  const snap = await snapshot(moves.map((m) => m.p.id))
  const movedPhotos: { from: ShelfPhoto; toKey: string }[] = []
  const at = Date.now()
  await withReason('Shelf name tidied', () => db.transaction('rw', db.parts, db.history, db.shelfPhotos, async () => {
    await db.parts.bulkUpdate(moves.map((m) => ({ key: m.p.id, changes: { location: m.to, updatedAt: at } })))
    for (const { g, to } of groups) {
      const toKey = shelfKey(g.cage, to)
      if (await db.shelfPhotos.get(toKey)) continue
      for (const sp of g.spellings) {
        const ph = await db.shelfPhotos.get(shelfKey(g.cage, sp.loc))
        if (ph && ph.key !== toKey) { await db.shelfPhotos.put({ ...ph, key: toKey, loc: to }); await db.shelfPhotos.delete(ph.key); movedPhotos.push({ from: ph, toKey }); break }
      }
    }
  }))
  return {
    parts: moves.length,
    undo: async () => {
      await restoreSnapshot(snap)
      for (const m of movedPhotos) { await db.shelfPhotos.delete(m.toKey); await db.shelfPhotos.put(m.from) }
    },
  }
}
