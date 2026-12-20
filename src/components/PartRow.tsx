import type { Part } from '../lib/db'
import { go } from '../lib/router'
import { Thumb } from './Thumb'
import { useDesc } from '../lib/caseText'

/** One calm row: description on top, a grey line under it, the quantity on the right ("Out" in red at 0). */
export function PartRow({ part, sub, meta, standIn }: { part: Part; sub?: string; meta?: React.ReactNode; standIn?: boolean }) {
  const desc = useDesc()
  const grey = sub ?? ((part.description ? part.partNumber : part.manufacturer) || '—')
  return (
    <li>
      <button className="row" onClick={() => go(`/part/${part.id}`)}>
        {part.hasPhoto && <Thumb partId={part.id} hasPhoto />}
        <div className="row-main">
          <div className="row-title row-desc">{desc(part.description) || part.partNumber || <span className="muted">No description</span>}{part.replacedBy ? <span className="obs-tag">Replaced</span> : part.obsolete && <span className="obs-tag">Obsolete</span>}{standIn && <span className="obs-tag standin-tag">Use instead</span>}</div>
          <div className="row-sub">{grey}</div>
          {meta}
        </div>
        <div className={`row-qty ${part.quantity === 0 ? 'out' : ''}`}>
          <strong>{part.quantity}</strong>
          <span>{part.quantity === 0 ? 'Out' : part.uom}</span>
        </div>
      </button>
    </li>
  )
}
