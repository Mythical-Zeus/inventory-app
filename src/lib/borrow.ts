import { db, tidyNum, withReason } from './db'

export const LONG_DAYS = 7
const NAMES = 'inv.lendNames'
export const recentNames = (): string[] => { try { return JSON.parse(localStorage.getItem(NAMES) ?? '[]') } catch { return [] } }

/** Taken off the shelf for someone (a job with no work order): the quantity goes down now and the part shows who
 *  has it until it comes back or is used. Never more than is on the shelf. Returns how many were lent (0: none). */
export async function lend(partId: string, who: string, qty: number): Promise<number> {
  const name = who.trim()
  if (!name || !(qty > 0)) return 0
  let took = 0
  await withReason(`Lent to ${name}`, () => db.transaction('rw', db.parts, async () => {
    const p = await db.parts.get(partId)
    if (!p || !(p.quantity > 0)) return
    took = Math.min(qty, p.quantity)
    // Its time is what tells one loan from another, so no two on a part share it.
    const at = Math.max(Date.now(), ...(p.borrowed ?? []).map((b) => b.at + 1))
    await db.parts.update(partId, { quantity: tidyNum(p.quantity - took), borrowed: [...(p.borrowed ?? []), { who: name, qty: took, at }], updatedAt: Date.now() })
  }))
  if (!took) return 0
  localStorage.setItem(NAMES, JSON.stringify([name, ...recentNames().filter((n) => n.toLowerCase() !== name.toLowerCase())].slice(0, 12)))
  return took
}

/** Settled: `back` puts the quantity back on the shelf; otherwise it was used and stays off. The loan is named by when
 *  it was made and who has it, so a second tap finds it gone rather than settling the next one. False: already settled. */
export async function settle(partId: string, loan: { who: string; at: number }, back: boolean): Promise<boolean> {
  return withReason(`${back ? 'Back from' : 'Used by'} ${loan.who}`, () => db.transaction('rw', db.parts, async () => {
    const p = await db.parts.get(partId)
    const i = p?.borrowed?.findIndex((b) => b.at === loan.at && b.who === loan.who) ?? -1
    if (!p || i < 0) return false
    const rest = p.borrowed!.filter((_, k) => k !== i)
    await db.parts.update(partId, { ...(back ? { quantity: tidyNum(p.quantity + p.borrowed![i].qty) } : {}), borrowed: rest.length ? rest : undefined, updatedAt: Date.now() })
    return true
  }))
}
