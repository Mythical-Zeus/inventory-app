import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db, type Part } from '../lib/db'
import { canReplace, clearReplacedBy, replacementOf, setReplacedBy } from '../lib/replaced'
import { go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'
import { PartPicker } from './Pickers'
import { Icon } from './Thumb'

/** Follows the "replaced by" chain from this part. Undefined while loading, null when there is none. */
function useReplacement(part: Part) {
  return useLiveQuery(async () => {
    if (!part.replacedBy) return null
    const byId = new Map<string, Part>()
    let next: string | undefined = part.replacedBy
    for (let i = 0; next && i < 10 && !byId.has(next); i++) {
      const p: Part | undefined = await db.parts.get(next)
      if (!p) break
      byId.set(p.id, p)
      next = p.replacedBy
    }
    return replacementOf(part, byId) ?? null
  }, [part.id, part.replacedBy])
}

/** On an old part: "Replaced by …" with a button to the part to use now. On a new one: the numbers it replaced. */
export function ReplacedBanner({ part }: { part: Part }) {
  const settings = useSettings()
  const r = useReplacement(part)
  const olds = useLiveQuery(() => db.parts.filter((p) => p.replacedBy === part.id).toArray(), [part.id])
  return (
    <>
      {r && (
        <button className="card replaced-card" onClick={() => go(`/part/${r.id}`)}>
          <Icon name="swap" size={22} />
          <span className="replaced-text">
            <span className="muted small">Replaced by</span>
            <strong>{r.partNumber || r.description}</strong>
            <span className="small">{r.quantity} {r.uom} on hand · {cageName(settings, r.cage)}{r.location ? ` · ${r.location}` : ''}</span>
          </span>
          <Icon name="chevron" />
        </button>
      )}
      {!!olds?.length && (
        <div className="alts replaces-line">
          <span className="muted small">Replaces</span>
          {olds.map((o) => <button key={o.id} className="alt-chip" onClick={() => go(`/part/${o.id}`)}>{o.partNumber || o.description}</button>)}
        </div>
      )}
    </>
  )
}

/** "Replaced by…": pick the new part, then confirm what else to do with the old one. */
export function ReplaceControl({ part, compact }: { part: Part; compact?: boolean }) {
  const [picking, setPicking] = useState(false)
  const [target, setTarget] = useState<Part>()
  const [obsolete, setObsolete] = useState(true)
  const [addAlt, setAddAlt] = useState(true)
  const r = useReplacement(part)
  const all = useLiveQuery(() => (picking ? db.parts.toArray() : []), [picking])
  // Parts it can't be replaced by: itself, and any part already (through a chain) replaced by it.
  const blocked = useMemo(() => {
    const byId = new Map((all ?? []).map((x) => [x.id, x]))
    return new Set((all ?? []).filter((p) => !canReplace(part.id, p.id, byId)).map((p) => p.id))
  }, [all, part.id])
  return (
    <>
      {r ? (
        <div className="replace-row">
          <span className="muted small">Replaced by <strong>{r.partNumber || r.description}</strong></span>
          <button className="link" onClick={() => setPicking(true)}>Change</button>
          <button className="link" onClick={async () => { await clearReplacedBy(part.id); toast('Link removed') }}>Remove</button>
        </div>
      ) : (
        <button className={compact ? 'link replace-link' : 'btn small'} onClick={() => setPicking(true)}>
          <Icon name="swap" size={16} /> Replaced by…
        </button>
      )}
      {picking && (
        <PartPicker single title={`What replaced ${part.partNumber || 'this part'}?`} already={blocked} alreadyText="Can't replace it" onClose={() => setPicking(false)}
          onDone={async ([id]) => { setPicking(false); setTarget(await db.parts.get(id)) }} />
      )}
      {target && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Replaced by" onClick={(e) => e.target === e.currentTarget && setTarget(undefined)}>
          <div className="sheet-card form">
            <h2>Replaced by {target.partNumber || target.description}</h2>
            <p className="muted small">Opening or scanning {part.partNumber || 'the old part'} will point to {target.partNumber || 'the new part'}.</p>
            <label className="check-line"><input type="checkbox" checked={obsolete} onChange={(e) => setObsolete(e.target.checked)} /> Mark {part.partNumber || 'the old part'} obsolete (left out of counts)</label>
            {!!part.partNumber.trim() && <label className="check-line"><input type="checkbox" checked={addAlt} onChange={(e) => setAddAlt(e.target.checked)} /> Add {part.partNumber} to {target.partNumber || 'the new part'}’s “Also known as”, so searching the old number finds it</label>}
            <div className="row-btns">
              <button className="btn" onClick={() => setTarget(undefined)}>Cancel</button>
              <button className="btn primary" onClick={async () => {
                try {
                  await setReplacedBy(part.id, target.id, { obsolete, addAlt })
                  toast(`Now points to ${target.partNumber || 'the new part'}`)
                } catch (e) { toast((e as Error).message) }
                setTarget(undefined)
              }}>Save</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
