import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useMemo, useState } from 'react'
import { Notices } from '../components/Notices'
import { PartRow } from '../components/PartRow'
import { TabBar } from '../components/TabBar'
import { Icon } from '../components/Thumb'
import { db, isActive, natural, type Part } from '../lib/db'
import { isDue, lastCountedMap } from '../lib/due'
import { planLine, planStatus } from '../lib/plan'
import { recentIds } from '../lib/recent'
import { go } from '../lib/router'
import { searchParts } from '../lib/search'
import { useSettings } from '../lib/settings'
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
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const searching = deferred.trim() !== ''

  const hits = useMemo(() => (parts && searching ? searchParts(parts, deferred) : []), [parts, searching, deferred])
  const recent = useMemo(() => {
    if (!parts) return []
    const byId = new Map(parts.map((p) => [p.id, p]))
    return recentIds().map((id) => byId.get(id)).filter((p): p is Part => !!p).slice(0, RECENT)
  }, [parts])
  const pinned = useMemo(() => (parts ?? []).filter((p) => p.pinned).sort((a, b) => natural(a.partNumber, b.partNumber)), [parts])
  const activeCount = useMemo(() => parts?.filter(isActive).length ?? 0, [parts])

  const needs = useLiveQuery(async () => {
    const [all, last, todos] = await Promise.all([db.parts.filter(isActive).toArray(), lastCountedMap(), db.todos.filter((t) => !t.done).count()])
    const now = Date.now()
    const critical = all.filter((p) => p.critical)
    const critDue = critical.filter((p) => isDue(p, last, settings.criticalDays, now)).length
    const plan = settings.countPlan ? planStatus(settings.countPlan, all, last, now) : undefined
    return { critical: critical.length, critDue, todos, plan }
  }, [settings.criticalDays, settings.countPlan])

  const seeAll = () => { sessionStorage.setItem('inv.q', query.trim()); go('/parts') }
  const onEnter = () => {
    if (hits.length === 1) go(`/part/${hits[0].id}`)
    else if (query.trim()) seeAll()
  }

  return (
    <div className="screen with-tabs home">
      <header className="topbar">
        <h1>Home</h1>
        {dot && <button className={`head-dot ${dot.tone}`} aria-label={dot.label} onClick={() => go('/data')}><i /></button>}
      </header>

      <Notices partCount={parts?.length} />

      <div className="search home-search">
        <Icon name="search" size={20} />
        <input type="search" inputMode="search" placeholder="Find a part" aria-label="Find a part" value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); onEnter() } }}
          enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} />
        {query && <button className="clear" onClick={() => setQuery('')} aria-label="Clear search"><Icon name="x" size={18} /></button>}
        <button className="scan-btn" onClick={() => go('/scan')} aria-label="Read part number with camera"><Icon name="scan" size={22} /></button>
      </div>

      {searching ? (
        <>
          <ul className="list calm home-hits">
            {hits.slice(0, HITS).map((p) => <PartRow key={p.id} part={p} sub={[p.description ? p.partNumber : p.manufacturer, p.location].filter(Boolean).join(' · ')} />)}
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
                {needs && needs.critical > 0 && (
                  <li><button className="row" onClick={() => go(`/due?crit=1&days=${settings.criticalDays}`)}>
                    <div className="row-main"><div className="row-title">Critical parts due for count</div></div>
                    <strong className={`need-num ${needs.critDue ? 'bad' : 'ok'}`}>{needs.critDue || 'None'}</strong>
                  </button></li>
                )}
                {needs?.plan && !needs.plan.finished && (
                  <li><button className="row" onClick={() => go('/plan')}>
                    <div className="row-main"><div className="row-title">Count plan</div><div className="row-sub">{planLine(needs.plan)}</div></div>
                    <Icon name="chevron" />
                  </button></li>
                )}
                <li><button className="row" onClick={() => go('/todo')}>
                  <div className="row-main"><div className="row-title">Open to-dos</div></div>
                  <strong className="need-num">{needs?.todos ?? '…'}</strong>
                </button></li>
                {settings.driveOn && dot && (
                  <li><button className="row" onClick={() => go(sync.status === 'conflicts' ? '/sync' : '/data')}>
                    <div className="row-main"><div className="row-title">Drive sync</div></div>
                    <strong className={`need-num ${dot.tone}`}>{dot.label.replace(/^Drive( sync)?: /, '')}</strong>
                  </button></li>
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
