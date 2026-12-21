import { db, withReason } from './db'

export const LONG_DAYS = 7
const NAMES = 'inv.lendNames'
export const recentNames = (): string[] => { try { return JSON.parse(localStorage.getItem(NAMES) ?? '[]') } catch { return [] } }

/** Taken off the shelf for someone (a job with no work order): the quantity goes down now and the part shows who
 *  has it until it comes back or is used. */
export async function lend(partId: string, who: string, qty: number): Promise<void> {
  const name = who.trim()
  if (!name || !(qty > 0)) return
  await withReason(`Lent to ${name}`, () => db.transaction('rw', db.parts, async () => {
    const p = await db.parts.get(partId)
    if (!p) return
    await db.parts.update(partId, { quantity: Math.max(0, p.quantity - qty), borrowed: [...(p.borrowed ?? []), { who: name, qty, at: Date.now() }], updatedAt: Date.now() })
  }))
  localStorage.setItem(NAMES, JSON.stringify([name, ...recentNames().filter((n) => n.toLowerCase() !== name.toLowerCase())].slice(0, 12)))
}

/** Settled: `back` puts the quantity back on the shelf; otherwise it was used and stays off. */
export async function settle(partId: string, index: number, back: boolean): Promise<void> {
  const p = await db.parts.get(partId)
  const b = p?.borrowed?.[index]
  if (!p || !b) return
  const rest = p.borrowed!.filter((_, i) => i !== index)
  await withReason(back ? `Back from ${b.who}` : `Used by ${b.who}`, () => db.parts.update(partId, { ...(back ? { quantity: p.quantity + b.qty } : {}), borrowed: rest.length ? rest : undefined, updatedAt: Date.now() }))
}
