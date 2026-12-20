import { db, HISTORY_FIELDS, undoCount, withReason, type CountEntry, type HistoryEntry, type Part } from './db'

/** History names back to Part fields. Notes (only "changed" is kept) and Machines (links) can't be put back. */
const FIELD_OF = new Map(Object.entries(HISTORY_FIELDS).filter(([k]) => k !== 'notes' && k !== 'whereUsed').map(([k, name]) => [name, k as keyof Part]))
const BOOLS = new Set<keyof Part>(['critical', 'obsolete', 'shopStock'])
const OPTIONAL = new Set<keyof Part>(['useBy'])

/** A part's field as history writes it ("Yes"/"No" for switches, '' for empty). */
export function shown(p: Part, k: keyof Part): string {
  const v = p[k] as unknown
  if (BOOLS.has(k)) return v ? 'Yes' : 'No'
  return v === undefined || v === null ? '' : String(v)
}

/** The value to write back for a field, from history text. */
function value(k: keyof Part, s: string): unknown {
  if (k === 'quantity') return Number(s) || 0
  if (BOOLS.has(k)) return s === 'Yes'
  if (OPTIONAL.has(k) && s === '') return undefined
  return s
}

export type UndoState = { kind: 'ok'; fields: string[]; skipped: string[] } | { kind: 'changed'; field: string } | { kind: 'none'; why: string }

/** Can this history entry be undone now? Only if every field it changed still holds what it set. */
export function canUndo(h: HistoryEntry, part: Part | undefined): UndoState {
  if (!part) return { kind: 'none', why: 'Part deleted' }
  if (!h.changes.length) return { kind: 'none', why: '' }
  const fields: string[] = [], skipped: string[] = []
  for (const c of h.changes) {
    const k = FIELD_OF.get(c.field)
    if (!k) { skipped.push(c.field); continue }
    if (shown(part, k) !== c.to) return { kind: 'changed', field: c.field }
    fields.push(c.field)
  }
  return fields.length ? { kind: 'ok', fields, skipped } : { kind: 'none', why: '' }
}

/** Puts back what a history entry changed (logged as "Undo"). Returns false if something changed it again since. */
export async function undoChange(h: HistoryEntry): Promise<boolean> {
  return withReason('Undo', () => db.transaction('rw', db.parts, async () => {
    const part = await db.parts.get(h.partId)
    if (canUndo(h, part).kind !== 'ok') return false
    const mods: Record<string, unknown> = {}
    for (const c of h.changes) { const k = FIELD_OF.get(c.field); if (k) mods[k] = value(k, c.from) }
    await db.parts.update(h.partId, { ...mods, updatedAt: Date.now() })
    return true
  }))
}

/** A count can be undone if it is the part's latest count and the quantity is still what it counted. */
export function canUndoCount(c: CountEntry, part: Part | undefined, latestAt: number): UndoState {
  if (!part) return { kind: 'none', why: 'Part deleted' }
  if (c.counted === c.expected) return { kind: 'none', why: '' }
  if (c.at < latestAt || part.quantity !== c.counted) return { kind: 'changed', field: 'Quantity' }
  return { kind: 'ok', fields: ['Quantity'], skipped: [] }
}
export const undoCountEntry = (c: CountEntry) => undoCount(c.runId, c.partId)

export const WEEK = 7 * 86400000
