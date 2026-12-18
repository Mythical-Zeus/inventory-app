import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Icon } from '../components/Thumb'
import { db, isActive } from '../lib/db'
import { applyLocations, locationGroups, type LocGroup } from '../lib/locations'
import { back, enc, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'

/** Shelf names written different ways (A-1, A-01, a1): pick one spelling per shelf. */
export function LocTidy() {
  const settings = useSettings()
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  const groups = useMemo(() => (parts ? locationGroups(parts) : undefined), [parts])
  const [to, setTo] = useState<Record<string, string>>({})
  const [off, setOff] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const id = (g: LocGroup) => `${g.cage}|${g.key}`
  const target = (g: LocGroup) => to[id(g)] ?? g.suggest
  const chosen = (groups ?? []).filter((g) => !off.has(id(g)))
  const moving = chosen.reduce((n, g) => n + g.spellings.filter((s) => s.loc !== target(g)).reduce((m, s) => m + s.parts, 0), 0)

  const apply = async () => {
    setBusy(true)
    try {
      const r = await applyLocations(chosen.map((g) => ({ g, to: target(g) })))
      setTo({})
      toast(`Renamed shelves on ${r.parts} part${r.parts === 1 ? '' : 's'}`, { label: 'Undo', run: r.undo }, 10000)
    } finally { setBusy(false) }
  }

  return (
    <div className="screen with-dock">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/cleanup')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack"><h1>Shelf names</h1><span>{groups ? `${groups.length} shelf${groups.length === 1 ? '' : 'ves'} written more than one way` : 'Checking…'}</span></div>
      </header>
      <p className="muted small pad">The same shelf typed different ways splits counts, labels and MC bins. Pick the spelling to keep; parts on the others move to it. Labels on moved parts show as out of date.</p>
      {groups && groups.length === 0 && <div className="empty"><Icon name="check" size={40} /><p>Every shelf is written one way.</p></div>}
      <ul className="list tidy">
        {groups?.map((g) => {
          const on = !off.has(id(g))
          return (
            <li key={id(g)}>
              <div className={`tidy-row ${on ? 'picked' : ''}`}>
                <button className="checkbox" onClick={() => setOff((s) => { const n = new Set(s); if (n.has(id(g))) n.delete(id(g)); else n.add(id(g)); return n })} aria-label={`Include ${g.suggest}`} aria-pressed={on}>{on && <Icon name="check" size={18} />}</button>
                <div className="row-main left">
                  <div className="row-title">{g.spellings.map((s) => s.loc).join(' · ')}</div>
                  <div className="row-sub">{cageName(settings, g.cage)} · {g.spellings.map((s) => `${s.loc}: ${s.parts}`).join(', ')}</div>
                </div>
                <select className="days-select tidy-select" value={target(g)} onChange={(e) => setTo((t) => ({ ...t, [id(g)]: e.target.value }))} aria-label={`Keep spelling for ${g.suggest}`}>
                  {g.spellings.map((s) => <option key={s.loc} value={s.loc}>{s.loc}</option>)}
                </select>
                <button className="icon-btn small" onClick={() => go(`/shelf/${g.cage}/${enc(target(g))}`)} aria-label={`Open shelf ${target(g)}`}><Icon name="chevron" size={18} /></button>
              </div>
            </li>
          )
        })}
      </ul>
      {groups && groups.length > 0 && (
        <div className="label-dock">
          <button className="btn primary wide" onClick={apply} disabled={!moving || busy}>{moving ? `Move ${moving} part${moving === 1 ? '' : 's'}` : 'Nothing ticked'}</button>
        </div>
      )}
    </div>
  )
}
