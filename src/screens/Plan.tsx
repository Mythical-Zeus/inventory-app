import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/Thumb'
import { CAGES, db, isActive, NO_LOCATION, startRun, type Cage } from '../lib/db'
import { lastCountedMap } from '../lib/due'
import { dayStart, planLine, planStatus, workdays, type CountPlan, type PlanShelf } from '../lib/plan'
import { back, enc, go } from '../lib/router'
import { cageName, updateSettings, useSettings } from '../lib/settings'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const iso = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime() }
const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

/** Count every shelf by a date: the plan, today's shelves, and progress. */
export function Plan() {
  const settings = useSettings()
  const plan = settings.countPlan
  const [editing, setEditing] = useState(!plan)
  const data = useLiveQuery(async () => {
    if (!plan) return undefined
    const [parts, last] = await Promise.all([db.parts.filter(isActive).toArray(), lastCountedMap()])
    return planStatus(plan, parts, last)
  }, [plan])

  const open = async (s: PlanShelf) => {
    const run = await startRun(s.cage)
    go(`/count/${run.id}/loc/${enc(s.loc)}`)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/count')} aria-label="Back"><Icon name="back" /></button>
        <h1>Count plan</h1>
        {plan && !editing && <button className="icon-btn" onClick={() => setEditing(true)} aria-label="Change plan"><Icon name="edit" /></button>}
      </header>

      {editing ? <PlanForm plan={plan} onDone={() => setEditing(false)} /> : plan && data && (
        <>
          <section className="card plan-card">
            <div className="size-kind">{plan.cages.map((c) => cageName(settings, c)).join(' · ')} · by {fmt(plan.endDate)}</div>
            <div className="plan-big"><strong>{data.doneParts.toLocaleString()}</strong> of {data.totalParts.toLocaleString()} parts counted</div>
            <div className="progress"><div style={{ width: `${data.totalParts ? Math.round((data.doneParts / data.totalParts) * 100) : 0}%` }} /></div>
            <div className={`small ${data.behind > 0 || data.overdue ? 'off-text' : 'ok'}`}>{planLine(data)}</div>
            <div className="muted small">{data.shelves.filter((s) => s.done >= s.parts).length} of {data.shelves.length} shelves done · {data.daysLeft} count day{data.daysLeft === 1 ? '' : 's'} left · about {data.perDay.toLocaleString()} parts a day</div>
          </section>

          {data.finished ? (
            <div className="empty"><p>All shelves counted. 🎉</p><button className="btn primary" onClick={() => setEditing(true)}>Plan the next round</button></div>
          ) : (
            <>
              <h2 className="section-title">{data.todayIsWorkday || data.overdue ? `Today (${data.today.length})` : 'Not a count day'}</h2>
              {data.today.length === 0 && (data.todayIsWorkday || data.overdue) && <p className="muted small pad">Today's target is met. Keep going with the next shelves below if you have time.</p>}
              <ShelfList shelves={data.today} open={open} settings={settings} />
              <h2 className="section-title">Still to count ({data.shelves.filter((s) => s.done < s.parts && !data.today.includes(s)).length})</h2>
              <ShelfList shelves={data.shelves.filter((s) => s.done < s.parts && !data.today.includes(s)).slice(0, 40)} open={open} settings={settings} />
            </>
          )}
          <p className="muted small pad">A shelf is done when every part on it has been counted since {fmt(plan.startAt)}, in any count. Parts counted from Due for count or Parts also count.</p>
        </>
      )}
    </div>
  )
}

function ShelfList({ shelves, open, settings }: { shelves: PlanShelf[]; open: (s: PlanShelf) => void; settings: ReturnType<typeof useSettings> }) {
  return (
    <ul className="list">
      {shelves.map((s) => (
        <li key={s.cage + s.loc}>
          <button className="row simple" onClick={() => open(s)}>
            <Icon name="pin" />
            <div className="row-main">
              <div className="row-title">{s.loc === NO_LOCATION ? 'No location' : s.loc}</div>
              <div className="row-sub">{cageName(settings, s.cage)} · {s.done ? `${s.done} of ${s.parts} counted` : `${s.parts} part${s.parts === 1 ? '' : 's'}`}</div>
            </div>
            <Icon name="chevron" />
          </button>
        </li>
      ))}
    </ul>
  )
}

function PlanForm({ plan, onDone }: { plan?: CountPlan; onDone: () => void }) {
  const settings = useSettings()
  const [end, setEnd] = useState(iso(plan?.endDate ?? Date.now() + 90 * 86_400_000))
  const [cages, setCages] = useState<Cage[]>(plan?.cages ?? [...CAGES])
  const [weekdays, setWeekdays] = useState<number[]>(plan?.weekdays ?? [1, 2, 3, 4, 5])
  const [fresh, setFresh] = useState(!plan)
  const counts = useLiveQuery(async () => (await db.parts.filter(isActive).toArray()).filter((p) => cages.includes(p.cage)).length, [cages.join()])
  const endT = fromIso(end)
  const days = endT >= dayStart(Date.now()) ? workdays(Date.now(), endT, weekdays) : 0
  const ok = cages.length > 0 && weekdays.length > 0 && days > 0
  const save = () => {
    if (!ok) return
    updateSettings({ countPlan: { startAt: fresh || !plan ? dayStart(Date.now()) : plan.startAt, endDate: endT, cages: CAGES.filter((c) => cages.includes(c)), weekdays: [...weekdays].sort() } })
    onDone()
  }
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  return (
    <div className="plan-form">
      <p className="muted small">Pick a finish date. Each count day the app lists the shelves to do so every part gets counted once by then.</p>
      <label className="field-label">Finish by<input type="date" value={end} min={iso(Date.now())} onChange={(e) => setEnd(e.target.value)} aria-label="Finish by" /></label>
      <div className="field-label">Cages</div>
      <div className="lookup-btns">{CAGES.map((c) => <button key={c} className={cages.includes(c) ? 'chip on' : 'chip'} onClick={() => setCages(toggle(cages, c))}>{cageName(settings, c)}</button>)}</div>
      <div className="field-label">Count days</div>
      <div className="lookup-btns">{DAYS.map((d, i) => <button key={d} className={weekdays.includes(i) ? 'chip on' : 'chip'} onClick={() => setWeekdays(toggle(weekdays, i))}>{d}</button>)}</div>
      {plan && (
        <label className="check-line"><input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} /> Start over from today (shelves counted before today count again)</label>
      )}
      <div className="card plan-preview">
        {ok ? <><strong>{days}</strong> count day{days === 1 ? '' : 's'} · {(counts ?? 0).toLocaleString()} parts · about <strong>{Math.ceil((counts ?? 0) / days).toLocaleString()}</strong> a day</> : <span className="muted">Pick a date in the future, at least one cage and one day.</span>}
      </div>
      <div className="row-btns">
        {plan && <button className="btn" onClick={() => { updateSettings({ countPlan: undefined }); go('/count', true) }}>End plan</button>}
        <button className="btn primary" disabled={!ok} onClick={save}>{plan ? 'Save' : 'Start plan'}</button>
      </div>
    </div>
  )
}
