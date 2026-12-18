import { useLiveQuery } from 'dexie-react-hooks'
import { Icon } from '../components/Thumb'
import { TabBar } from '../components/TabBar'
import { CAGES, db, startRun, type Cage } from '../lib/db'
import { go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export function Count() {
  const settings = useSettings()
  const data = useLiveQuery(async () => {
    const [parts, runs] = await Promise.all([db.parts.toArray(), db.runs.orderBy('startedAt').reverse().toArray()])
    const perCage = Object.fromEntries(CAGES.map((c) => [c, parts.filter((p) => p.cage === c).length])) as Record<Cage, number>
    const open = runs.filter((r) => !r.finishedAt)
    const openProgress: Record<string, number> = {}
    for (const r of open) openProgress[r.id] = await db.counts.where('runId').equals(r.id).count()
    const finished = runs.filter((r) => r.finishedAt).slice(0, 15)
    const finishedCounts: Record<string, number> = {}
    for (const r of finished) finishedCounts[r.id] = await db.counts.where('runId').equals(r.id).count()
    return { perCage, open, openProgress, finished, finishedCounts }
  }, [])

  const begin = async (c: Cage) => {
    const run = await startRun(c)
    go(`/count/${run.id}`)
  }

  return (
    <div className="screen with-tabs">
      <header className="topbar">
        <h1>Cycle count</h1>
      </header>

      {data && CAGES.map((c) => {
        const run = data.open.find((r) => r.cage === c)
        const total = data.perCage[c]
        const done = run ? data.openProgress[run.id] : 0
        const pct = total ? Math.round((done / total) * 100) : 0
        return (
          <section key={c} className="card cage-card">
            <div className="cage-head">
              <div>
                <div className="cage-title">{cageName(settings, c)}</div>
                <div className="muted small">{total.toLocaleString()} parts</div>
              </div>
              {run ? (
                <button className="btn primary" onClick={() => go(`/count/${run.id}`)}>Continue</button>
              ) : (
                <button className="btn" onClick={() => begin(c)} disabled={total === 0}>Start count</button>
              )}
            </div>
            {run && (
              <>
                <div className="progress"><div style={{ width: `${pct}%` }} /></div>
                <div className="muted small">{done.toLocaleString()} of {total.toLocaleString()} counted · started {fmtDate(run.startedAt)}</div>
              </>
            )}
          </section>
        )
      })}

      {data && data.finished.length > 0 && (
        <>
          <h2 className="section-title">Finished counts</h2>
          <ul className="list">
            {data.finished.map((r) => (
              <li key={r.id}>
                <button className="row simple" onClick={() => go(`/count/${r.id}/done`)}>
                  <Icon name="history" />
                  <div className="row-main">
                    <div className="row-title">{cageName(settings, r.cage)}</div>
                    <div className="row-sub">{fmtDate(r.finishedAt!)} · {data.finishedCounts[r.id].toLocaleString()} counted</div>
                  </div>
                  <Icon name="chevron" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <TabBar active="count" />
    </div>
  )
}
