/** Count plan: count every shelf in the chosen cages by a date, a few shelves each working day. */
import { byLocation, locKey, natural, type Cage, type Part } from './db'

export interface CountPlan {
  /** Counts on or after this time belong to the plan. */
  startAt: number
  /** Finish date (local midnight of that day). */
  endDate: number
  cages: Cage[]
  /** Days of the week you count: 0 = Sunday … 6 = Saturday. */
  weekdays: number[]
}

export interface PlanShelf { cage: Cage; loc: string; parts: number; done: number; partIds: string[] }

export interface PlanStatus {
  shelves: PlanShelf[]
  totalParts: number
  doneParts: number
  doneToday: number
  /** Working days left, today included when it's a count day. */
  daysLeft: number
  /** Parts to count each working day from today to finish on time. */
  perDay: number
  /** Shelves for today: any started ones, then whole shelves until the day's target is met. */
  today: PlanShelf[]
  todayIsWorkday: boolean
  /** Parts that should have been counted before today to be on schedule, minus those that were (+ = behind). */
  behind: number
  finished: boolean
  overdue: boolean
}

export const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
const nextDay = (t: number) => { const d = new Date(t); d.setDate(d.getDate() + 1); return d.getTime() }

/** Count days from `from` to `to` (both local dates, inclusive). */
export function workdays(from: number, to: number, weekdays: number[]): number {
  let n = 0
  for (let t = dayStart(from); t <= dayStart(to); t = nextDay(t)) if (weekdays.includes(new Date(t).getDay())) n++
  return n
}

export function planStatus(plan: CountPlan, parts: Part[], lastCounted: Map<string, number>, now = Date.now()): PlanStatus {
  const today = dayStart(now)
  const order = (c: Cage) => plan.cages.indexOf(c)
  const map = new Map<string, PlanShelf>()
  let doneToday = 0
  for (const p of parts) {
    if (!plan.cages.includes(p.cage)) continue
    const k = `${p.cage}|${locKey(p)}`
    const sh = map.get(k) ?? { cage: p.cage, loc: locKey(p), parts: 0, done: 0, partIds: [] }
    sh.parts++
    sh.partIds.push(p.id)
    const t = lastCounted.get(p.id)
    if (t !== undefined && t >= plan.startAt) {
      sh.done++
      if (t >= today) doneToday++
    }
    map.set(k, sh)
  }
  const shelves = [...map.values()].sort((a, b) => order(a.cage) - order(b.cage) || byLocation(a.loc, b.loc) || natural(a.loc, b.loc))
  const totalParts = shelves.reduce((s, x) => s + x.parts, 0)
  const doneParts = shelves.reduce((s, x) => s + x.done, 0)
  const todayIsWorkday = plan.weekdays.includes(new Date(today).getDay())
  const overdue = today > dayStart(plan.endDate)
  const daysLeft = overdue ? (todayIsWorkday ? 1 : 0) : workdays(today, plan.endDate, plan.weekdays)
  const leftAtDayStart = totalParts - (doneParts - doneToday)
  const perDay = leftAtDayStart <= 0 ? 0 : Math.ceil(leftAtDayStart / Math.max(1, daysLeft))

  const open = shelves.filter((s) => s.done < s.parts)
  const started = open.filter((s) => s.done > 0)
  const list: PlanShelf[] = [...started]
  let planned = started.reduce((s, x) => s + (x.parts - x.done), 0)
  const want = Math.max(0, perDay - doneToday)
  for (const s of open) {
    if (planned >= want) break
    if (s.done > 0) continue
    list.push(s)
    planned += s.parts
  }
  const today0 = list.sort((a, b) => order(a.cage) - order(b.cage) || byLocation(a.loc, b.loc))

  const totalDays = workdays(plan.startAt, plan.endDate, plan.weekdays)
  const before = today > dayStart(plan.startAt) ? workdays(plan.startAt, today - 1, plan.weekdays) : 0
  const expected = totalDays ? Math.min(totalParts, Math.round((totalParts * before) / totalDays)) : 0
  return {
    shelves, totalParts, doneParts, doneToday, daysLeft, perDay, today: todayIsWorkday || overdue ? today0 : [], todayIsWorkday,
    behind: expected - (doneParts - doneToday), finished: totalParts > 0 && doneParts >= totalParts, overdue,
  }
}

/** One line for the Count screen. */
export function planLine(s: PlanStatus): string {
  if (s.finished) return 'Every shelf counted'
  if (!s.todayIsWorkday && !s.overdue) return `Not a count day · ${s.daysLeft} count day${s.daysLeft === 1 ? '' : 's'} left`
  const left = Math.max(0, s.perDay - s.doneToday)
  const pace = s.overdue ? 'past the finish date' : s.behind > 0 ? `${s.behind.toLocaleString()} part${s.behind === 1 ? '' : 's'} behind` : 'on track'
  return left ? `Today: ${s.today.length} ${s.today.length === 1 ? 'shelf' : 'shelves'}, ${left.toLocaleString()} part${left === 1 ? '' : 's'} · ${pace}` : `Today's target met · ${pace}`
}
