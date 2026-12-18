import { splitAlts, type Part } from './db'

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
const KEY = 'inv.notDupes'

export const dismissedGroups = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return new Set()
  }
}
export const groupKey = (ids: string[]) => [...ids].sort().join(',')
export function dismissGroup(ids: string[]): void {
  const s = dismissedGroups()
  s.add(groupKey(ids))
  localStorage.setItem(KEY, JSON.stringify([...s]))
}

export interface DupeGroup { reason: string; parts: Part[] }

/** Parts sharing a part number, mfr part number, or cross-reference (ignoring dashes/spaces/case). */
export function duplicateGroups(parts: Part[]): DupeGroup[] {
  const byKey = new Map<string, Set<string>>()
  const reasonOf = new Map<string, string>()
  const add = (k: string, id: string, reason: string) => {
    if (k.length < 3) return
    if (!byKey.has(k)) byKey.set(k, new Set())
    byKey.get(k)!.add(id)
    if (!reasonOf.has(k)) reasonOf.set(k, reason)
  }
  for (const p of parts) {
    const keys = new Set([norm(p.partNumber), norm(p.mfrPartNumber), ...splitAlts(p.altNumbers).map(norm)])
    keys.forEach((k) => add(k, p.id, p.partNumber || p.mfrPartNumber))
  }
  // Union overlapping sets into groups.
  const parent = new Map<string, string>()
  const find = (x: string): string => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x)!)), parent.get(x)!))
  parts.forEach((p) => parent.set(p.id, p.id))
  const firstKey = new Map<string, string>()
  for (const [k, ids] of byKey) {
    const arr = [...ids]
    if (arr.length < 2) continue
    arr.forEach((id) => { if (!firstKey.has(id)) firstKey.set(id, k) })
    for (let i = 1; i < arr.length; i++) parent.set(find(arr[i]), find(arr[0]))
  }
  const groups = new Map<string, Part[]>()
  for (const p of parts) {
    if (!firstKey.has(p.id)) continue
    const r = find(p.id)
    if (!groups.has(r)) groups.set(r, [])
    groups.get(r)!.push(p)
  }
  const dismissed = dismissedGroups()
  return [...groups.values()]
    .filter((g) => g.length > 1 && !dismissed.has(groupKey(g.map((p) => p.id))))
    .map((g) => ({ reason: reasonOf.get(firstKey.get(g[0].id)!) ?? '', parts: g }))
}

/** Groups from look-alike photo pairs (joined when they share a part), minus dismissed groups and ones already found by number. */
export function photoGroups(pairs: { a: string; b: string; score: number }[], parts: Part[], known: DupeGroup[]): DupeGroup[] {
  const byId = new Map(parts.map((p) => [p.id, p]))
  const parent = new Map<string, string>()
  const find = (x: string): string => { const p = parent.get(x) ?? x; if (p === x) return x; const r = find(p); parent.set(x, r); return r }
  const best = new Map<string, number>()
  for (const { a, b, score } of pairs) {
    if (!byId.has(a) || !byId.has(b)) continue
    parent.set(find(a), find(b))
    best.set(a, Math.max(best.get(a) ?? 0, score)); best.set(b, Math.max(best.get(b) ?? 0, score))
  }
  const groups = new Map<string, string[]>()
  for (const id of best.keys()) groups.set(find(id), [...(groups.get(find(id)) ?? []), id])
  const dismissed = dismissedGroups()
  const knownKeys = new Set(known.map((g) => groupKey(g.parts.map((p) => p.id))))
  return [...groups.values()]
    .filter((ids) => ids.length > 1 && ids.length <= 6 && !dismissed.has(groupKey(ids)) && !knownKeys.has(groupKey(ids)))
    .map((ids) => ({ reason: `Photos look alike (${Math.round(Math.max(...ids.map((i) => best.get(i)!)) * 100)}%)`, parts: ids.map((i) => byId.get(i)!) }))
    .sort((x, y) => y.reason.localeCompare(x.reason))
}
