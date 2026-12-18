import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useMemo, useState } from 'react'
import { TabBar } from '../components/TabBar'
import { Icon, Thumb } from '../components/Thumb'
import { CAGES, db, type Cage } from '../lib/db'
import { go } from '../lib/router'
import { searchParts } from '../lib/search'
import { cageName, updateSettings, useSettings } from '../lib/settings'

const PAGE = 60

export function PartList() {
  const settings = useSettings()
  const cage = settings.lastCage
  const [query, setQuery] = useState(() => sessionStorage.getItem('inv.q') ?? '')
  const [limit, setLimit] = useState(PAGE)
  const deferred = useDeferredValue(query)
  const parts = useLiveQuery(() => db.parts.toArray(), [])

  const results = useMemo(() => {
    if (!parts) return []
    const inCage = cage === 'all' ? parts : parts.filter((p) => p.cage === cage)
    return searchParts(inCage, deferred)
  }, [parts, cage, deferred])

  const setQ = (q: string) => {
    setQuery(q)
    setLimit(PAGE)
    sessionStorage.setItem('inv.q', q)
  }
  const setCage = (c: Cage | 'all') => {
    updateSettings({ lastCage: c })
    setLimit(PAGE)
  }

  return (
    <div className="screen with-tabs">
      <header className="topbar">
        <h1>Parts</h1>
        <button className="icon-btn" onClick={() => go('/settings')} aria-label="Settings">
          <Icon name="gear" />
        </button>
      </header>

      <div className="search">
        <Icon name="search" size={20} />
        <input
          type="search"
          inputMode="search"
          placeholder="Part #, description, manufacturer…"
          value={query}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {query && (
          <button className="clear" onClick={() => setQ('')} aria-label="Clear search">
            <Icon name="x" size={18} />
          </button>
        )}
      </div>

      <div className="chips" role="tablist">
        {(['all', ...CAGES] as const).map((c) => (
          <button key={c} role="tab" aria-selected={cage === c} className={cage === c ? 'chip on' : 'chip'} onClick={() => setCage(c)}>
            {c === 'all' ? 'All' : cageName(settings, c)}
          </button>
        ))}
      </div>

      <div className="count-line">
        {parts === undefined ? 'Loading…' : `${results.length.toLocaleString()} ${results.length === 1 ? 'part' : 'parts'}`}
      </div>

      {parts && parts.length === 0 && (
        <div className="empty">
          <Icon name="box" size={44} />
          <p>No parts yet.</p>
          <p className="muted">Tap + to add your first part.</p>
        </div>
      )}

      <ul className="list">
        {results.slice(0, limit).map((p) => (
          <li key={p.id}>
            <button className="row" onClick={() => go(`/part/${p.id}`)}>
              <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
              <div className="row-main">
                <div className="row-title">{p.partNumber || <span className="muted">No part #</span>}</div>
                <div className="row-sub">{p.description || p.manufacturer || '—'}</div>
                <div className="row-meta">
                  <span className="tag">{cageName(settings, p.cage)}</span>
                  {p.location && <span>{p.location}</span>}
                </div>
              </div>
              <div className="row-qty">
                <strong>{p.quantity}</strong>
                <span>{p.uom}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>
      {results.length > limit && (
        <button className="btn ghost wide" onClick={() => setLimit((l) => l + PAGE * 2)}>
          Show more ({(results.length - limit).toLocaleString()} left)
        </button>
      )}

      <button className="fab" onClick={() => go('/new')} aria-label="Add part">
        <Icon name="plus" size={28} />
      </button>
      <TabBar active="parts" />
    </div>
  )
}
