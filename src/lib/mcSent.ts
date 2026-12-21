/** What Maintenance Connection is known to have (item and room names sent to it). Small and kept apart from mc.ts
 *  so screens that only read it don't load the whole MC import/export code. */
export interface Sent { items: string[]; rooms: string[] }
const SENT_KEY = 'inv.mcSent'
const sentKey = (x: string) => x.trim().toUpperCase()

export function mcSent(): Sent {
  try {
    const v = JSON.parse(localStorage.getItem(SENT_KEY) ?? '') as Sent
    return { items: Array.isArray(v.items) ? v.items : [], rooms: Array.isArray(v.rooms) ? v.rooms : [] }
  } catch {
    return { items: [], rooms: [] }
  }
}
const saveSent = (v: Sent) => {
  localStorage.setItem(SENT_KEY, JSON.stringify(v))
  window.dispatchEvent(new Event('inv-mc-sent'))
}

/** Adds to what MC is known to have; returns only what was new (so an import's undo can take it back). */
export function noteSent(add: Sent): Sent {
  const cur = mcSent()
  const added: Sent = { items: [], rooms: [] }
  for (const k of ['items', 'rooms'] as const) {
    const have = new Set(cur[k].map(sentKey))
    for (const x of add[k]) if (x.trim() && !have.has(sentKey(x))) { have.add(sentKey(x)); cur[k].push(x.trim()); added[k].push(x.trim()) }
  }
  if (added.items.length || added.rooms.length) saveSent(cur)
  return added
}

export function forgetSent(drop: Sent): void {
  const cur = mcSent()
  const gone = { items: new Set(drop.items.map(sentKey)), rooms: new Set(drop.rooms.map(sentKey)) }
  saveSent({ items: cur.items.filter((x) => !gone.items.has(sentKey(x))), rooms: cur.rooms.filter((x) => !gone.rooms.has(sentKey(x))) })
}
