import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { TabBar } from '../components/TabBar'
import { Icon, Thumb } from '../components/Thumb'
import { byLocation, CAGES, db, locKey, natural, NO_LOCATION, type Cage, type Part } from '../lib/db'
import { SwipeRow } from '../components/SwipeRow'
import { useOnline } from '../lib/online'
import { useDesc } from '../lib/caseText'
import { useHideOnScroll } from '../lib/useHideOnScroll'
import { QuickCount } from '../components/QuickCount'
import { MoveSheet } from '../components/MoveSheet'
import { recentIds } from '../lib/recent'
import { enc, go } from '../lib/router'
import { searchParts, suggest } from '../lib/search'
import { withReplacements } from '../lib/replaced'
import { standsInFor, withStandIns } from '../lib/standins'
import { lastMoved, STALE_CHOICES, staleBefore, staleText } from '../lib/stale'
import { noteSearch } from '../lib/recent'
import { RecentSearches, useNoteSearchOnLeave } from '../components/RecentSearches'
import { driveDot, useSync } from '../lib/sync'
import { Notices } from '../components/Notices'
import { SCAN_EVENT } from '../lib/scanner'
import { listenOnce, spokenQuery, voiceSupported } from '../lib/voice'
import { toast } from '../lib/toast'

// Opened on demand: kept out of the first download.
const BulkEdit = lazy(() => import('../components/BulkEdit').then((m) => ({ default: m.BulkEdit })))
import { cageName, updateSettings, useSettings, type Settings } from '../lib/settings'

