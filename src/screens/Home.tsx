import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useMemo, useState } from 'react'
import { Notices } from '../components/Notices'
import { PartRow } from '../components/PartRow'
import { RecentSearches, useNoteSearchOnLeave } from '../components/RecentSearches'
import { TabBar } from '../components/TabBar'
import { Icon } from '../components/Thumb'
import { db, isActive, natural, type Part } from '../lib/db'
import { isDue, lastCountedMap } from '../lib/due'
import { LONG_DAYS } from '../lib/borrow'
import { planLine, planStatus } from '../lib/plan'
import { noteSearch, recentIds } from '../lib/recent'
import { go } from '../lib/router'
import { withReplacements } from '../lib/replaced'
import { standsInFor, withStandIns } from '../lib/standins'
import { searchParts } from '../lib/search'
import { cageName, updateSettings, useSettings } from '../lib/settings'
import { useOnline } from '../lib/online'
import { driveDot, useSync } from '../lib/sync'

const HITS = 8
const RECENT = 5

const TILES = [
  { icon: 'scan', label: 'Scan a label', to: '/scan' },
  { icon: 'check', label: 'Count a shelf', to: '/count' },
  { icon: 'box', label: 'Put away', to: '/putaway' },
  { icon: 'qr', label: 'Print labels', to: '/labels' },
]

