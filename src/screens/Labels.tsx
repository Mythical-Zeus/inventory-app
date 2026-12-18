import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useMemo, useState } from 'react'
import { TabBar } from '../components/TabBar'
import { Icon } from '../components/Thumb'
import { byLocation, CAGES, db, locKey, markLabelled, natural, type Cage, type Part } from '../lib/db'
import { buildLabelPdf, PER_SHEET, SHEET } from '../lib/labels'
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
  const [pdf, setPdf] = useState<{ blob: Blob; url: string; ids: string[] }>()
  const q = useDeferredValue(query)

  const shown = useMemo(() => {
    if (!parts) return []
    let list = parts
    if (cage !== 'all') list = list.filter((p) => p.cage === cage)
    if (onlyNew) list = list.filter((p) => !p.labelAt)
    return q.trim() ? searchParts(list, q) : [...list].sort(shelfOrder)
  }, [parts, cage, onlyNew, q])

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

  const count = selected.size
  const sheets = Math.ceil((count + skip) / PER_SHEET)

  const make = async () => {
    if (!parts || count === 0) return
    setBusy(true)
    try {
      const chosen = parts.filter((p) => selected.has(p.id)).sort(shelfOrder)
      const blob = await buildLabelPdf(chosen.map((p) => ({ part: p, cageLabel: cageName(settings, p.cage) })), skip)
      if (pdf) URL.revokeObjectURL(pdf.url)
      setPdf({ blob, url: URL.createObjectURL(blob), ids: chosen.map((p) => p.id) })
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
    await markLabelled(pdf.ids)
    URL.revokeObjectURL(pdf.url)
    setPdf(undefined)
    setSelected(new Set())
    setSkip(0)
  }

  const share = async () => {
    if (!pdf) return
    try {
      await navigator.share({ files: [new File([pdf.blob], fileName, { type: 'application/pdf' })], title: 'Part labels' })
    } catch {
      /* user cancelled */
    }
  }

  return (
    <div className="screen with-tabs">
      <header className="topbar">
        <h1>Labels</h1>
        {count > 0 && <button className="btn ghost small" onClick={() => setSelected(new Set())}>Clear</button>}
      </header>

      <div className="search">
        <Icon name="search" size={20} />
        <input type="search" placeholder="Find parts to label…" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE) }} autoComplete="off" spellCheck={false} />
        {query && <button className="clear" onClick={() => setQuery('')} aria-label="Clear search"><Icon name="x" size={18} /></button>}
      </div>

      <div className="chips">
        {(['all', ...CAGES] as const).map((c) => (
          <button key={c} className={cage === c ? 'chip on' : 'chip'} onClick={() => { setCage(c); setLimit(PAGE) }}>
            {c === 'all' ? 'All' : cageName(settings, c)}
          </button>
        ))}
        <button className={onlyNew ? 'chip on' : 'chip'} onClick={() => setOnlyNew((v) => !v)}>No label yet</button>
      </div>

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
            <p className="muted">{pdf.ids.length} labels on {sheets} sheet{sheets === 1 ? '' : 's'}. Print at <strong>100% / Actual size</strong>, not "Fit to page".</p>
            {canShare && <button className="btn primary wide" onClick={share}>Share / Print…</button>}
            <a className={`btn wide ${canShare ? '' : 'primary'}`} href={pdf.url} download={fileName}>Download PDF</a>
            <button className="btn ghost wide" onClick={done}>Done — mark as labelled</button>
            <button className="link center" onClick={() => { URL.revokeObjectURL(pdf.url); setPdf(undefined) }}>Back without marking</button>
          </div>
        </div>
      )}
      <TabBar active="labels" />
    </div>
  )
}