const PAGE = 60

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
  // Not moved in N months (0 = off): parts whose quantity hasn't changed, oldest first.
  const [staleMonths, setStaleState] = useState(() => Number(sessionStorage.getItem('inv.stale')) || 0)
  const setStale = (m: number) => { setStaleState(m); sessionStorage.setItem('inv.stale', String(m)); setLimit(PAGE) }
  const moved = useLiveQuery(() => (staleMonths ? lastMoved() : undefined), [staleMonths, parts])
  const obsoleteCount = useMemo(() => parts?.filter((p) => p.obsolete).length ?? 0, [parts])

  const results = useMemo(() => {
    if (!parts) return []
    const inCage = (cage === 'all' ? parts : parts.filter((p) => p.cage === cage)).filter((p) => !catFilter || (catFilter === '-' ? !p.category?.trim() : p.category?.trim() === catFilter))
    // Obsolete parts: found by search, otherwise only with the Obsolete chip on.
    if (showObsolete) return sortParts(inCage.filter((p) => p.obsolete), settings.listSort)
    if (staleMonths) {
      if (!moved) return []
      const before = staleBefore(staleMonths)
      const old = inCage.filter((p) => !p.obsolete && (moved.get(p.id) ?? 0) < before)
      const hits = searching ? new Set(searchParts(old, deferred).map((p) => p.id)) : undefined
      return old.filter((p) => !hits || hits.has(p.id)).sort((a, b) => (moved.get(a.id) ?? 0) - (moved.get(b.id) ?? 0))
    }
    if (!searching) return sortParts(inCage.filter((p) => !p.obsolete), settings.listSort)
    // Parts you opened lately come first among the hits, after an exact Part # match.
    const hits = searchParts(inCage, deferred)
    const rank = new Map(recentIds().map((id, i) => [id, i]))
    const q = deferred.trim().toUpperCase()
    const exact = hits[0] && hits[0].partNumber.trim().toUpperCase() === q ? [hits[0]] : []
    const rest = hits.slice(exact.length)
    const seen = rest.filter((p) => rank.has(p.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
    // An old number leads to the part that replaced it, right under it.
    // …and a part with none left leads to the ones that can be used instead.
    return withStandIns(withReplacements([...exact, ...seen, ...rest.filter((p) => !rank.has(p.id))], parts), parts)
  }, [parts, cage, deferred, searching, settings.listSort, showObsolete, catFilter, staleMonths, moved])

  // Nothing found: say so, offer other cages, a corrected spelling and look-alike Part #s.
  const noHits = useMemo(() => {
    if (!parts || !searching || results.length || showObsolete || staleMonths) return undefined
    return { everywhere: searchParts(parts, deferred).length, ...suggest(parts, deferred) }
  }, [parts, searching, results.length, showObsolete, deferred, staleMonths])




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
  // Recent searches open when you tap into an empty box, and close once you type or leave it.
  const [recentOpen, setRecentOpen] = useState(false)
  useNoteSearchOnLeave(query, searching && results.length > 0)
  const openIfOne = () => {
    noteSearch(query)
    if (results.length === 1 && searching) go(`/part/${results[0].id}`)
  }

  const setCage = (c: Cage | 'all') => {
    updateSettings({ lastCage: c })
    setLimit(PAGE)
  }

  const sync = useSync()

  // The calmer list (0.31) groups by shelf: switch to it once; the Sort menu can change it back.
  useEffect(() => { if ((settings.listV ?? 0) < 2) updateSettings({ listSort: 'shelf', listV: 2 }) }, [settings.listV])
  const [filtering, setFiltering] = useState(false)
  const [counting, setCounting] = useState<Part>()
  const [moving, setMoving] = useState<Part>()
  const dot = driveDot(sync)
  const online = useOnline()
  const desc = useDesc()
  const filterLabel = [cage !== 'all' && cageName(settings, cage), catFilter && (catFilter === '-' ? 'No category' : catFilter), showObsolete && 'Obsolete', staleMonths && `Not moved ${STALE_CHOICES.find(([m]) => m === staleMonths)?.[1] ?? staleMonths + ' months'}`].filter(Boolean).join(' · ') || 'All parts'
  const filtered = cage !== 'all' || !!catFilter || showObsolete || !!staleMonths || searching

  const grouped = !searching && !staleMonths && settings.listSort === 'shelf'
  const shown = results.slice(0, limit)
  const fabHidden = useHideOnScroll()

  return (
    <div className="screen with-tabs">
      <header className="topbar">
        <h1>Parts</h1>
        {!online && <span className="offline-tag">Offline</span>}
        {dot && <button className={`head-dot ${dot.tone}`} aria-label={dot.label} onClick={() => go('/data')}><i /></button>}
      </header>

      <Notices partCount={parts?.length} whatsNew={false} />

      <div className="search">
        <Icon name="search" size={20} />
        <input
          type="search"
          inputMode="search"
          placeholder={hearing !== null ? 'Listening… say a part # or size' : 'Search parts'}
          value={hearing ? hearing : query}
          onChange={(e) => { setQ(e.target.value); setRecentOpen(false) }}
          onFocus={() => setRecentOpen(!query)}
          onBlur={() => setRecentOpen(false)}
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

      <RecentSearches show={recentOpen && !query && hearing === null} onPick={(q) => { setQ(q); setRecentOpen(false) }} />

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
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Show parts" onClick={(e) => e.target === e.currentTarget && setFiltering(false)}>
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
            <label className="filter-field"><span className="filter-label">Not moved</span>
              <select aria-label="Not moved in" value={staleMonths} onChange={(e) => { setStale(Number(e.target.value)); if (Number(e.target.value)) setShowObsolete(false) }}>
                <option value={0}>Any time</option>
                {STALE_CHOICES.map(([m, l]) => <option key={m} value={m}>No change in {l}</option>)}
              </select>
            </label>
            {obsoleteCount > 0 && <button className={showObsolete ? 'chip on' : 'chip'} onClick={() => { setShowObsolete(!showObsolete); setStale(0) }}>Obsolete only ({obsoleteCount})</button>}
            <button className="btn primary wide" onClick={() => setFiltering(false)}>Show {results.length.toLocaleString()} part{results.length === 1 ? '' : 's'}</button>
            {filterLabel !== 'All parts' && <button className="btn ghost wide" onClick={() => { setCage('all'); setCatFilter(''); setShowObsolete(false); setStale(0) }}>Show all parts</button>}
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

      {!!staleMonths && moved && results.length === 0 && (
        <div className="empty">
          <p>Every part has moved in the last {STALE_CHOICES.find(([m]) => m === staleMonths)?.[1]}.</p>
          <p className="muted small">This counts from when each part was added to the app, so it fills in over time.</p>
        </div>
      )}
      {!!staleMonths && results.length > 0 && <p className="muted small intro">Quantity unchanged and no count difference since then. Candidates to retire: tap Select, pick parts, then set Obsolete.</p>}
      {!settings.swipeHint && !selecting && shown.length > 0 && (
        <div className="swipe-hint" role="note">
          <span><Icon name="back" size={16} /> Swipe a part left: <strong>Count · Move · Label</strong></span>
          <button className="link" onClick={() => updateSettings({ swipeHint: true })}>Got it</button>
        </div>
      )}
      <ul className="list calm">
        {shown.map((p, i) => {
          const head = grouped && (i === 0 || shown[i - 1].cage !== p.cage || locKey(shown[i - 1]) !== locKey(p))
          // The grey line: Part #, then the cage only when the list spans cages, then the shelf unless a heading shows it.
          const sub = [p.description ? p.partNumber : p.manufacturer, cage === 'all' && !grouped && cageName(settings, p.cage), !grouped && p.location, staleMonths && moved?.has(p.id) && staleText(moved.get(p.id)!)].filter(Boolean).join(' · ')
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
              <SwipeRow disabled={selecting} onOpen={settings.swipeHint ? undefined : () => setTimeout(() => updateSettings({ swipeHint: true }), 600)} actions={[
                { label: 'Count', icon: <Icon name="check" size={20} />, run: () => setCounting(p) },
                { label: 'Move', icon: <Icon name="pin" size={20} />, run: () => setMoving(p) },
                { label: 'Label', icon: <Icon name="qr" size={20} />, run: () => go(`/labels?ids=${p.id}`) },
              ]}>
                <button className={`row ${selecting && sel.has(p.id) ? 'picked' : ''}`} onClick={() => (selecting ? toggleSel(p.id) : go(`/part/${p.id}`))}>
                  {selecting && <span className="checkbox">{sel.has(p.id) && <Icon name="check" size={18} />}</span>}
                  {p.hasPhoto && <Thumb partId={p.id} hasPhoto />}
                  <div className="row-main">
                    {/* Description on top (what you recognize on the shelf), Part # under it. */}
                    <div className="row-title row-desc">{desc(p.description) || p.partNumber || <span className="muted">No description</span>}{p.replacedBy ? <span className="obs-tag">Replaced</span> : p.obsolete && <span className="obs-tag">Obsolete</span>}{searching && standsInFor(shown[i - 1], p) && <span className="obs-tag standin-tag">Use instead</span>}</div>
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
        <button className={`fab ${fabHidden ? 'hide' : ''}`} onClick={() => go(cage === 'all' ? '/new' : `/new?cage=${cage}`)} aria-label="Add part">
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
      {bulk && <Suspense fallback={null}><BulkEdit ids={[...sel]} onClose={(changed) => { setBulk(false); if (changed) endSelect() }} /></Suspense>}
      <TabBar active="parts" />
    </div>
  )
}
