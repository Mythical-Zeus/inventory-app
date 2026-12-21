import { useLiveQuery } from 'dexie-react-hooks'
import { Icon } from '../components/Thumb'
import { TabBar } from '../components/TabBar'
import { CAGES, db, startRun, type Cage, isActive } from '../lib/db'
import { go } from '../lib/router'
import { isDue, lastCountedMap } from '../lib/due'
import { planLine, planStatus } from '../lib/plan'
import { cageName, useSettings } from '../lib/settings'
import { countSheetPdf } from '../lib/countSheet'
import { shareOrDownload, stamp } from '../lib/files'
import { toast } from '../lib/toast'
import { lazy, Suspense, useState } from 'react'

// Opened on demand: kept out of the first download.
const SheetRead = lazy(() => import('../components/SheetRead').then((m) => ({ default: m.SheetRead })))

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export function Count() {
  const settings = useSettings()
  const data = useLiveQuery(async () => {
    const [allParts, runs] = await Promise.all([db.parts.toArray(), db.runs.orderBy('startedAt').reverse().toArray()])
    const parts = allParts.filter(isActive)
    const perCage = Object.fromEntries(CAGES.map((c) => [c, parts.filter((p) => p.cage === c).length])) as Record<Cage, number>
    const open = runs.filter((r) => !r.finishedAt)
    const openProgress: Record<string, number> = {}
    for (const r of open) openProgress[r.id] = await db.counts.where('runId').equals(r.id).count()
    const finished = runs.filter((r) => r.finishedAt).slice(0, 15)
    const finishedCounts: Record<string, number> = {}
    for (const r of finished) finishedCounts[r.id] = await db.counts.where('runId').equals(r.id).count()
    const last = await lastCountedMap()
    const now = Date.now()
    const critical = parts.filter((p) => p.critical)
    const critDue = critical.filter((p) => isDue(p, last, settings.criticalDays, now)).length
    const stale = parts.filter((p) => isDue(p, last, 90, now)).length
    const plan = settings.countPlan ? planStatus(settings.countPlan, parts, last, now) : undefined
    return { perCage, open, openProgress, finished, finishedCounts, critical: critical.length, critDue, stale, plan }
  }, [settings.criticalDays, settings.countPlan])

  const [printing, setPrinting] = useState<Cage>()
  const [reading, setReading] = useState<Cage>()
  const printSheet = async (c: Cage) => {
    setPrinting(c)
    try {
      const r = await countSheetPdf(settings, c, !settings.blindCount)
      const res = await shareOrDownload(r.blob, `Count_sheet_${cageName(settings, c).replace(/[^\w-]+/g, '_')}_${stamp()}.pdf`, 'Count sheet')
      if (res === 'downloaded') toast('Count sheet saved to Downloads')
    } catch {
      toast("Couldn't make the count sheet")
    } finally {
      setPrinting(undefined)
    }
  }

  const begin = async (c: Cage) => {
    const run = await startRun(c)
    go(`/count/${run.id}`)
  }

  return (
    <div className="screen with-tabs">
      {reading && <Suspense fallback={null}><SheetRead cage={reading} name={cageName(settings, reading)} onClose={() => setReading(undefined)} /></Suspense>}
      <header className="topbar">
        <h1>Cycle count</h1>
      </header>

      {data && (
        <ul className="list calm count-top">
          <li><button className="row simple due-card plan-link" onClick={() => go('/plan')}>
            <Icon name="list" />
            <div className="row-main">
              <div className="row-title">{data.plan ? `Count plan · ${data.plan.doneParts.toLocaleString()} of ${data.plan.totalParts.toLocaleString()}` : 'Plan a full count'}</div>
              <div className="row-sub">{data.plan ? planLine(data.plan) : 'Pick a finish date; get a few shelves a day'}</div>
            </div>
            <Icon name="chevron" />
          </button></li>
          {data.critical > 0 && (
            <li><button className={`row simple due-card ${data.critDue ? 'crit' : 'ok'}`} onClick={() => go(`/due?crit=1&days=${settings.criticalDays}`)}>
              <div className="row-main">
                <div className="row-title">{data.critDue ? `Critical part${data.critDue === 1 ? '' : 's'} due` : 'Critical parts up to date'}</div>
                <div className="row-sub">{data.critical.toLocaleString()} critical · count every {settings.criticalDays} days</div>
              </div>
              <strong className={`need-num ${data.critDue ? 'crit' : 'ok'}`}>{data.critDue ? data.critDue.toLocaleString() : <Icon name="check" size={20} />}</strong>
            </button></li>
          )}
          <li><button className="row simple due-card" onClick={() => go('/due?days=90')}>
            <div className="row-main">
              <div className="row-title">Not counted in 90+ days</div>
              <div className="row-sub">Includes parts never counted</div>
            </div>
            <strong className="need-num">{data.stale.toLocaleString()}</strong>
          </button></li>
          <li><button className="row simple due-card" onClick={() => go('/due?ghost=1')}>
            <div className="row-main">
              <div className="row-title">Ghost parts walk</div>
              <div className="row-sub">Untouched for a year: are they still there?</div>
            </div>
            <Icon name="chevron" />
          </button></li>
        </ul>
      )}

      <h2 className="home-label">Cages</h2>
      <ul className="list calm cage-list">
      {data && CAGES.map((c) => {
        const run = data.open.find((r) => r.cage === c)
        const total = data.perCage[c]
        if (!total && !run) return null
        const done = run ? data.openProgress[run.id] : 0
        const pct = total ? Math.round((done / total) * 100) : 0
        return (
          <li key={c} className="cage-card">
            <div className="cage-head">
              <div>
                <div className="cage-title">{cageName(settings, c)}</div>
                <div className="muted small">{total.toLocaleString()} parts{total > 0 && <> · <button className="link inline count-sheet-link" onClick={() => printSheet(c)} disabled={!!printing} aria-label={`Paper count sheet for ${cageName(settings, c)}`}>{printing === c ? 'Making sheet…' : 'Paper count sheet'}</button> · <button className="link inline sheet-read-link" onClick={() => setReading(c)} aria-label={`Read a filled sheet for ${cageName(settings, c)}`}>Read a filled sheet</button></>}</div>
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
          </li>
        )
      })}
      </ul>

      {data && data.finished.length > 0 && (
        <>
          <h2 className="home-label">Finished counts</h2>
          <ul className="list calm">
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
      <CountPackRow />
      <TabBar active="count" />
    </div>
  )
}

/** Year-end count pack: pick a year, get a PDF with every difference by cage and lines to sign. */
function CountPackRow() {
  const settings = useSettings()
  const years = useLiveQuery(async () => {
    const { packYears } = await import('../lib/countPack')
    return packYears(await db.counts.toArray())
  }, [])
  const [year, setYear] = useState<number>()
  const [busy, setBusy] = useState(false)
  if (!years?.length) return null
  const y = year ?? years[0]
  const make = async () => {
    setBusy(true)
    try {
      const { countPackPdf } = await import('../lib/countPack')
      const r = await countPackPdf(y, settings)
      const res = await shareOrDownload(r.blob, `Count_pack_${y}.pdf`, `Count pack ${y}`)
      if (res === 'downloaded') toast(`Count pack ${y} saved to Downloads`)
    } catch {
      toast("Couldn't make the count pack")
    } finally { setBusy(false) }
  }
  return (
    <div className="count-pack">
      <h2 className="home-label">Year-end</h2>
      <div className="card count-pack-card">
        <div className="row-main">
          <div className="row-title">Count pack</div>
          <div className="muted small">Every difference by cage, with lines to sign</div>
        </div>
        {years.length > 1 && (
          <select className="input" value={y} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
            {years.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        )}
        <button className="btn" onClick={make} disabled={busy}>{busy ? 'Making…' : years.length > 1 ? 'PDF' : `${y} PDF`}</button>
      </div>
    </div>
  )
}
