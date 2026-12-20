import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useMemo, useState } from 'react'
import { db, natural } from '../lib/db'
import { machineByName } from '../lib/machines'
import { searchParts } from '../lib/search'
import { cageName, useSettings } from '../lib/settings'
import { Icon, Thumb } from './Thumb'

const PAGE = 60

/** Pick several parts (for a machine's spare list), or one with `single` (a tap picks it). Parts in `already` are shown but can't be picked. */
export function PartPicker({ already, onDone, onClose, title = 'Add parts', verb = 'Add', alreadyText = 'Already on this machine', single = false }: { already: Set<string>; onDone: (ids: string[]) => void; onClose: () => void; title?: string; verb?: string; alreadyText?: string; single?: boolean }) {
  const settings = useSettings()
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [limit, setLimit] = useState(PAGE)
  const shown = useMemo(() => (!parts ? [] : q.trim() ? searchParts(parts, q) : [...parts].sort((a, b) => natural(a.partNumber, b.partNumber))), [parts, q])
  const toggle = (id: string) => single ? onDone([id]) : setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card picker">
        <h2>{title}</h2>
        <div className="search">
          <Icon name="search" size={20} />
          <input type="search" placeholder="Part #, description, maker…" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE) }} autoComplete="off" spellCheck={false} autoFocus />
        </div>
        <ul className="list picker-list">
          {shown.slice(0, limit).map((p) => {
            const on = already.has(p.id) || sel.has(p.id)
            return (
              <li key={p.id}>
                <button className={`row pick ${on ? 'picked' : ''}`} disabled={already.has(p.id)} onClick={() => toggle(p.id)} aria-pressed={on}>
                  {!single && <span className="checkbox">{on && <Icon name="check" size={18} />}</span>}
                  <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
                  <div className="row-main">
                    <div className="row-title">{p.partNumber || p.description}</div>
                    <div className="row-sub">{already.has(p.id) ? alreadyText : p.description || p.manufacturer || '—'}</div>
                    <div className="row-meta"><span className="tag">{cageName(settings, p.cage)}</span>{p.location && <span>{p.location}</span>}</div>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
        {shown.length > limit && <button className="btn ghost wide" onClick={() => setLimit(limit + PAGE)}>Show more</button>}
        {parts && parts.length === 0 && <p className="muted">No parts yet.</p>}
        <div className="row-btns picker-foot">
          <button className="btn" onClick={onClose}>Cancel</button>
          {!single && <button className="btn primary" disabled={!sel.size} onClick={() => onDone([...sel])}>{sel.size ? `${verb} ${sel.size} part${sel.size === 1 ? '' : 's'}` : 'Pick parts'}</button>}
        </div>
      </div>
    </div>
  )
}

/** Pick the machines a part is used on. Type a new name to create one. */
export function MachinePicker({ selected, onToggle, onClose }: { selected: string[]; onToggle: (id: string, on: boolean) => void; onClose: () => void }) {
  const machines = useLiveQuery(() => db.machines.toArray(), [])
  const [query, setQuery] = useState('')
  const t = query.trim().toLowerCase()
  const shown = (machines ?? [])
    .filter((m) => !t || [m.name, m.area, m.assetNo].join(' ').toLowerCase().includes(t))
    .sort((a, b) => Number(selected.includes(b.id)) - Number(selected.includes(a.id)) || natural(a.area, b.area) || natural(a.name, b.name))
  const exact = (machines ?? []).some((m) => m.name.toLowerCase() === t)

  const create = async () => {
    const m = await machineByName(query)
    onToggle(m.id, true)
    setQuery('')
  }

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Used on" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card picker">
        <h2>Used on</h2>
        <div className="search">
          <Icon name="search" size={20} />
          <input type="search" placeholder="Find or type a new machine…" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && t && !exact && create()} autoComplete="off" />
        </div>
        {t && !exact && (
          <button className="btn wide new-machine" onClick={create}><Icon name="plus" size={18} /> Add “{query.trim()}” as a new machine</button>
        )}
        <ul className="list picker-list">
          {shown.map((m) => {
            const on = selected.includes(m.id)
            return (
              <li key={m.id}>
                <button className={`row simple pick ${on ? 'picked' : ''}`} onClick={() => onToggle(m.id, !on)} aria-pressed={on}>
                  <span className="checkbox">{on && <Icon name="check" size={18} />}</span>
                  <div className="row-main">
                    <div className="row-title">{m.name}</div>
                    {(m.area || m.assetNo) && <div className="row-sub">{[m.area, m.assetNo && `Asset ${m.assetNo}`].filter(Boolean).join(' · ')}</div>}
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
        {machines && machines.length === 0 && !t && <p className="muted">No machines yet. Type a name above to add the first one.</p>}
        <button className="btn primary wide" onClick={onClose}>Done</button>
      </div>
    </div>
  )
}
