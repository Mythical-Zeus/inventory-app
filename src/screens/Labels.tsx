import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { TabBar } from '../components/TabBar'
import { Icon } from '../components/Thumb'
import { byLocation, CAGES, db, locKey, markLabelled, labelOutOfDate, natural, type Cage, type Part, isActive } from '../lib/db'
import { shareOrDownload } from '../lib/files'
import { buildLabelPdf, buildMachinePdf, buildShelfPdf, PER_SHEET, ROLLS, SHEET, type MachineItem, type ShelfItem } from '../lib/labels'
import { back } from '../lib/router'
import { searchParts } from '../lib/search'
import { cageName, updateSettings, useSettings } from '../lib/settings'

const PAGE = 80
const shelfOrder = (a: Part, b: Part) => a.cage.localeCompare(b.cage) || byLocation(locKey(a), locKey(b)) || natural(a.partNumber, b.partNumber)

export function Labels({ initialIds, initialMachines, reprint }: { initialIds?: string[]; initialMachines?: string[]; reprint?: boolean }) {
  const settings = useSettings()
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialIds))
  const [query, setQuery] = useState('')
  const [cage, setCage] = useState<Cage | 'all'>('all')
  const [only, setOnly] = useState<'' | 'new' | 'reprint'>(reprint ? 'reprint' : '')
  // Count cards: the shelf label's QR starts counting that shelf by voice.
  const [countCards, setCountCards] = useState(false)
  const picked = useRef(false)
  const [limit, setLimit] = useState(PAGE)
  const [skip, setSkip] = useState(0)
  const [busy, setBusy] = useState(false)
  const [pdf, setPdf] = useState<{ blob: Blob; url: string; ids: string[]; count: number }>()
  const [mode, setMode] = useState<'parts' | 'shelves' | 'machines'>(initialMachines?.length ? 'machines' : 'parts')
  const [machSel, setMachSel] = useState<Set<string>>(() => new Set(initialMachines))
  const [shelfSel, setShelfSel] = useState<Set<string>>(new Set())
  const q = useDeferredValue(query)

  const shown = useMemo(() => {
    if (!parts) return []
    let list = parts
    if (cage !== 'all') list = list.filter((p) => p.cage === cage)
    if (only === 'new') list = list.filter((p) => !p.labelAt)
    if (only === 'reprint') list = list.filter((p) => labelOutOfDate(p))
    return q.trim() ? searchParts(list, q) : [...list].sort(shelfOrder)
  }, [parts, cage, only, q])
  const dirtyCount = parts?.filter((p) => labelOutOfDate(p)).length ?? 0
  useEffect(() => {
    if (!reprint || picked.current || !parts) return
    picked.current = true
    setSelected(new Set(parts.filter((p) => labelOutOfDate(p)).map((p) => p.id)))
  }, [reprint, parts])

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

  const machinesAll = useLiveQuery(async () => {
    const [ms, links] = await Promise.all([db.machines.toArray(), db.partMachines.toArray()])
    const n = new Map<string, number>()
    for (const l of links) n.set(l.machineId, (n.get(l.machineId) ?? 0) + 1)
    return ms.map((m): MachineItem => ({ id: m.id, name: m.name, sub: [m.area, m.assetNo && `Asset ${m.assetNo}`].filter(Boolean).join(' · '), count: n.get(m.id) ?? 0 }))
      .sort((a, b) => natural(a.sub, b.sub) || natural(a.name, b.name))
  }, [])
  const machines = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (machinesAll ?? []).filter((m) => !t || `${m.name} ${m.sub}`.toLowerCase().includes(t))
  }, [machinesAll, q])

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

  const count = mode === 'parts' ? selected.size : mode === 'shelves' ? shelfSel.size : machSel.size
  // Avery sheets (blank) or a label printer roll, one label per page.
  const roll = ROLLS.find((r) => r.key === settings.labelRoll)
  const sheets = roll ? count : Math.ceil((count + skip) / PER_SHEET)
  const nudge = { dx: settings.labelDx, dy: settings.labelDy }

  const make = async () => {
    if (!parts || count === 0) return
    setBusy(true)
    try {
      let blob: Blob, ids: string[] = []
      if (mode === 'parts') {
        const chosen = parts.filter((p) => selected.has(p.id)).sort(shelfOrder)
        blob = await buildLabelPdf(chosen.map((p) => ({ part: p, cageLabel: cageName(settings, p.cage) })), skip, nudge, roll?.key)
        ids = chosen.map((p) => p.id)
      } else if (mode === 'shelves') {
        blob = await buildShelfPdf(shelves.filter((sh) => shelfSel.has(shelfKey(sh))), skip, nudge, roll?.key, countCards)
      } else {
        blob = await buildMachinePdf((machinesAll ?? []).filter((m) => machSel.has(m.id)), skip, nudge, roll?.key)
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
    setMachSel(new Set())
    setSkip(0)
  }

  const share = async () => {
    if (pdf) await shareOrDownload(pdf.blob, fileName, 'Labels')
  }

  return (
    <div className="screen with-tabs">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Labels</h1>
        {count > 0 && <button className="btn ghost small" onClick={() => (mode === 'parts' ? setSelected(new Set()) : mode === 'shelves' ? setShelfSel(new Set()) : setMachSel(new Set()))}>Clear</button>}
      </header>

      <div className="seg mode-seg">
        <button className={mode === 'parts' ? 'on' : ''} onClick={() => { setMode('parts'); setSkip(0) }}>Parts</button>
        <button className={mode === 'shelves' ? 'on' : ''} onClick={() => { setMode('shelves'); setSkip(0) }}>Shelves</button>
        <button className={mode === 'machines' ? 'on' : ''} onClick={() => { setMode('machines'); setSkip(0) }}>Machines</button>
      </div>

      <div className="search">
        <Icon name="search" size={20} />
        <input type="search" placeholder={mode === 'parts' ? 'Find parts to label…' : mode === 'shelves' ? 'Find a shelf / location…' : 'Find a machine…'} value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE) }} autoComplete="off" spellCheck={false} />
        {query && <button className="clear" onClick={() => setQuery('')} aria-label="Clear search"><Icon name="x" size={18} /></button>}
      </div>

      {mode !== 'machines' && (
      <div className="chips">
        {(['all', ...CAGES] as const).map((c) => (
          <button key={c} className={cage === c ? 'chip on' : 'chip'} onClick={() => { setCage(c); setLimit(PAGE) }}>
            {c === 'all' ? 'All' : cageName(settings, c)}
          </button>
        ))}
        {mode === 'parts' && <button className={only === 'new' ? 'chip on' : 'chip'} onClick={() => setOnly((v) => (v === 'new' ? '' : 'new'))}>No label yet</button>}
        {mode === 'shelves' && <button className={countCards ? 'chip on' : 'chip'} aria-pressed={countCards} onClick={() => setCountCards((v) => !v)}>QR starts a voice count</button>}
        {mode === 'parts' && (dirtyCount > 0 || only === 'reprint') && <button className={only === 'reprint' ? 'chip on' : 'chip'} onClick={() => setOnly((v) => (v === 'reprint' ? '' : 'reprint'))}>Needs reprint ({dirtyCount})</button>}
      </div>
      )}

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

      {mode === 'machines' && (
        <>
          <div className="select-bar">
            <span className="muted">{machines.length} machines</span>
            {machines.length > 0 && (
              <button className="link" onClick={() => setMachSel((cur) => {
                const all = machines.every((m) => cur.has(m.id))
                const n = new Set(cur)
                machines.forEach((m) => (all ? n.delete(m.id) : n.add(m.id)))
                return n
              })}>{machines.every((m) => machSel.has(m.id)) ? 'Unselect shown' : `Select all ${machines.length}`}</button>
            )}
          </div>
          <ul className="list">
            {machines.map((m) => {
              const on = machSel.has(m.id)
              return (
                <li key={m.id}>
                  <button className={`row simple pick ${on ? 'picked' : ''}`} aria-pressed={on} onClick={() => setMachSel((cur) => { const n = new Set(cur); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n })}>
                    <span className="checkbox">{on && <Icon name="check" size={18} />}</span>
                    <div className="row-main">
                      <div className="row-title">{m.name}</div>
                      <div className="row-meta">{m.sub && <span>{m.sub}</span>}<span>{m.count} part{m.count === 1 ? '' : 's'}</span></div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
          {machinesAll && machinesAll.length === 0 && <div className="empty"><p>No machines yet.</p><p className="muted">Add them on the Equipment tab.</p></div>}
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
          <label className="filter-field roll-pick"><span className="filter-label">Print on</span>
            <select aria-label="Print on" value={roll?.key ?? ''} onChange={(e) => updateSettings({ labelRoll: e.target.value || undefined })}>
              <option value="">Avery 5160 sheets (30 a page)</option>
              {ROLLS.map((r) => <option key={r.key} value={r.key}>Label printer · {r.name}</option>)}
            </select>
          </label>
          {!roll && <details className="skip">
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
          </details>}
          <button className="btn primary wide" onClick={make} disabled={busy}>
            {busy ? 'Making PDF…' : `Make ${count.toLocaleString()} label${count === 1 ? '' : 's'}${roll ? '' : ` · ${sheets} sheet${sheets === 1 ? '' : 's'}`}`}
          </button>
        </div>
      )}

      {pdf && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Labels ready">
          <div className="sheet-card">
            <h2>Labels ready</h2>
            <p className="muted">{roll ? <>{pdf.count} label{pdf.count === 1 ? '' : 's'}, one per page, {roll.name}. Share it to your label printer’s app and pick the same label size.</> : <>{pdf.count} labels on {sheets} sheet{sheets === 1 ? '' : 's'}. Print at <strong>100% / Actual size</strong>, not "Fit to page".</>}</p>
            {canShare && <button className="btn primary wide" onClick={share}>Share / Print…</button>}
            <a className={`btn wide ${canShare ? '' : 'primary'}`} href={pdf.url} download={fileName}>Download PDF</a>
            <button className="btn ghost wide" onClick={done}>{pdf.ids.length ? 'Done — mark as labelled' : 'Done'}</button>
            {pdf.ids.length > 0 && <button className="link center" onClick={() => { URL.revokeObjectURL(pdf.url); setPdf(undefined) }}>Back without marking</button>}
          </div>
        </div>
      )}
      <TabBar active="more" />
    </div>
  )
}
