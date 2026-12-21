import { useDesc } from '../lib/caseText'
import { ping } from '../lib/feedback'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { byLocation, CAGES, db, locKey, natural, recordCount, restoreSnapshot, snapshot, startRun, tidyNum, undoCount, withReason, type Cage, type Part, isActive } from '../lib/db'
import { agoText, DAY, isDue, lastCountedMap } from '../lib/due'
import { lastMoved } from '../lib/stale'
import { walkOrder, walkSort } from '../lib/walkorder'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'
import { useWakeLock } from '../lib/useWakeLock'

const SPANS = [30, 60, 90, 180]
const PAGE = 150

/** Parts not counted lately (or ever). Count them right here; each count joins the cage's open count. */
export function Due({ days: initialDays, crit: initialCrit, ghost: initialGhost }: { days?: number; crit?: boolean; ghost?: boolean }) {
  useWakeLock()
  const settings = useSettings()
  const [crit, setCrit] = useState(!!initialCrit)
  // Ghost parts: no count and no quantity change in a year (edits don't count: a sync or import touches every part). Are they really there? A walk through them, shelf by shelf.
  const [ghost, setGhost] = useState(!!initialGhost)
  const [days, setDays] = useState<number>(initialDays ?? (initialCrit ? settings.criticalDays : 90))
  const [cage, setCage] = useState<Cage | 'all'>('all')
  const [limit, setLimit] = useState(PAGE)

  const data = useLiveQuery(async () => {
    const [parts, last, moved, walk] = await Promise.all([db.parts.filter(isActive).toArray(), lastCountedMap(), ghost ? lastMoved() : undefined, walkOrder()])
    const now = Date.now()
    const byWalk = walkSort(walk, byLocation)
    const due = parts
      .filter((p) => (cage === 'all' || p.cage === cage) && (!crit || p.critical))
      .filter((p) => (ghost ? isDue(p, last, 365, now) && now - (moved!.get(p.id) ?? 0) >= 365 * DAY : days === 0 ? !last.has(p.id) : isDue(p, last, days, now)))
      .sort((a, b) => a.cage.localeCompare(b.cage) || byWalk(a.cage, locKey(a), locKey(b)) || natural(a.partNumber, b.partNumber))
    // Said only when a cage in this list has a learned order.
    const learned = new Set([...walk.keys()].map((k) => k.split('|')[0]))
    return { walked: due.some((p) => learned.has(p.cage)), due, last, shelves: new Set(due.map((p) => `${p.cage}|${locKey(p)}`)).size }
  }, [days, crit, cage, ghost])

  const shown = data?.due.slice(0, limit) ?? []
  const spans = [...new Set([...SPANS, settings.criticalDays, ...(initialDays ? [initialDays] : [])])].sort((a, b) => a - b)

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/count')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1>{ghost ? 'Ghost parts walk' : 'Due for count'}</h1>
          <span>{data ? `${data.due.length.toLocaleString()} part${data.due.length === 1 ? '' : 's'}${ghost ? ` · ${data.shelves.toLocaleString()} shel${data.shelves === 1 ? 'f' : 'ves'}` : ''}` : '…'}</span>
        </div>
      </header>

      <div className="chips" role="group" aria-label="Not counted in">
        {spans.map((d) => (
          <button key={d} className={`chip ${!ghost && days === d ? 'on' : ''}`} onClick={() => { setGhost(false); setDays(d); setLimit(PAGE) }}>{d}+ days</button>
        ))}
        <button className={`chip ${!ghost && days === 0 ? 'on' : ''}`} onClick={() => { setGhost(false); setDays(0); setLimit(PAGE) }}>Never</button>
        <button className={`chip ${ghost ? 'on' : ''}`} aria-pressed={ghost} onClick={() => { setGhost(!ghost); setLimit(PAGE) }}>Ghosts: untouched 1 year</button>
      </div>
      <div className="chips">
        <button className={`chip ${cage === 'all' ? 'on' : ''}`} onClick={() => setCage('all')}>All cages</button>
        {CAGES.map((c) => <button key={c} className={`chip ${cage === c ? 'on' : ''}`} onClick={() => setCage(c)}>{cageName(settings, c)}</button>)}
        <button className={`chip crit ${crit ? 'on' : ''}`} onClick={() => setCrit(!crit)} aria-pressed={crit}>Critical only</button>
      </div>

      {data?.walked && !!data.due.length && <p className="muted small due-note walk-note">Shelves in the order you usually walk them (learned from your counts).</p>}
      {ghost && <p className="small due-note">No count and no quantity change in a year: are they still there? Walk the shelves in this order. Count what you find; a part that’s gone can be counted as 0, then retired.</p>}
      <p className="muted small due-note">Counts here go into the cage's open count (started for you if needed) and update the quantity.</p>

      {data && data.due.length === 0 && (
        <div className="empty"><Icon name="check" size={40} /><p>{ghost ? 'No ghosts: every part was counted or its quantity changed in the last year.' : <>Nothing due. Everything here was counted in the last {days || '—'} days.</>}</p></div>
      )}

      <ul className="list calm due-list">
        {shown.map((p, i) => {
          const prev = shown[i - 1]
          const head = !prev || prev.cage !== p.cage || locKey(prev) !== locKey(p)
          return (
            <DueGroupRow key={p.id} ghost={ghost} part={p} head={head ? `${cageName(settings, p.cage)} · ${locKey(p)}` : undefined} last={data!.last.get(p.id)} />
          )
        })}
      </ul>
      {data && data.due.length > limit && (
        <button className="btn ghost wide" onClick={() => setLimit(limit + PAGE)}>Show more ({(data.due.length - limit).toLocaleString()} left)</button>
      )}
    </div>
  )
}

