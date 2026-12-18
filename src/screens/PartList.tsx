import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { BulkEdit } from '../components/BulkEdit'
import { TabBar } from '../components/TabBar'
import { Icon, Thumb } from '../components/Thumb'
import { byLocation, CAGES, db, locKey, natural, NO_LOCATION, type Cage, type Part } from '../lib/db'
import { SwipeRow } from '../components/SwipeRow'
import { QuickCount } from '../components/QuickCount'
import { MoveSheet } from '../components/MoveSheet'
import { recentIds } from '../lib/recent'
import { enc, go } from '../lib/router'
import { searchParts, suggest } from '../lib/search'
import { markSeen, unseenNotes } from '../lib/whatsnew'
import { driveDot, hasLocalChanges, reconnect, useSync } from '../lib/sync'
import { SCAN_EVENT } from '../lib/scanner'
import { listenOnce, spokenQuery, voiceSupported } from '../lib/voice'
import { toast } from '../lib/toast'
import { cageName, updateSettings, useSettings, type Settings } from '../lib/settings'

const PAGE = 60
const DAY = 86_400_000

const SORTS: { key: Settings['listSort']; label: string }[] = [
  { key: 'pn', label: 'Part #' },
  { key: 'shelf', label: 'Shelf' },
  { key: 'qty', label: 'Lowest qty' },
  { key: 'recent', label: 'Recently changed' },
]

function sortParts(parts: Part[], sort: Settings['listSort']): Part[] {
  const a = [...parts]
  if (sort === 'shelf') return a.sort((x, y) => x.cage.localeCompare(y.cage) || byLocation(locKey(x), locKey(y)) || natural(x.partNumber, y.partNumber))
  if (sort === 'qty') return a.sort((x, y) => x.quantity - y.quantity || natural(x.partNumber, y.partNumber))
  if (sort === 'recent') return a.sort((x, y) => y.updatedAt - x.updatedAt)
  return a.sort((x, y) => natural(x.partNumber, y.partNumber))
}

