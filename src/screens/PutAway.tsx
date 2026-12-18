import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useRef, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { CAGES, db, isActive, natural, withReason, type Cage, type Part } from '../lib/db'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'

const KEY = 'inv.putaway'
const load = (): { cage?: Cage; shelf?: string } => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') } catch { return {} } }

/** Put-away: pick a shelf once, then tap each part that goes on it. */
export function PutAway({ cage: cage0 }: { cage?: string }) {
  const settings = useSettings()
  const saved = useRef(load()).current
  const [cage, setCage] = useState<Cage>(() => ((CAGES as readonly string[]).includes(cage0 ?? '') ? (cage0 as Cage) : saved.cage ?? (settings.lastCage === 'all' ? '1' : settings.lastCage)))
  const [shelf, setShelf] = useState(saved.shelf ?? '')
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const shelfRef = useRef<HTMLInputElement>(null)
  const keep = (c: Cage, s: string) => sessionStorage.setItem(KEY, JSON.stringify({ cage: c, shelf: s }))

  const parts = useLiveQuery(() => db.parts.where('cage').equals(cage).filter(isActive).toArray(), [cage])
  const shelves = useMemo(() => [...new Set((parts ?? []).map((p) => p.location.trim()).filter(Boolean))].sort(natural), [parts])
  const unplaced = (parts ?? []).filter((p) => !p.location.trim())
  const here = shelf.trim() ? (parts ?? []).filter((p) => p.location.trim().toLowerCase() === shelf.trim().toLowerCase()) : []
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const list = (all || words.length ? parts ?? [] : unplaced)
    .filter((p) => words.every((w) => `${p.partNumber} ${p.description} ${p.mfrPartNumber} ${p.vendorPn ?? ''}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(!!a.location.trim()) - Number(!!b.location.trim()) || natural(a.partNumber, b.partNumber))

  const place = async (p: Part) => {
    const to = shelf.trim()
    if (!to) { toast('Type or pick the shelf first.'); shelfRef.current?.focus(); return }
    if (p.location.trim() === to) return
    const from = p.location
    await withReason('Put away', () => db.parts.update(p.id, { location: to, updatedAt: Date.now() }))
    navigator.vibrate?.(20)
    toast(`${p.partNumber || p.description} → ${to}`, { label: 'Undo', run: () => withReason('Undone', () => db.parts.update(p.id, { location: from, updatedAt: Date.now() })) }, 5000)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1>Put away</h1>
          <span>{parts ? `${unplaced.length.toLocaleString()} with no shelf in ${cageName(settings, cage)}` : '…'}</span>
        </div>
      </header>

      <div className="pad stack">
        <div className="seg">
          {CAGES.map((c) => <button key={c} className={cage === c ? 'on' : ''} onClick={() => { setCage(c); keep(c, shelf) }}>{cageName(settings, c)}</button>)}
        </div>
        <label className="putaway-shelf">
          <span className="label">Shelf</span>
          <input ref={shelfRef} value={shelf} onChange={(e) => { setShelf(e.target.value); keep(cage, e.target.value) }} list="pa-shelves" placeholder="A-01" autoCapitalize="characters" autoCorrect="off" spellCheck={false} aria-label="Shelf to put parts on" />
          <datalist id="pa-shelves">{shelves.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
        {shelf.trim() && <p className="muted small">{here.length ? `${here.length} part${here.length === 1 ? '' : 's'} on ${shelf.trim()} now. ` : `${shelf.trim()} is a new shelf. `}Tap a part to put it here.</p>}
        <div className="search">
          <Icon name="search" size={20} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a part…" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="Find a part" />
          {q && <button className="clear" onClick={() => setQ('')} aria-label="Clear search"><Icon name="x" size={18} /></button>}
        </div>
        <div className="chips">
          <button className={!all ? 'chip on' : 'chip'} onClick={() => setAll(false)}>No shelf ({unplaced.length})</button>
          <button className={all ? 'chip on' : 'chip'} onClick={() => setAll(true)}>All in cage</button>
        </div>
      </div>

      {parts && list.length === 0 && (
        <div className="empty"><Icon name="check" size={40} /><p>{words.length ? 'No match.' : all ? 'No parts in this cage.' : 'Every part in this cage has a shelf.'}</p></div>
      )}
      <ul className="list">
        {list.slice(0, 300).map((p) => {
          const on = !!shelf.trim() && p.location.trim().toLowerCase() === shelf.trim().toLowerCase()
          return (
            <li key={p.id} className="putaway-row">
              <button className={`row ${on ? 'placed' : ''}`} onClick={() => place(p)} aria-label={`Put ${p.partNumber || p.description} on ${shelf.trim() || 'the shelf'}`}>
                <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
                <div className="row-main">
                  <div className="row-title">{p.partNumber || p.description}</div>
                  <div className="row-sub">{p.partNumber ? p.description : ''}</div>
                </div>
                <span className={`loc-pill ${p.location.trim() ? '' : 'none'}`}>{on ? <Icon name="check" size={16} /> : p.location.trim() || 'No shelf'}</span>
              </button>
              <button className="icon-btn small" onClick={() => go(`/part/${p.id}`)} aria-label={`Open ${p.partNumber || p.description}`}><Icon name="chevron" size={18} /></button>
            </li>
          )
        })}
      </ul>
      {list.length > 300 && <p className="muted small center">Showing 300 of {list.length.toLocaleString()}. Search to narrow.</p>}
    </div>
  )
}
