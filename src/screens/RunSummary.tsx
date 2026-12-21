import { useLiveQuery } from 'dexie-react-hooks'
import { Icon } from '../components/Thumb'
import { byLocation, db, finishRun, locKey, natural, isActive, tidyNum } from '../lib/db'
import { toCsv } from '../lib/csv'
import { shareOrDownload } from '../lib/files'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

export function RunSummary({ id }: { id: string }) {
  const settings = useSettings()
  const data = useLiveQuery(async () => {
    const run = await db.runs.get(id)
    if (!run) return { run: undefined }
    const [counts, parts] = await Promise.all([db.counts.where('runId').equals(id).toArray(), db.parts.where('cage').equals(run.cage).filter(isActive).toArray()])
    const partById = new Map(parts.map((p) => [p.id, p]))
    const countedIds = new Set(counts.map((c) => c.partId))
    const variances = counts
      .filter((c) => c.counted !== c.expected)
      .map((c) => ({ c, p: partById.get(c.partId) }))
      .sort((a, b) => natural(a.c.location, b.c.location))
    const uncounted = parts.filter((p) => !countedIds.has(p.id))
    const uncountedLocs = [...new Set(uncounted.map(locKey))].sort(byLocation)
    return { run, counted: counts.length, matched: counts.length - variances.length, variances, uncounted: uncounted.length, uncountedLocs }
  }, [id])

  if (!data) return <div className="screen" />
  if (!data.run) return <div className="screen"><div className="empty"><p>Count not found.</p></div></div>
  const { run, counted, matched, variances, uncounted, uncountedLocs } = data

  const exportChanges = async () => {
    const date = new Date(run.finishedAt ?? run.startedAt).toLocaleDateString()
    const rows: (string | number)[][] = [['Date', 'Cage', 'Location', 'Part Number', 'Description', 'Expected', 'Counted', 'Difference', 'Unit', 'ID']]
    for (const { c, p } of variances)
      rows.push([date, cageName(settings, run.cage), c.location, p?.partNumber ?? '', p?.description ?? '', c.expected, c.counted, tidyNum(c.counted - c.expected), p?.uom ?? '', c.partId])
    const day = new Date(run.finishedAt ?? run.startedAt).toISOString().slice(0, 10)
    await shareOrDownload(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }), `count-changes_${cageName(settings, run.cage).replace(/\W+/g, '-')}_${day}.csv`, 'Count changes')
  }

  const finish = async () => {
    await finishRun(run.id)
    go('/count', true)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/count')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1>{run.finishedAt ? 'Count results' : 'Review count'}</h1>
          <span>{cageName(settings, run.cage)} · {new Date(run.finishedAt ?? run.startedAt).toLocaleDateString()}</span>
        </div>
      </header>

      <div className="stats">
        <div className="stat"><strong>{counted}</strong><span>Counted</span></div>
        <div className="stat ok-bg"><strong>{matched}</strong><span>Matched</span></div>
        <div className="stat off-bg"><strong>{variances.length}</strong><span>Changed</span></div>
      </div>

      {!run.finishedAt && uncounted > 0 && (
        <div className="warn static">
          {uncounted} part{uncounted === 1 ? '' : 's'} not counted yet ({uncountedLocs.slice(0, 4).join(', ')}{uncountedLocs.length > 4 ? '…' : ''}). Their quantities stay as they are.
        </div>
      )}

      {variances.length > 0 && (
        <>
          <h2 className="section-title">Changed quantities</h2>
          <ul className="list">
            {variances.map(({ c, p }) => {
              const d = tidyNum(c.counted - c.expected)
              return (
                <li key={c.id}>
                  <button className="row simple" onClick={() => p && go(`/part/${p.id}`)}>
                    <div className="row-main">
                      <div className="row-title">{p?.partNumber || p?.description || 'Deleted part'}</div>
                      <div className="row-sub">{c.location || 'No location'}</div>
                    </div>
                    <div className="var">
                      <span className="muted">{c.expected} → {c.counted}</span>
                      <strong className={d > 0 ? 'plus' : 'minus'}>{d > 0 ? '+' : ''}{d}</strong>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {variances.length > 0 && (
        <button className="btn wide" onClick={exportChanges}><Icon name="upload" size={18} /> Export changes (CSV)</button>
      )}

      {!run.finishedAt && (
        <div className="sticky-foot">
          <button className="btn primary wide" onClick={finish}>Finish count</button>
        </div>
      )}
    </div>
  )
}
