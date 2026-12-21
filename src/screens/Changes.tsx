import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/Thumb'
import { canUndo, canUndoCount, undoChange, undoCountEntry, WEEK, type UndoState } from '../lib/changes'
import { db, tidyNum, type CountEntry, type HistoryEntry, type Part } from '../lib/db'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'

type Row = { key: string; at: number; part?: Part; partId: string; title: string; lines: React.ReactNode[]; state: UndoState; undo: () => Promise<boolean | void> }

const dayName = (at: number) => {
  const d = new Date(at), today = new Date()
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000)
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
}
const time = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

/** Every change to any part in the last 7 days, newest first, each with its own Undo. */
export function Changes() {
  const settings = useSettings()
  const [busy, setBusy] = useState<string>()
  // A CSV import can log thousands of changes: show them a few hundred at a time.
  const [limit, setLimit] = useState(200)
  const rows = useLiveQuery(async () => {
    const since = Date.now() - WEEK
    const [hist, counts] = await Promise.all([
      db.history.where('at').aboveOrEqual(since).toArray(),
      db.counts.where('at').aboveOrEqual(since).toArray(),
    ])
    const ids = [...new Set([...hist.map((h) => h.partId), ...counts.map((c) => c.partId)])]
    const parts = new Map((await db.parts.bulkGet(ids)).filter((p): p is Part => !!p).map((p) => [p.id, p]))
    // The newest change of each kind per part decides whether an older one can still be undone.
    const latestCount = new Map<string, number>()
    for (const c of counts) latestCount.set(c.partId, Math.max(latestCount.get(c.partId) ?? 0, c.at))
    const out: Row[] = []
    for (const c of counts) out.push(countRow(c, parts.get(c.partId), latestCount.get(c.partId) ?? 0))
    for (const h of hist) out.push(histRow(h, parts.get(h.partId), settings))
    return out.sort((a, b) => b.at - a.at)
  }, [settings])

  const run = async (r: Row) => {
    setBusy(r.key)
    const ok = await r.undo()
    setBusy(undefined)
    toast(ok === false ? 'Changed again since: not undone' : `Undone: ${r.part?.partNumber || r.part?.description || 'part'}`)
  }

  const days: [string, Row[]][] = []
  for (const r of (rows ?? []).slice(0, limit)) {
    const d = dayName(r.at)
    if (days.at(-1)?.[0] === d) days.at(-1)![1].push(r)
    else days.push([d, [r]])
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>This week’s changes</h1>
      </header>
      <p className="muted small pad">Counts, edits, moves and imports from the last 7 days, on this phone. Undo puts one change back, as long as nothing has changed that field since.</p>
      {rows && !rows.length && <div className="empty"><p>No changes in the last 7 days.</p></div>}
      {days.map(([d, list]) => (
        <section key={d}>
          <h2 className="section-title">{d} <span className="muted small">· {list.length}</span></h2>
          <ol className="card history changes">
            {list.map((r) => (
              <li key={r.key}>
                <div className="hist-head">
                  {r.part
                    ? <button className="link change-part" onClick={() => go(`/part/${encodeURIComponent(r.partId)}`)}>{r.part.partNumber || r.part.description || '(no part #)'}</button>
                    : <span className="muted">Deleted part</span>}
                  <span className="muted small">{time(r.at)}</span>
                </div>
                <div className="hist-line"><strong>{r.title}</strong></div>
                {r.lines.map((l, i) => <div key={i} className="hist-line">{l}</div>)}
                {r.state.kind === 'ok' && <button className="btn small change-undo" disabled={busy === r.key} onClick={() => run(r)} aria-label={`Undo ${r.title.toLowerCase()} of ${r.part?.partNumber || 'part'} at ${time(r.at)}`}><Icon name="undo" size={16} /> Undo{r.state.skipped.length ? ` (not ${r.state.skipped.join(', ').toLowerCase()})` : ''}</button>}
                {r.state.kind === 'changed' && <div className="muted small">{r.state.field} changed again since</div>}
              </li>
            ))}
          </ol>
        </section>
      ))}
      {rows && rows.length > limit && <button className="btn wide" onClick={() => setLimit(limit + 200)}>Show more ({(rows.length - limit).toLocaleString()} left)</button>}
    </div>
  )
}

function countRow(c: CountEntry, part: Part | undefined, latest: number): Row {
  const d = tidyNum(c.counted - c.expected)
  return {
    key: 'c' + c.id, at: c.at, part, partId: c.partId, title: 'Counted',
    lines: [d === 0 ? <span className="ok">✓ {c.counted} matched</span> : <span>{c.expected} → <strong>{c.counted}</strong> <span className={d > 0 ? 'plus' : 'minus'}>({d > 0 ? '+' : ''}{d})</span></span>],
    state: canUndoCount(c, part, latest), undo: () => undoCountEntry(c),
  }
}

function histRow(h: HistoryEntry, part: Part | undefined, settings: ReturnType<typeof useSettings>): Row {
  return {
    key: 'h' + h.id, at: h.at, part, partId: h.partId, title: h.changes.length ? h.reason : h.reason === 'Edited' ? 'Added' : h.reason,
    lines: h.changes.map((c) => {
      const v = (x: string) => (c.field === 'Cage' ? cageName(settings, x as Part['cage']) : x) || '—'
      if (c.field === 'Notes') return <span>Notes changed</span>
      if (c.field === 'Quantity') {
        const d = tidyNum(Number(c.to) - Number(c.from))
        return <span>Qty {c.from} → <strong>{c.to}</strong> <span className={d > 0 ? 'plus' : 'minus'}>({d > 0 ? '+' : ''}{d})</span></span>
      }
      return <span><span className="muted">{c.field}:</span> {v(c.from)} → <strong>{v(c.to)}</strong></span>
    }),
    state: canUndo(h, part), undo: () => undoChange(h),
  }
}
