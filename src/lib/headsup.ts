import { db, tidyNum, type Part } from './db'
import { LONG_DAYS } from './borrow'

const DAY = 86_400_000

export interface HeadsUpFacts {
  todos: string[]
  /** Last count of this part (none: never counted). */
  last?: { at: number; expected: number; counted: number }
  /** When its quantity last moved (see lastMoved). */
  moved: number
}

export interface HeadsUpLine { text: string; tone: 'warn' | 'info'; to?: string }

/** The few things worth knowing before you trust this part's number. Pure, so it's unit tested. */
export function headsUpLines(p: Part, f: HeadsUpFacts, now = Date.now()): HeadsUpLine[] {
  const out: HeadsUpLine[] = []
  for (const t of f.todos.slice(0, 2)) out.push({ text: `To-do: ${t}`, tone: 'warn', to: `/todo?part=${p.id}` })
  if (f.todos.length > 2) out.push({ text: `${f.todos.length - 2} more to-dos`, tone: 'warn', to: `/todo?part=${p.id}` })
  const long = (p.borrowed ?? []).filter((b) => now - b.at >= LONG_DAYS * DAY)
  if (long.length) out.push({ text: `Lent over a week: ${long.map((b) => b.who).join(', ')}`, tone: 'warn' })
  if (f.last && f.last.counted !== f.last.expected) {
    const d = tidyNum(f.last.counted - f.last.expected)
    out.push({ text: `Last count was off by ${d > 0 ? '+' : ''}${d}`, tone: 'info' })
  }
  const idle = Math.floor((now - f.moved) / DAY)
  // (0: not known when it last moved, so nothing to say.)
  if (f.moved > 0 && idle >= 365 && p.quantity > 0) out.push({ text: `No movement in ${idle >= 730 ? `${Math.floor(idle / 365)} years` : 'over a year'} — still needed?`, tone: 'info' })
  return out
}

export async function headsUpFacts(p: Part): Promise<HeadsUpFacts> {
  const [todos, counts, hist] = await Promise.all([
    db.todos.filter((t) => !t.done && t.partId === p.id).toArray(),
    db.counts.where('partId').equals(p.id).toArray(),
    db.history.where('partId').equals(p.id).toArray(),
  ])
  const last = counts.sort((a, b) => b.at - a.at)[0]
  let moved = p.createdAt || 0
  for (const h of hist) if (h.at > moved && h.changes.some((c) => c.field === 'Quantity')) moved = h.at
  for (const c of counts) if (c.at > moved && c.counted !== c.expected) moved = c.at
  return { todos: todos.map((t) => t.text), last: last && { at: last.at, expected: last.expected, counted: last.counted }, moved }
}
