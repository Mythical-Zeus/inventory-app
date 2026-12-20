import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, isActive, type LubePoint, type Part } from '../lib/db'
import { go } from '../lib/router'
import { toast } from '../lib/toast'
import { Icon } from './Thumb'

const LUBE_CAT = /lub|oil|grease/i

/** Stocked parts that look like lubricants, for suggestions and linking. */
export function useLubeParts() {
  return useLiveQuery(async () => (await db.parts.filter((p) => isActive(p) && (LUBE_CAT.test(p.category ?? '') || /\b(oil|grease|lubricant|iso ?vg|ep ?[0-2])\b/i.test(p.description))).toArray()), [], [] as Part[])
}
const partLabel = (p: Part) => (p.partNumber && p.description ? `${p.partNumber} — ${p.description}` : p.partNumber || p.description)

/** Lubrication points on a machine page. */
export function LubeSection({ machineId }: { machineId: string }) {
  const points = useLiveQuery(() => db.lube.where('machineId').equals(machineId).sortBy('createdAt'), [machineId], [] as LubePoint[])
  const parts = useLiveQuery(async () => {
    const ids = [...new Set(points.map((p) => p.partId).filter((x): x is string => !!x))]
    return new Map((await db.parts.bulkGet(ids)).filter((p): p is Part => !!p).map((p) => [p.id, p]))
  }, [points], new Map<string, Part>())
  const [editing, setEditing] = useState<LubePoint | 'new'>()
  return (
    <section className="lube-section">
      <div className="select-bar">
        <h2 className="section-title flush">Lubrication{points.length ? ` (${points.length})` : ''}</h2>
        <button className="link" onClick={() => setEditing('new')}><Icon name="plus" size={16} /> Add point</button>
      </div>
      {points.length === 0 && <p className="muted small pad">Where it takes oil or grease, which one, how much and how often.</p>}
      <ul className="list">
        {points.map((l) => {
          const part = l.partId ? parts.get(l.partId) : undefined
          return (
            <li key={l.id} className="card lube-card">
              <button className="lube-main" onClick={() => setEditing(l)} aria-label={`Edit ${l.point || 'lube point'}`}>
                <div className="row-title">{l.point || <span className="muted">Lube point</span>}</div>
                <div className="lube-what"><Icon name="drop" size={15} /> {l.lubricant || <span className="muted">No lubricant set</span>}</div>
                {(l.amount || l.interval) && <div className="row-meta">{l.amount && <span>{l.amount}</span>}{l.interval && <span>{l.interval}</span>}</div>}
                {l.notes && <div className="muted small">{l.notes}</div>}
              </button>
              {part && <button className="link small lube-part" onClick={() => go(`/part/${part.id}`)}>In stock: {part.partNumber || part.description} · {part.quantity} {part.uom} ›</button>}
            </li>
          )
        })}
      </ul>
      {editing && <LubeSheet machineId={machineId} point={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </section>
  )
}

function LubeSheet({ machineId, point, onClose }: { machineId: string; point?: LubePoint; onClose: () => void }) {
  const [l, setL] = useState<LubePoint>(point ?? { machineId, point: '', lubricant: '', amount: '', interval: '', notes: '', createdAt: Date.now() })
  const set = <K extends keyof LubePoint>(k: K, v: LubePoint[K]) => setL((x) => ({ ...x, [k]: v }))
  const lubeParts = useLubeParts()
  const used = useLiveQuery(async () => [...new Set((await db.lube.toArray()).map((x) => x.lubricant.trim()).filter(Boolean))].sort(), [], [] as string[])
  const suggestions = [...new Set([...used, ...lubeParts.map(partLabel)])]
  const save = async () => {
    const lubricant = l.lubricant.trim()
    // Link to a stocked part when the text names one (picked from the list, or its part #).
    const hit = lubeParts.find((p) => partLabel(p) === lubricant) ?? lubeParts.find((p) => p.partNumber && p.partNumber.toLowerCase() === lubricant.toLowerCase())
    const clean = { ...l, point: l.point.trim(), lubricant, amount: l.amount.trim(), interval: l.interval.trim(), notes: l.notes.trim(), partId: hit?.id ?? (lubricant === point?.lubricant ? point?.partId : undefined) }
    await db.lube.put(clean)
    onClose()
  }
  const remove = async () => {
    if (!point?.id) return
    await db.lube.delete(point.id)
    onClose()
    toast('Lube point deleted', { label: 'Undo', run: () => db.lube.put(point) }, 7000)
  }
  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Lube point" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet-card form" onSubmit={(e) => { e.preventDefault(); save() }}>
        <h2>{point ? 'Lube point' : 'New lube point'}</h2>
        <label>Where<input value={l.point} onChange={(e) => set('point', e.target.value)} placeholder="Gearbox, drive-end bearing…" autoFocus={!point} /></label>
        <label>Oil or grease
          <input value={l.lubricant} onChange={(e) => set('lubricant', e.target.value)} placeholder="e.g. Mobil SHC 630, EP2 grease" list="lube-list" />
          <datalist id="lube-list">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
          <span className="hint">Pick a stocked part from the list to link it.</span>
        </label>
        <div className="two">
          <label>Amount<input value={l.amount} onChange={(e) => set('amount', e.target.value)} placeholder="2 pumps, to level" /></label>
          <label>How often<input value={l.interval} onChange={(e) => set('interval', e.target.value)} placeholder="Weekly, 2,000 h" /></label>
        </div>
        <label>Notes<input value={l.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Fill plug on top, drain at bottom" /></label>
        <div className="row-btns">
          {point && <button type="button" className="btn" onClick={remove}><Icon name="trash" size={18} /> Delete</button>}
          <button type="submit" className="btn primary">Save</button>
        </div>
      </form>
    </div>
  )
}
