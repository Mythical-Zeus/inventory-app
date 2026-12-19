import { ping } from '../lib/feedback'
import { useState } from 'react'
import { savePart, withReason, type Part } from '../lib/db'
import { toast } from '../lib/toast'

/** Type what's on the shelf for one part, from a swipe on the Parts list. */
export function QuickCount({ part, onClose }: { part: Part; onClose: () => void }) {
  const [value, setValue] = useState('')
  const n = Number(value)
  const ok = value.trim() !== '' && Number.isFinite(n) && n >= 0
  const save = async (n: number) => {
    const before = part.quantity
    await withReason('Counted', () => savePart({ ...part, quantity: n }))
    ping(n === before ? 'ok' : 'warn')
    toast(n === before ? `${part.partNumber || 'Part'}: matches ${n}` : `${part.partNumber || 'Part'}: ${before} → ${n}`, { label: 'Undo', run: () => withReason('Undo count', () => savePart({ ...part, quantity: before })) })
    onClose()
  }
  return (
    <div className="sheet-modal" role="dialog" aria-label="Count part" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet-card form" onSubmit={(e) => { e.preventDefault(); if (ok) save(n) }}>
        <h2 className="truncate">{part.description || part.partNumber}</h2>
        <p className="muted small">{[part.partNumber, part.location].filter(Boolean).join(' · ')} · on record {part.quantity} {part.uom}</p>
        <input className="quick-count-input" type="number" inputMode="decimal" min="0" step="any" autoFocus placeholder="How many are there?" aria-label="Counted quantity" value={value} onChange={(e) => setValue(e.target.value)} />
        <button type="submit" className="btn primary wide" disabled={!ok}>Save count</button>
        <button type="button" className="btn ghost wide" onClick={() => save(part.quantity)}>Matches {part.quantity}</button>
        <button type="button" className="btn ghost wide" onClick={onClose}>Cancel</button>
      </form>
    </div>
  )
}