function DueGroupRow({ part, head, last, ghost }: { part: Part; head?: string; last?: number; ghost?: boolean }) {
  const [value, setValue] = useState('')
  const desc = useDesc()
  const [busy, setBusy] = useState(false)

  const commit = async () => {
    const v = value.trim() === '' ? part.quantity : Number(value)
    if (!Number.isFinite(v) || v < 0 || busy) return
    setBusy(true)
    const run = await startRun(part.cage)
    await recordCount(run.id, part, v)
    ping(v === part.quantity ? 'ok' : 'warn')
    const diff = tidyNum(v - part.quantity)
    toast(`${part.partNumber || 'Part'}: ${v} ${part.uom}${diff ? ` (${diff > 0 ? '+' : ''}${diff})` : ' ✓'}`, { label: 'Undo', run: () => undoCount(run.id, part.id) }, 6000)
  }
  // Ghost walk: not on the shelf at all. Counted as 0 and marked obsolete in one tap (Undo puts both back).
  const gone = async () => {
    if (busy) return
    setBusy(true)
    const run = await startRun(part.cage)
    const before = await snapshot([part.id])
    await recordCount(run.id, part, 0)
    await withReason('Gone (ghost walk)', () => db.parts.update(part.id, { obsolete: true, updatedAt: Date.now() }))
    ping('warn')
    toast(`${part.partNumber || 'Part'}: gone, counted 0 and marked obsolete`, { label: 'Undo', run: async () => { await undoCount(run.id, part.id); await restoreSnapshot(before) } }, 8000)
  }

  return (
    <>
      {head && <li className="shelf-head">{head}</li>}
      <li className="count-row">
        <button className="count-info" onClick={() => go(`/part/${part.id}`)}>
          <Thumb partId={part.id} hasPhoto={part.hasPhoto} />
          <div className="row-main">
            <div className="row-title">{part.partNumber || <span className="muted">No part #</span>}{part.critical && <span className="crit-dot" aria-label="Critical" />}</div>
            <div className="row-sub row-desc">{desc(part.description) || part.manufacturer || '—'}</div>
            <div className="row-meta"><span>Expected <strong className="exp">{part.quantity}</strong> {part.uom}</span></div>
            <div className={`due-ago ${last === undefined ? 'never' : ''}`}>{agoText(last)}</div>
          </div>
        </button>
        {ghost && <button className="btn small ghost-gone" disabled={busy} onClick={gone} aria-label={`Gone: ${part.partNumber || part.description} isn't on the shelf`}>Gone</button>}
        <form className="count-entry" onSubmit={(e) => { e.preventDefault(); commit() }}>
          <input type="number" inputMode="decimal" min={0} step="any" placeholder={String(part.quantity)} value={value}
            onChange={(e) => setValue(e.target.value)} aria-label={`Counted quantity for ${part.partNumber || part.description}`} enterKeyHint="done" />
          <button type="submit" className="confirm" disabled={busy} aria-label={`${value ? 'Save count' : `Confirm ${part.quantity}`} for ${part.partNumber || part.description}`}>
            <Icon name="check" size={26} />
          </button>
        </form>
      </li>
    </>
  )
}
