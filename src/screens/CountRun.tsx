import { useLiveQuery } from 'dexie-react-hooks'
import { Icon } from '../components/Thumb'
import { byLocation, db, locKey, isActive } from '../lib/db'
import { back, enc, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { useWakeLock } from '../lib/useWakeLock'

export function CountRun({ id }: { id: string }) {
  useWakeLock()
  const settings = useSettings()
  const data = useLiveQuery(async () => {
    const run = await db.runs.get(id)
    if (!run) return { run: undefined }
    const [parts, counts] = await Promise.all([
      db.parts.where('cage').equals(run.cage).filter(isActive).toArray(),
      db.counts.where('runId').equals(id).toArray(),
    ])
    const counted = new Set(counts.map((c) => c.partId))
    const locs = new Map<string, { total: number; done: number }>()
    for (const p of parts) {
      const k = locKey(p)
      const l = locs.get(k) ?? { total: 0, done: 0 }
      l.total++
      if (counted.has(p.id)) l.done++
      locs.set(k, l)
    }
    const list = [...locs.entries()].sort(([a], [b]) => byLocation(a, b))
    return { run, list, total: parts.length, done: counted.size }
  }, [id])

  if (!data) return <div className="screen" />
  if (!data.run) return <div className="screen"><div className="empty"><p>Count not found.</p></div></div>

  const { run, list, total, done } = data
  const pct = total ? Math.round((done / total) * 100) : 0
  const next = list.find(([, l]) => l.done < l.total)

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/count')} aria-label="Back"><Icon name="back" /></button>
        <h1>{cageName(settings, run.cage)}</h1>
      </header>

      <section className="card">
        <div className="progress-head">
          <strong>{done.toLocaleString()} / {total.toLocaleString()}</strong>
          <span className="muted">{pct}%</span>
        </div>
        <div className="progress big"><div style={{ width: `${pct}%` }} /></div>
        {next ? (
          <button className="btn primary wide" onClick={() => go(`/count/${run.id}/loc/${enc(next[0])}`)}>
            {done === 0 ? 'Start at' : 'Continue at'} {next[0]}
          </button>
        ) : (
          <button className="btn primary wide" onClick={() => go(`/count/${run.id}/done`)}>All counted · Review & finish</button>
        )}
      </section>

      <h2 className="section-title">Locations</h2>
      <ul className="list">
        {list.map(([loc, l]) => {
          const complete = l.done === l.total
          return (
            <li key={loc}>
              <button className={`row simple ${complete ? 'complete' : ''}`} onClick={() => go(`/count/${run.id}/loc/${enc(loc)}`)}>
                <div className={`loc-badge ${complete ? 'done' : l.done ? 'part' : ''}`}>
                  {complete ? <Icon name="check" size={20} /> : <Icon name="pin" size={18} />}
                </div>
                <div className="row-main">
                  <div className="row-title">{loc}</div>
                  <div className="row-sub">{l.done} of {l.total} counted</div>
                </div>
                <Icon name="chevron" />
              </button>
            </li>
          )
        })}
      </ul>

      {!run.finishedAt && done > 0 && next && (
        <button className="btn ghost wide" onClick={() => go(`/count/${run.id}/done`)}>Review & finish early</button>
      )}
    </div>
  )
}