/** The screen the app opens on: search, the four everyday jobs, what needs you today and the parts you used last. */
export function Home() {
  const settings = useSettings()
  const sync = useSync()
  const dot = driveDot(sync)
  const online = useOnline()
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [query, setQuery] = useState('')
  // Recent searches open when you tap into an empty box, and close once you type or leave it.
  const [recentOpen, setRecentOpen] = useState(false)
  const deferred = useDeferredValue(query)
  const searching = deferred.trim() !== ''

  const hits = useMemo(() => (parts && searching ? withStandIns(withReplacements(searchParts(parts, deferred), parts), parts) : []), [parts, searching, deferred])
  const recent = useMemo(() => {
    if (!parts) return []
    const byId = new Map(parts.map((p) => [p.id, p]))
    return recentIds().map((id) => byId.get(id)).filter((p): p is Part => !!p).slice(0, RECENT)
  }, [parts])
  const pinned = useMemo(() => (parts ?? []).filter((p) => p.pinned).sort((a, b) => natural(a.partNumber, b.partNumber)), [parts])
  const activeCount = useMemo(() => parts?.filter(isActive).length ?? 0, [parts])

  const needs = useLiveQuery(async () => {
    const [all, last, todos, runs] = await Promise.all([db.parts.filter(isActive).toArray(), lastCountedMap(), db.todos.filter((t) => !t.done).count(), db.runs.filter((r) => !r.finishedAt).toArray()])
    const now = Date.now()
    const critical = all.filter((p) => p.critical)
    const critDue = critical.filter((p) => isDue(p, last, settings.criticalDays, now)).length
    const plan = settings.countPlan ? planStatus(settings.countPlan, all, last, now) : undefined
    // Open counts, newest first, with how far along each is.
    const open = await Promise.all(runs.sort((a, b) => b.startedAt - a.startedAt).map(async (r) => ({ run: r, done: await db.counts.where('runId').equals(r.id).count(), total: all.filter((p) => p.cage === r.cage).length })))
    const lentLong = all.filter((p) => p.borrowed?.some((b) => now - b.at >= LONG_DAYS * 86_400_000)).length
    return { critical: critical.length, critDue, todos, plan, open, lentLong }
  }, [settings.criticalDays, settings.countPlan])

  useNoteSearchOnLeave(query, hits.length > 0)
  const seeAll = () => { sessionStorage.setItem('inv.q', query.trim()); go('/parts') }
  const onEnter = () => {
    noteSearch(query)
    if (hits.length === 1) go(`/part/${hits[0].id}`)
    else if (query.trim()) seeAll()
  }

  return (
    <div className={`screen with-tabs home ${settings.searchBottom ? 'search-bottom' : ''}`}>
      <header className="topbar">
        <h1>Home</h1>
        {!online && <span className="offline-tag">Offline</span>}
        <button className={`icon-btn sun-btn ${settings.sun ? 'on' : ''}`} aria-label="Sunlight mode" aria-pressed={!!settings.sun} onClick={() => updateSettings({ sun: !settings.sun })}><Icon name="sun" size={22} /></button>
        {dot && <button className={`head-dot ${dot.tone}`} aria-label={dot.label} onClick={() => go('/data')}><i /></button>}
      </header>

      <Notices partCount={parts?.length} />

      <div className="home-search-wrap">
      <div className="search home-search">
        <Icon name="search" size={20} />
        <input type="search" inputMode="search" placeholder="Find a part" aria-label="Find a part" value={query}
          onChange={(e) => { setQuery(e.target.value); setRecentOpen(false) }}
          onFocus={() => setRecentOpen(!query)} onBlur={() => setRecentOpen(false)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); onEnter() } }}
          enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} />
        {query && <button className="clear" onClick={() => setQuery('')} aria-label="Clear search"><Icon name="x" size={18} /></button>}
        <button className="scan-btn" onClick={() => go('/scan')} aria-label="Read part number with camera"><Icon name="scan" size={22} /></button>
      </div>
      <RecentSearches show={recentOpen && !query} onPick={(q) => { setQuery(q); setRecentOpen(false) }} />
      </div>

      {searching ? (
        <>
          <ul className="list calm home-hits">
            {hits.slice(0, HITS).map((p, i) => <PartRow key={p.id} part={p} standIn={standsInFor(hits[i - 1], p)} sub={[p.description ? p.partNumber : p.manufacturer, p.location].filter(Boolean).join(' · ')} />)}
          </ul>
          {hits.length === 0 && parts && <div className="empty no-hits"><p>No match for “{deferred.trim()}”.</p><button className="btn small" onClick={seeAll}>Search in Parts</button></div>}
          {hits.length > 0 && <button className="link home-more" onClick={seeAll}>{hits.length > HITS ? `See all ${hits.length.toLocaleString()} in Parts ›` : 'Open in Parts ›'}</button>}
        </>
      ) : (
        <>
          <div className="home-tiles">
            {TILES.map((t) => (
              <button key={t.to} className="home-tile" onClick={() => go(t.to)}>
                <Icon name={t.icon} size={24} /><span>{t.label}</span>
              </button>
            ))}
          </div>

          {parts && parts.length === 0 ? (
            <div className="empty">
              <Icon name="box" size={44} />
              <p>No parts yet.</p>
              <div className="row-btns">
                <button className="btn primary" onClick={() => go('/new')}><Icon name="plus" size={18} /> Add a part</button>
                <button className="btn" onClick={() => go('/data')}>Import a file</button>
              </div>
            </div>
          ) : (
            <>
              <h2 className="home-label">Needs you</h2>
              <ul className="list calm home-needs">
                {needs?.open.map(({ run, done, total }) => (
                  <li key={run.id}><button className="row continue-row" onClick={() => go(`/count/${run.id}`)}>
                    <div className="row-main">
                      <div className="row-title">Continue count · {cageName(settings, run.cage)}</div>
                      <div className="progress"><div style={{ width: `${total ? Math.min(100, Math.round((done / total) * 100)) : 0}%` }} /></div>
                      <div className="row-sub">{done.toLocaleString()} of {total.toLocaleString()} counted</div>
                    </div>
                    <span className="btn small primary">Continue</span>
                  </button></li>
                ))}
                {!!needs?.critDue && (
                  <li><button className="row" onClick={() => go(`/due?crit=1&days=${settings.criticalDays}`)}>
                    <div className="row-main"><div className="row-title">Critical parts due for count</div></div>
                    <strong className="need-num crit">{needs.critDue}</strong>
                  </button></li>
                )}
                {needs?.plan && !needs.plan.finished && (
                  <li><button className="row" onClick={() => go('/plan')}>
                    <div className="row-main"><div className="row-title">Count plan</div><div className="row-sub">{planLine(needs.plan)}</div></div>
                    <Icon name="chevron" />
                  </button></li>
                )}
                {!!needs?.todos && (
                  <li><button className="row" onClick={() => go('/todo')}>
                    <div className="row-main"><div className="row-title">Open to-dos</div></div>
                    <strong className="need-num">{needs.todos}</strong>
                  </button></li>
                )}
                {!!needs?.lentLong && (
                  <li><button className="row" onClick={() => go('/lent')}>
                    <div className="row-main"><div className="row-title">Lent out over a week</div></div>
                    <strong className="need-num">{needs.lentLong}</strong>
                  </button></li>
                )}
                {settings.driveOn && dot && dot.tone !== 'ok' && (
                  <li><button className="row" onClick={() => go(sync.status === 'conflicts' ? '/sync' : '/data')}>
                    <div className="row-main"><div className="row-title">Drive sync</div></div>
                    <strong className={`need-num ${dot.tone}`}>{dot.label.replace(/^Drive( sync)?: /, '')}</strong>
                  </button></li>
                )}
                {needs && !needs.open.length && !needs.critDue && !(needs.plan && !needs.plan.finished) && !needs.todos && !needs.lentLong && !(settings.driveOn && dot && dot.tone !== 'ok') && (
                  <li className="caught-up"><Icon name="check" size={18} /> All caught up</li>
                )}
              </ul>

              {pinned.length > 0 && (
                <>
                  <h2 className="home-label">Pinned</h2>
                  <ul className="list calm home-pinned">{pinned.map((p) => <PartRow key={p.id} part={p} sub={[p.partNumber, p.location].filter(Boolean).join(' · ')} />)}</ul>
                </>
              )}

              {recent.length > 0 && (
                <>
                  <h2 className="home-label">Recent</h2>
                  <ul className="list calm home-recent">{recent.map((p) => <PartRow key={p.id} part={p} sub={[p.partNumber, p.location].filter(Boolean).join(' · ')} />)}</ul>
                </>
              )}
              {parts && <button className="link home-more" onClick={() => go('/parts')}>Browse all {activeCount.toLocaleString()} parts ›</button>}
            </>
          )}
        </>
      )}
      <TabBar active="home" />
    </div>
  )
}
