import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useMemo, useState } from 'react'
import { TabBar } from '../components/TabBar'
import { Icon } from '../components/Thumb'
import { byLocation, CAGES, db, locKey, markLabelled, natural, type Cage, type Part } from '../lib/db'
import { shareOrDownload } from '../lib/files'
import { buildLabelPdf, buildShelfPdf, PER_SHEET, SHEET, type ShelfItem } from '../lib/labels'
import { searchParts } from '../lib/search'
import { cageName, useSettings } from '../lib/settings'

const PAGE = 80
const shelfOrder = (a: Part, b: Part) => a.cage.localeCompare(b.cage) || byLocation(locKey(a), locKey(b)) || natural(a.partNumber, b.partNumber)

export function Labels({ initialIds }: { initialIds?: string[] }) {
  const settings = useSettings()
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialIds))
  const [query, setQuery] = useState('')
  const [cage, setCage] = useState<Cage | 'all'>('all')
  const [onlyNew, setOnlyNew] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [skip, setSkip] = useState(0)
  const [busy, setBusy] = useState(false)
  const [pdf, setPdf] = useState<{ blob: Blob; url: string; ids: string[]; count: number }>()
  const [mode, setMode] = useState<'parts' | 'shelves'>('parts')
  const [shelfSel, setShelfSel] = useState<Set<string>>(new Set())
  const q = useDeferredValue(query)

  const shown = useMemo(() => {
    if (!parts) return []
    let list = parts
    if (cage !== 'all') list = list.filter((p) => p.cage === cage)
    if (onlyNew) list = list.filter((p) => !p.labelAt)
    return q.trim() ? searchParts(list, q) : [...list].sort(shelfOrder)
  }, [parts, cage, onlyNew, q])

  const shelves = useMemo(() => {
    if (!parts) return []
    const m = new Map<string, ShelfItem>()
    for (const p of parts) {
      if (!p.location.trim()) continue
      const k = `${p.cage}|${p.location.trim()}`
      const e = m.get(k) ?? { cage: p.cage, cageLabel: cageName(settings, p.cage), location: p.location.trim(), count: 0 }
      e.count++
      m.set(k, e)
    }
    const t = q.trim().toLowerCase()
    return [...m.values()]
      .filter((sh) => (cage === 'all' || sh.cage === cage) && (!t || sh.location.toLowerCase().includes(t)))
      .sort((a, b) => a.cage.localeCompare(b.cage) || natural(a.location, b.location))
  }, [parts, cage, q, settings])
  const shelfKey = (sh: ShelfItem) => `${sh.cage}|${sh.location}`

  const allShownSelected = shown.length > 0 && shown.every((p) => selected.has(p.id))
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const toggleAllShown = () =>
    setSelected((s) => {
      const n = new Set(s)
      shown.forEach((p) => (allShownSelected ? n.delete(p.id) : n.add(p.id)))
      return n
    })

  const count = mode === 'parts' ? selected.size : shelfSel.size
  const sheets = Math.ceil((count + skip) / PER_SHEET)
  const nudge = { dx: settings.labelDx, dy: settings.labelDy }

  const make = async () => {
    if (!parts || count === 0) return
    setBusy(true)
    try {
      let blob: Blob, ids: string[] = []
      if (mode === 'parts') {
        const chosen = parts.filter((p) => selected.has(p.id)).sort(shelfOrder)
        blob = await buildLabelPdf(chosen.map((p) => ({ part: p, cageLabel: cageName(settings, p.cage) })), skip, nudge)
        ids = chosen.map((p) => p.id)
      } else {
        blob = await buildShelfPdf(shelves.filter((sh) => shelfSel.has(shelfKey(sh))), skip, nudge)
      }
      if (pdf) URL.revokeObjectURL(pdf.url)
      setPdf({ blob, url: URL.createObjectURL(blob), ids, count })
    } catch (e) {
      alert('Could not make the PDF: ' + (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const fileName = `labels-${new Date().toISOString().slice(0, 10)}.pdf`
  const canShare = pdf && navigator.canShare?.({ files: [new File([pdf.blob], fileName, { type: 'application/pdf' })] })

  const done = async () => {
    if (!pdf) return
    if (pdf.ids.length) await markLabelled(pdf.ids)
    URL.revokeObjectURL(pdf.url)
    setPdf(undefined)
    setSelected(new Set())
    setShelfSel(new Set())
    setSkip(0)
  }

  const share = async () => {
    if (pdf) await shareOrDownload(pdf.blob, fileName, 'Labels')
  }

  return (
    <div className="screen with-tabs">
      <header className="topbar">
        <h1>Labels</h1>
        {count > 0 && <button className="btn ghost small" onClick={() => (mode === 'parts' ? setSelected(new Set()) : setShelfSel(new Set()))}>Clear</button>}
      </header>

      <div className="seg mode-seg">
        <button className={mode === 'parts' ? 'on' : ''} onClick={() => { setMode('parts'); setSkip(0) }}>Part labels</button>
        <button className={mode === 'shelves' ? 'on' : ''} onClick={() => { setMode('shelves'); setSkip(0) }}>Shelf labels</button>
      </div>

      <div className="search">
        <Icon name="search" size={20} />
        <input type="search" placeholder={mode === 'parts' ? 'Find parts to label…' : 'Find a shelf / location…'} value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE) }} autoComplete="off" spellCheck={false} />
        {query && <button className="clear" onClick={() => setQuery('')} aria-label="Clear search"><Icon name="x" size={18} /></button>}
      </div>

      <div className="chips">
        {(['all', ...CAGES] as const).map((c) => (
          <button key={c} className={cage === c ? 'chip on' : 'chip'} onClick={() => { setCage(c); setLimit(PAGE) }}>
            {c === 'all' ? 'All' : cageName(settings, c)}
          </button>
        ))}
        {mode === 'parts' && <button className={onlyNew ? 'chip on' : 'chip'} onClick={() => setOnlyNew((v) => !v)}>No label yet</button>}
      </div>

      {mode === 'shelves' && (
        <>
          <div className="select-bar">
            <span className="muted">{shelves.length} shelves</span>
            {shelves.length > 0 && (
              <button className="link" onClick={() => setShelfSel((cur) => {
                const all = shelves.every((sh) => cur.has(shelfKey(sh)))
                const n = new Set(cur)
                shelves.forEach((sh) => (all ? n.delete(shelfKey(sh)) : n.add(shelfKey(sh))))
                return n
              })}>{shelves.every((sh) => shelfSel.has(shelfKey(sh))) ? 'Unselect shown' : `Select all ${shelves.length}`}</button>
            )}
          </div>
          <ul className="list">
            {shelves.map((sh) => {
              const on = shelfSel.has(shelfKey(sh))
              return (
                <li key={shelfKey(sh)}>
                  <button className={`row simple pick ${on ? 'picked' : ''}`} aria-pressed={on} onClick={() => setShelfSel((cur) => { const n = new Set(cur); if (n.has(shelfKey(sh))) n.delete(shelfKey(sh)); else n.add(shelfKey(sh)); return n })}>
                    <span className="checkbox">{on && <Icon name="check" size={18} />}</span>
                    <div className="row-main">
                      <div className="row-title">{sh.location}</div>
                      <div className="row-meta"><span className="tag">{sh.cageLabel}</span><span>{sh.count} part{sh.count === 1 ? '' : 's'}</span></div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
          {parts && shelves.length === 0 && <div className="empty"><p>No locations yet.</p><p className="muted">Give parts a location to make shelf labels.</p></div>}
        </>
      )}

      {mode === 'parts' && (<>
      <div className="select-bar">
        <span className="muted">{shown.length.toLocaleString()} shown</span>
        {shown.length > 0 && (
          <button className="link" onClick={toggleAllShown}>{allShownSelected ? 'Unselect shown' : `Select all ${shown.length.toLocaleString()}`}</button>
        )}
      </div>

      <ul className="list">
        {shown.slice(0, limit).map((p) => {
          const on = selected.has(p.id)
          return (
            <li key={p.id}>
              <button className={`row simple pick ${on ? 'picked' : ''}`} onClick={() => toggle(p.id)} aria-pressed={on}>
                <span className="checkbox">{on && <Icon name="check" size={18} />}</span>
                <div className="row-main">
                  <div className="row-title">{p.partNumber || p.description}</div>
                  <div className="row-sub">{p.description && p.partNumber ? p.description : p.manufacturer || '—'}</div>
                  <div className="row-meta">
                    <span className="tag">{cageName(settings, p.cage)}</span>
                    {p.location && <span>{p.location}</span>}
                    {p.labelAt && <span className="ok">● labelled</span>}
                  </div>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
      {shown.length > limit && (
        <button className="btn ghost wide" onClick={() => setLimit((l) => l + PAGE * 2)}>Show more ({(shown.length - limit).toLocaleString()} left)</button>
      )}
      {parts && parts.length === 0 && <div className="empty"><p>No parts yet.</p><p className="muted">Add parts first, then make labels here.</p></div>}
      </>)}

      {count > 0 && !pdf && (
        <div className="label-dock">
          <details className="skip">
            <summary>
              <span>Start at label <strong>{skip + 1}</strong></span>
              <span className="muted small">{skip ? 'part-used sheet' : 'fresh sheet'} · change</span>
            </summary>
            <p className="muted small">Tap the first empty label on your sheet (Avery 5160, 30 per sheet).</p>
            <div className="sheet-grid" style={{ gridTemplateColumns: `repeat(${SHEET.cols}, 1fr)` }}>
              {Array.from({ length: PER_SHEET }, (_, i) => (
                <button key={i} className={i < skip ? 'used' : i === skip ? 'first' : ''} onClick={() => setSkip(i)}>{i + 1}</button>
              ))}
            </div>
          </details>
          <button className="btn primary wide" onClick={make} disabled={busy}>
            {busy ? 'Making PDF…' : `Make ${count.toLocaleString()} label${count === 1 ? '' : 's'} · ${sheets} sheet${sheets === 1 ? '' : 's'}`}
          </button>
        </div>
      )}

      {pdf && (
        <div className="sheet-modal" role="dialog" aria-label="Labels ready">
          <div className="sheet-card">
            <h2>Labels ready</h2>
            <p className="muted">{pdf.count} labels on {sheets} sheet{sheets === 1 ? '' : 's'}. Print at <strong>100% / Actual size</strong>, not "Fit to page".</p>
            {canShare && <button className="btn primary wide" onClick={share}>Share / Print…</button>}
            <a className={`btn wide ${canShare ? '' : 'primary'}`} href={pdf.url} download={fileName}>Download PDF</a>
            <button className="btn ghost wide" onClick={done}>{pdf.ids.length ? 'Done — mark as labelled' : 'Done'}</button>
            {pdf.ids.length > 0 && <button className="link center" onClick={() => { URL.revokeObjectURL(pdf.url); setPdf(undefined) }}>Back without marking</button>}
          </div>
        </div>
      )}
      <TabBar active="labels" />
    </div>
  )
}