export function PartList() {
  const settings = useSettings()
  const cage = settings.lastCage
  const [query, setQuery] = useState(() => sessionStorage.getItem('inv.q') ?? '')
  const [limit, setLimit] = useState(PAGE)
  const [selecting, setSelecting] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [bulk, setBulk] = useState(false)
  const toggleSel = (id: string) => setSel((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const endSelect = () => { setSelecting(false); setSel(new Set()) }
  const deferred = useDeferredValue(query)
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const searching = deferred.trim() !== ''
  const [showObsolete, setShowObsolete] = useState(false)
  const [catFilter, setCatFilterState] = useState(() => sessionStorage.getItem('inv.cat') ?? '')
  const setCatFilter = (c: string) => { setCatFilterState(c); sessionStorage.setItem('inv.cat', c); setLimit(PAGE) }
  const catCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of parts ?? []) if (!p.obsolete) { const c = p.category?.trim() || ''; m.set(c, (m.get(c) ?? 0) + 1) }
    return [...m.entries()].filter(([c]) => c).sort((a, b) => a[0].localeCompare(b[0])).concat(m.has('') && m.size > 1 ? [['', m.get('')!]] : [])
  }, [parts])
  const obsoleteCount = useMemo(() => parts?.filter((p) => p.obsolete).length ?? 0, [parts])

  const results = useMemo(() => {
    if (!parts) return []
    const inCage = (cage === 'all' ? parts : parts.filter((p) => p.cage === cage)).filter((p) => !catFilter || (catFilter === '-' ? !p.category?.trim() : p.category?.trim() === catFilter))
    // Obsolete parts: found by search, otherwise only with the Obsolete chip on.
    if (showObsolete) return sortParts(inCage.filter((p) => p.obsolete), settings.listSort)
    if (!searching) return sortParts(inCage.filter((p) => !p.obsolete), settings.listSort)
    // Parts you opened lately come first among the hits, after an exact Part # match.
    const hits = searchParts(inCage, deferred)
    const rank = new Map(recentIds().map((id, i) => [id, i]))
    const q = deferred.trim().toUpperCase()
    const exact = hits[0] && hits[0].partNumber.trim().toUpperCase() === q ? [hits[0]] : []
    const rest = hits.slice(exact.length)
    const seen = rest.filter((p) => rank.has(p.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
    return [...exact, ...seen, ...rest.filter((p) => !rank.has(p.id))]
  }, [parts, cage, deferred, searching, settings.listSort, showObsolete, catFilter])

  // Nothing found: say so, offer other cages, a corrected spelling and look-alike Part #s.
  const noHits = useMemo(() => {
    if (!parts || !searching || results.length || showObsolete) return undefined
    return { everywhere: searchParts(parts, deferred).length, ...suggest(parts, deferred) }
  }, [parts, searching, results.length, showObsolete, deferred])

  const pinned = useMemo(() => (parts && !searching ? sortParts(parts.filter((p) => p.pinned), 'pn') : []), [parts, searching])

  // What's new since this phone last opened the app (once per update).
  const [notes, setNotes] = useState<ReturnType<typeof unseenNotes>>()
  useEffect(() => {
    if (!parts || notes) return
    const n = unseenNotes(__APP_VERSION__, parts.length > 0)
    if (!n.length) markSeen(__APP_VERSION__)
    setNotes(n)
  }, [parts, notes])
  const closeNotes = () => { markSeen(__APP_VERSION__); setNotes([]) }

  const recent = useMemo(() => {
    if (!parts || searching) return []
    const byId = new Map(parts.map((p) => [p.id, p]))
    return recentIds().map((id) => byId.get(id)).filter((p): p is Part => !!p)
  }, [parts, searching])

  const [hearing, setHearing] = useState<string | null>(null)
  const stopVoice = useRef<() => void>(undefined)
  useEffect(() => () => stopVoice.current?.(), [])
  const voiceSearch = () => {
    if (hearing !== null) { stopVoice.current?.(); setHearing(null); return }
    setHearing('')
    stopVoice.current = listenOnce((alts, final) => {
      if (!final) { setHearing(alts[0] ?? ''); return }
      setHearing(null)
      if (!alts.length) return
      // Of the recognizer's guesses, take the one that finds the most parts.
      const qs = [...new Set(alts.map(spokenQuery).filter(Boolean))]
      const best = parts ? qs.map((q) => ({ q, n: searchParts(parts, q).length })).sort((a, b) => b.n - a.n)[0]?.q : qs[0]
      if (best) setQ(best)
    }, (st) => {
      if (st === 'denied') { setHearing(null); toast('Microphone blocked. Allow it for this app in Chrome site settings.') }
      else if (st === 'error') { setHearing(null); toast('Voice search needs a connection on some phones.') }
      else if (st === 'stopped') setHearing((h) => (h === '' ? null : h))
    })
  }

  const setQ = (q: string) => {
    setQuery(q)
    setLimit(PAGE)
    sessionStorage.setItem('inv.q', q)
  }
  // A barcode scanner burst (lib/scanner) searches here; one exact hit opens straight away.
  useEffect(() => {
    const onScan = (e: Event) => setQ((e as CustomEvent<string>).detail)
    window.addEventListener(SCAN_EVENT, onScan)
    return () => window.removeEventListener(SCAN_EVENT, onScan)
  }, [])
  useEffect(() => {
    if (!sessionStorage.getItem('inv.q.open') || !parts || deferred !== query) return
    sessionStorage.removeItem('inv.q.open')
    if (results.length === 1) go(`/part/${results[0].id}`)
  }, [parts, deferred, query, results])
  const openIfOne = () => {
    if (results.length === 1 && searching) go(`/part/${results[0].id}`)
  }

  const setCage = (c: Cage | 'all') => {
    updateSettings({ lastCage: c })
    setLimit(PAGE)
  }

  // Backup reminder until Drive sync takes over.
  const lastSafe = Math.max(settings.lastExportAt ?? 0, settings.lastBackupAt ?? 0)
  const days = lastSafe ? Math.floor((Date.now() - lastSafe) / DAY) : Infinity
  const nag = !!parts && parts.length >= 10 && days >= 7 && (settings.backupNagUntil ?? 0) < Date.now()

  // Drive sync: a one-tap reconnect when the hour-long sign-in ran out with something to sync, or conflicts to settle.
  const sync = useSync()
  const [reconnecting, setReconnecting] = useState(false)
  const driveNeedsTap = !!settings.driveOn && sync.status === 'signin' && (hasLocalChanges() || Date.now() - (settings.lastSyncAt ?? 0) > DAY)

  // The calmer list (0.31) groups by shelf: switch to it once; the Sort menu can change it back.
  useEffect(() => { if ((settings.listV ?? 0) < 2) updateSettings({ listSort: 'shelf', listV: 2 }) }, [settings.listV])
  const [filtering, setFiltering] = useState(false)
  const [counting, setCounting] = useState<Part>()
  const [moving, setMoving] = useState<Part>()
  const dot = driveDot(sync)
  const filterLabel = [cage !== 'all' && cageName(settings, cage), catFilter && (catFilter === '-' ? 'No category' : catFilter), showObsolete && 'Obsolete'].filter(Boolean).join(' · ') || 'All parts'
  const filtered = cage !== 'all' || !!catFilter || showObsolete || searching

  const grouped = !searching && settings.listSort === 'shelf'
  const shown = results.slice(0, limit)

  return (
    <div className="screen with-tabs">
      <header className="topbar">
        <h1>Parts</h1>
        {dot && <button className={`head-dot ${dot.tone}`} aria-label={dot.label} onClick={() => go('/data')}><i /></button>}
      </header>

      {driveNeedsTap && (
        <div className="banner drive-banner">
          <div>
            <strong>Drive sync paused</strong>
            <span>{hasLocalChanges() ? 'Changes waiting to go to Drive' : 'Google’s sign-in ran out'}</span>
          </div>
          <button className="btn small primary" disabled={reconnecting} onClick={async () => {
            setReconnecting(true)
            try { await reconnect() } catch (e) { toast((e as Error).message) } finally { setReconnecting(false) }
          }}>{reconnecting ? 'Connecting…' : 'Reconnect'}</button>
        </div>
      )}
      {settings.driveOn && sync.status === 'conflicts' && (
        <div className="banner drive-banner">
          <div>
            <strong>Drive sync needs you</strong>
            <span>{sync.conflicts?.length} part{sync.conflicts?.length === 1 ? '' : 's'} to check before syncing</span>
          </div>
          <button className="btn small primary" onClick={() => go('/sync')}>Review</button>
        </div>
      )}
      {nag && (
        <div className="banner">
          <div>
            <strong>{days === Infinity ? 'No backup yet' : `Last backup ${days} days ago`}</strong>
            <span>{parts!.length.toLocaleString()} parts only on this phone</span>
          </div>
          <button className="btn small primary" onClick={() => go('/data')}>Back up</button>
          <button className="icon-btn small" aria-label="Remind me tomorrow" onClick={() => updateSettings({ backupNagUntil: Date.now() + DAY })}><Icon name="x" size={18} /></button>
        </div>
      )}

      <div className="search">
        <Icon name="search" size={20} />
        <input
          type="search"
          inputMode="search"
          placeholder={hearing !== null ? 'Listening… say a part # or size' : 'Search parts'}
          value={hearing ? hearing : query}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); openIfOne() } }}
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {query && (
          <button className="clear" onClick={() => setQ('')} aria-label="Clear search">
            <Icon name="x" size={18} />
          </button>
        )}
        {voiceSupported() && (
          <button className={`scan-btn mic-btn ${hearing !== null ? 'on' : ''}`} onClick={voiceSearch} aria-label={hearing !== null ? 'Stop listening' : 'Search by voice'} aria-pressed={hearing !== null}>
            <Icon name="mic" size={22} />
          </button>
        )}
        <button className="scan-btn" onClick={() => go('/scan')} aria-label="Read part number with camera">
          <Icon name="scan" size={22} />
        </button>
      </div>


      {pinned.length > 0 && (
        <div className="recent">
          <span className="recent-label"><Icon name="pushpin" size={14} /></span>
          <div className="recent-strip">
            {pinned.map((p) => (
              <button key={p.id} className="recent-chip pin-chip" onClick={() => go(`/part/${p.id}`)}>{p.description || p.partNumber}</button>
            ))}
          </div>
        </div>
      )}

      {!!notes?.length && !searching && (
        <div className="card whats-new" role="note" aria-label="What's new">
          <div className="whats-new-head"><strong>Updated to {__APP_VERSION__}: what’s new</strong><button className="icon-btn small" aria-label="Close what's new" onClick={closeNotes}><Icon name="x" size={18} /></button></div>
          <ul>{notes.flatMap((n) => n.items).slice(0, 10).map((t) => <li key={t}>{t}</li>)}</ul>
          <button className="btn small" onClick={closeNotes}>Got it</button>
        </div>
      )}
      {recent.length > 0 && (
        <div className="recent">
          <span className="recent-label">Recent</span>
          <div className="recent-strip">
            {recent.map((p) => (
              <button key={p.id} className="recent-chip" onClick={() => go(`/part/${p.id}`)}>{p.description || p.partNumber}</button>
            ))}
          </div>
        </div>
      )}

      <div className="count-line calm-line">
        <button className={`filter-btn ${filterLabel !== 'All parts' ? 'on' : ''}`} onClick={() => setFiltering(true)} aria-haspopup="dialog">{filterLabel} <span aria-hidden="true">▾</span></button>
        <span className="count-actions-right">
          {parts === undefined ? 'Loading…' : filtered && <span className="part-count">{results.length.toLocaleString()} {results.length === 1 ? 'part' : 'parts'}</span>}
          {parts && parts.length > 0 && (
            <button className="link" onClick={() => (selecting ? endSelect() : setSelecting(true))}>{selecting ? 'Done' : 'Select'}</button>
          )}
        </span>
      </div>

      {filtering && (
        <div className="sheet-modal" role="dialog" aria-label="Show parts" onClick={(e) => e.target === e.currentTarget && setFiltering(false)}>
          <div className="sheet-card filter-sheet">
            <h2>Show</h2>
            <div className="filter-label">Cage</div>
            <div className="chips wrap" role="tablist">
              {(['all', ...CAGES] as const).map((c) => (
                <button key={c} role="tab" aria-selected={cage === c} className={cage === c ? 'chip on' : 'chip'} onClick={() => setCage(c)}>
                  {c === 'all' ? 'All cages' : cageName(settings, c)}
                </button>
              ))}
            </div>
            {catCounts.length > 0 && (
              <label className="filter-field"><span className="filter-label">Type</span>
                <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Category filter">
                  <option value="">All types</option>
                  {catCounts.map(([c, n]) => <option key={c || '-'} value={c || '-'}>{c || 'No category'} ({n})</option>)}
                </select>
              </label>
            )}
            <label className="filter-field"><span className="filter-label">Order</span>
              <select aria-label="Sort" value={settings.listSort} onChange={(e) => { updateSettings({ listSort: e.target.value as Settings['listSort'] }); setLimit(PAGE) }}>
                {SORTS.map((s) => <option key={s.key} value={s.key}>{s.key === 'shelf' ? 'By shelf (grouped)' : s.label}</option>)}
              </select>
            </label>
            {obsoleteCount > 0 && <button className={showObsolete ? 'chip on' : 'chip'} onClick={() => setShowObsolete(!showObsolete)}>Obsolete only ({obsoleteCount})</button>}
            <button className="btn primary wide" onClick={() => setFiltering(false)}>Show {results.length.toLocaleString()} part{results.length === 1 ? '' : 's'}</button>
            {filterLabel !== 'All parts' && <button className="btn ghost wide" onClick={() => { setCage('all'); setCatFilter(''); setShowObsolete(false) }}>Show all parts</button>}
          </div>
        </div>
      )}

      {parts && parts.length === 0 && (
        <div className="empty">
          <Icon name="box" size={44} />
          <p>No parts yet.</p>
          <p className="muted">Tap + to add your first part.</p>
        </div>
      )}

      {noHits && (
        <div className="empty no-hits">
          <p>No match for “{deferred.trim()}”{cage !== 'all' || catFilter ? ' here' : ''}.</p>
          {noHits.everywhere > 0 && (cage !== 'all' || catFilter) && (
            <button className="btn small" onClick={() => { setCage('all'); setCatFilter('') }}>Show {noHits.everywhere} in all cages</button>
          )}
          {noHits.query && <p className="did-you-mean">Did you mean <button className="link inline" onClick={() => setQ(noHits.query!)}>{noHits.query}</button>?</p>}
          {noHits.parts.length > 0 && (
            <div className="near-pns">
              <span className="muted small">Close Part #s:</span>
              {noHits.parts.map((p) => <button key={p.id} className="chip" onClick={() => go(`/part/${p.id}`)}>{p.partNumber || p.mfrPartNumber}</button>)}
            </div>
          )}
        </div>
      )}

      <ul className="list calm">
        {shown.map((p, i) => {
          const head = grouped && (i === 0 || shown[i - 1].cage !== p.cage || locKey(shown[i - 1]) !== locKey(p))
          // The grey line: Part #, then the cage only when the list spans cages, then the shelf unless a heading shows it.
          const sub = [p.description ? p.partNumber : p.manufacturer, cage === 'all' && !grouped && cageName(settings, p.cage), !grouped && p.location].filter(Boolean).join(' · ')
          const where = locKey(p)
          return (
            <Fragment key={p.id}>
              {head && (
                <li className="shelf-head calm-head">
                  {where === NO_LOCATION
                    ? <span>{cage === 'all' ? `${cageName(settings, p.cage)} · ` : ''}No shelf</span>
                    : <button className="link" onClick={() => go(`/shelf/${p.cage}/${enc(where)}`)}>{cage === 'all' ? `${cageName(settings, p.cage)} · ` : ''}{where}</button>}
                </li>
              )}
              <SwipeRow disabled={selecting} actions={[
                { label: 'Count', icon: <Icon name="check" size={20} />, run: () => setCounting(p) },
                { label: 'Move', icon: <Icon name="pin" size={20} />, run: () => setMoving(p) },
                { label: 'Label', icon: <Icon name="qr" size={20} />, run: () => go(`/labels?ids=${p.id}`) },
              ]}>
                <button className={`row ${selecting && sel.has(p.id) ? 'picked' : ''}`} onClick={() => (selecting ? toggleSel(p.id) : go(`/part/${p.id}`))}>
                  {selecting && <span className="checkbox">{sel.has(p.id) && <Icon name="check" size={18} />}</span>}
                  {p.hasPhoto && <Thumb partId={p.id} hasPhoto />}
                  <div className="row-main">
                    {/* Description on top (what you recognize on the shelf), Part # under it. */}
                    <div className="row-title row-desc">{p.description || p.partNumber || <span className="muted">No description</span>}{p.obsolete && <span className="obs-tag">Obsolete</span>}</div>
                    <div className="row-sub row-pn">{sub || (p.description ? <span className="muted">No part #</span> : '—')}</div>
                  </div>
                  <div className={`row-qty ${p.quantity === 0 ? 'out' : ''}`}>
                    <strong>{p.quantity}</strong>
                    <span>{p.quantity === 0 ? 'Out' : p.uom}</span>
                  </div>
                </button>
              </SwipeRow>
            </Fragment>
          )
        })}
      </ul>
      {counting && <QuickCount part={counting} onClose={() => setCounting(undefined)} />}
      {moving && <MoveSheet part={moving} onClose={() => setMoving(undefined)} />}
      {results.length > limit && (
        <button className="btn ghost wide" onClick={() => setLimit((l) => l + PAGE * 2)}>
          Show more ({(results.length - limit).toLocaleString()} left)
        </button>
      )}

      {!selecting && (
        <button className="fab" onClick={() => go(cage === 'all' ? '/new' : `/new?cage=${cage}`)} aria-label="Add part">
          <Icon name="plus" size={28} />
        </button>
      )}

      {selecting && (
        <div className="label-dock select-dock">
          <div className="select-bar tight">
            <strong>{sel.size.toLocaleString()} selected</strong>
            <button className="link" onClick={() => setSel(results.every((p) => sel.has(p.id)) ? new Set() : new Set(results.map((p) => p.id)))}>
              {results.length > 0 && results.every((p) => sel.has(p.id)) ? 'Select none' : `Select all ${results.length.toLocaleString()}`}
            </button>
          </div>
          <div className="row-btns">
            <button className="btn" disabled={!sel.size} onClick={() => go(`/labels?ids=${[...sel].join(',')}`)}><Icon name="qr" size={18} /> Labels</button>
            <button className="btn primary" disabled={!sel.size} onClick={() => setBulk(true)}><Icon name="edit" size={18} /> Edit</button>
          </div>
        </div>
      )}
      {bulk && <BulkEdit ids={[...sel]} onClose={(changed) => { setBulk(false); if (changed) endSelect() }} />}
      <TabBar active="parts" />
    </div>
  )
}
