import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, mergeParts, restoreSnapshot, type Part } from '../lib/db'
import { dismissGroup, duplicateGroups, type DupeGroup } from '../lib/dupes'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'

export function Dupes() {
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [, bump] = useState(0)
  const groups = parts ? duplicateGroups(parts) : undefined

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/cleanup')} aria-label="Back"><Icon name="back" /></button>
        <h1>Possible duplicates</h1>
      </header>
      <p className="muted small intro">Same part number, mfr number or cross-reference. The same part can rightly sit in two places. Only merge if it's really one stock that was entered twice.</p>
      {groups?.map((g) => <Group key={g.parts.map((p) => p.id).join()} g={g} onDismiss={() => bump((n) => n + 1)} />)}
      {groups && groups.length === 0 && <div className="empty"><p>No duplicates found.</p></div>}
    </div>
  )
}

function Group({ g, onDismiss }: { g: DupeGroup; onDismiss: () => void }) {
  const settings = useSettings()
  const [keep, setKeep] = useState(() => [...g.parts].sort((a, b) => fill(b) - fill(a) || a.createdAt - b.createdAt)[0].id)
  const [busy, setBusy] = useState(false)
  const total = g.parts.reduce((n, p) => n + p.quantity, 0)

  const merge = async () => {
    setBusy(true)
    const others = g.parts.map((p) => p.id).filter((id) => id !== keep)
    const snap = await mergeParts(keep, others)
    toast(`Merged ${g.parts.length} into one`, { label: 'Undo', run: () => restoreSnapshot(snap, [keep]) }, 8000)
  }

  return (
    <section className="card dupe-group">
      <div className="dupe-head">
        <strong className="mono">{g.reason}</strong>
        <span className="muted small">{g.parts.length} entries · total {total}</span>
      </div>
      <ul className="list">
        {g.parts.map((p) => (
          <li key={p.id}>
            <div className={`row dupe-row ${keep === p.id ? 'picked' : ''}`}>
              <button className="radio" onClick={() => setKeep(p.id)} aria-label="Keep this one" aria-pressed={keep === p.id}><span /></button>
              <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
              <button className="row-main left" onClick={() => go(`/part/${p.id}`)}>
                <div className="row-title">{p.partNumber || p.description}</div>
                <div className="row-sub">{p.description || p.manufacturer || '—'}</div>
                <div className="row-meta"><span className="tag">{cageName(settings, p.cage)}</span><span>{p.location || 'no location'}</span></div>
              </button>
              <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
            </div>
          </li>
        ))}
      </ul>
      <p className="muted small">Merging keeps the selected entry and its location, adds the quantities ({total}), fills in its blank fields from the others, and moves count history.</p>
      <div className="row-btns">
        <button className="btn ghost" onClick={() => { dismissGroup(g.parts.map((p) => p.id)); onDismiss() }}>Not duplicates</button>
        <button className="btn primary" onClick={merge} disabled={busy}>Merge</button>
      </div>
    </section>
  )
}

/** Default keeper: the entry with a location first, then the most filled-in one. */
function fill(p: Part): number {
  const f = [p.description, p.manufacturer, p.mfrPartNumber, p.vendor, p.whereUsed, p.notes, p.altNumbers].filter((x) => x && x.trim()).length
  return (p.location.trim() ? 100 : 0) + (p.hasPhoto ? 10 : 0) + f
}
