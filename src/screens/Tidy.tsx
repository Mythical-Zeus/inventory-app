import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Icon } from '../components/Thumb'
import { allCategories, guessCategory } from '../lib/categories'
import { db, isActive, natural, restoreSnapshot, snapshot, withReason, type Part } from '../lib/db'
import { standardize } from '../lib/describe'
import { back, go } from '../lib/router'
import { toast } from '../lib/toast'

const PAGE = 150

/** Bulk tidy-up: sort parts into categories, or switch descriptions to the noun-first standard. Undo restores. */
export function Tidy({ mode }: { mode: 'cat' | 'desc' }) {
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  const [targets, setTargets] = useState<Record<string, string>>({})
  const [off, setOff] = useState<Set<string>>(new Set())
  const [limit, setLimit] = useState(PAGE)
  const [busy, setBusy] = useState(false)

  const cats = useMemo(() => allCategories(parts?.map((p) => p.category) ?? []), [parts])
  const rows = useMemo(() => {
    if (!parts) return []
    const out: { p: Part; to: string; group: string }[] = []
    for (const p of parts) {
      if (mode === 'cat') {
        if (p.category?.trim()) continue
        const g = guessCategory(p)
        out.push({ p, to: g ?? '', group: g ?? 'No guess' })
      } else {
        const s = standardize(p)
        if (s && s !== p.description.trim()) out.push({ p, to: s, group: '' })
      }
    }
    return out.sort((a, b) => (a.group === 'No guess' ? 1 : 0) - (b.group === 'No guess' ? 1 : 0) || a.group.localeCompare(b.group) || natural(a.p.partNumber, b.p.partNumber))
  }, [parts, mode])

  const target = (r: { p: Part; to: string }) => targets[r.p.id] ?? r.to
  const isOn = (r: { p: Part; to: string }) => !off.has(r.p.id) && !!target(r)
  const chosen = rows.filter(isOn)
  const toggle = (id: string) => setOff((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const setGroup = (group: string, on: boolean) => setOff((s) => { const n = new Set(s); for (const r of rows) if (r.group === group) (on ? n.delete(r.p.id) : n.add(r.p.id)); return n })

  const apply = async () => {
    setBusy(true)
    const ids = chosen.map((r) => r.p.id)
    const snap = await snapshot(ids)
    const at = Date.now()
    await withReason(mode === 'cat' ? 'Categorized' : 'Standard description', () =>
      db.parts.bulkUpdate(chosen.map((r) => ({ key: r.p.id, changes: mode === 'cat' ? { category: target(r), updatedAt: at } : { description: target(r), updatedAt: at } }))))
    setBusy(false)
    setTargets({})
    toast(`Updated ${ids.length} part${ids.length === 1 ? '' : 's'}`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 10000)
  }

  const shown = rows.slice(0, limit)
  return (
    <div className="screen with-dock">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/cleanup')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1>{mode === 'cat' ? 'Sort into categories' : 'Standard descriptions'}</h1>
          <span>{parts ? `${rows.length.toLocaleString()} part${rows.length === 1 ? '' : 's'} to review` : 'Loading…'}</span>
        </div>
      </header>

      <p className="muted small pad">
        {mode === 'cat'
          ? 'Parts with no category, with my best guess from the description and part numbers. Untick any that are wrong, or change the category on the right.'
          : 'NOUN, MODIFIER, size: the style Maintenance Connection sorts and searches best. Old descriptions stay in each part’s history. Untick any you don’t want.'}
      </p>

      {parts && rows.length === 0 && <div className="empty"><Icon name="check" size={40} /><p>{mode === 'cat' ? 'Every part has a category.' : 'Nothing to change.'}</p></div>}

      <ul className="list tidy">
        {shown.map((r, i) => {
          const head = mode === 'cat' && (i === 0 || shown[i - 1].group !== r.group)
          const groupRows = head ? rows.filter((x) => x.group === r.group) : []
          return (
            <li key={r.p.id}>
              {head && (
                <div className="shelf-head tidy-head">
                  <strong>{r.group}</strong>
                  <span className="muted small">{groupRows.length}</span>
                  {r.group !== 'No guess' && <button className="link" aria-label={`${groupRows.some((x) => off.has(x.p.id)) ? 'Tick' : 'Untick'} all in ${r.group}`} onClick={() => setGroup(r.group, groupRows.some((x) => off.has(x.p.id)))}>{groupRows.some((x) => off.has(x.p.id)) ? 'Tick all' : 'Untick all'}</button>}
                </div>
              )}
              <div className={`tidy-row ${isOn(r) ? 'picked' : ''}`}>
                <button className="checkbox" onClick={() => toggle(r.p.id)} aria-label={`Include ${r.p.partNumber || r.p.description}`} aria-pressed={isOn(r)} disabled={!target(r)}>{isOn(r) && <Icon name="check" size={18} />}</button>
                <button className="row-main left" onClick={() => go(`/part/${r.p.id}`)}>
                  <div className="row-title">{r.p.partNumber || <span className="muted">No part #</span>}</div>
                  {mode === 'cat' ? <div className="row-sub">{r.p.description || '—'}</div> : (
                    <>
                      <div className="row-sub strike">{r.p.description || '(blank)'}</div>
                      <div className="tidy-new">{r.to}</div>
                    </>
                  )}
                </button>
                {mode === 'cat' && (
                  <select className="days-select tidy-select" value={target(r)} onChange={(e) => { setTargets((t) => ({ ...t, [r.p.id]: e.target.value })); setOff((s) => { const n = new Set(s); n.delete(r.p.id); return n }) }} aria-label={`Category for ${r.p.partNumber}`}>
                    <option value="">Choose…</option>
                    {cats.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {rows.length > limit && <button className="btn ghost wide" onClick={() => setLimit((l) => l + PAGE)}>Show more ({(rows.length - limit).toLocaleString()} left)</button>}

      {rows.length > 0 && (
        <div className="label-dock">
          <button className="btn primary wide" onClick={apply} disabled={!chosen.length || busy}>
            {chosen.length ? `Apply to ${chosen.length.toLocaleString()} part${chosen.length === 1 ? '' : 's'}` : 'Nothing ticked'}
          </button>
        </div>
      )}
    </div>
  )
}
