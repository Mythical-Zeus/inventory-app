import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { CAGES, db, natural, savePart, withReason, type Cage, type Part } from '../lib/db'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'

/** Move one part to another cage / shelf. Undo puts it back. */
export function MoveSheet({ part, onClose }: { part: Part; onClose: () => void }) {
  const settings = useSettings()
  const [cage, setCage] = useState<Cage>(part.cage)
  const [loc, setLoc] = useState('')
  const data = useLiveQuery(async () => {
    const all = await db.parts.toArray()
    const inCage = [...new Set(all.filter((p) => p.cage === cage).map((p) => p.location.trim()).filter(Boolean))].sort(natural)
    // Shelves you've put things on lately, for one-tap moves while reorganising.
    const recent = [...new Set(all.filter((p) => p.cage === cage && p.location.trim()).sort((a, b) => b.updatedAt - a.updatedAt).map((p) => p.location.trim()))].slice(0, 6)
    return { inCage, recent }
  }, [cage])

  const move = async (to: string) => {
    const target = to.trim()
    if (!target && cage === part.cage) return
    const before = { cage: part.cage, location: part.location }
    await withReason('Moved', () => savePart({ ...part, cage, location: target }))
    onClose()
    toast(`Moved to ${cageName(settings, cage)} · ${target || 'no location'}`, { label: 'Undo', run: async () => { const cur = await db.parts.get(part.id); if (cur) await savePart({ ...cur, ...before }) } }, 7000)
  }

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Move part" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet-card form" onSubmit={(e) => { e.preventDefault(); move(loc) }}>
        <h2>Move {part.partNumber || 'part'}</h2>
        <p className="muted small">Now: {cageName(settings, part.cage)} · {part.location || 'no location'}</p>
        <div className="seg">
          {CAGES.map((c) => <button type="button" key={c} className={cage === c ? 'on' : ''} onClick={() => setCage(c)}>{cageName(settings, c)}</button>)}
        </div>
        <label>New location
          <input value={loc} onChange={(e) => setLoc(e.target.value)} list="move-locs" autoCapitalize="characters" autoCorrect="off" placeholder="e.g. B-04" autoFocus />
          <datalist id="move-locs">{data?.inCage.map((l) => <option key={l} value={l} />)}</datalist>
        </label>
        {!!data?.recent.length && (
          <div className="fill-chips">
            {data.recent.map((l) => <button type="button" key={l} className="chip small" onClick={() => move(l)}>{l}</button>)}
          </div>
        )}
        <button type="submit" className="btn primary wide" disabled={!loc.trim() && cage === part.cage}>Move</button>
        <button type="button" className="btn ghost wide" onClick={onClose}>Cancel</button>
      </form>
    </div>
  )
}
