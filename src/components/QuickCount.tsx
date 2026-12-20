import { ping } from '../lib/feedback'
import { useState } from 'react'
import { savePart, withReason, type Part } from '../lib/db'
import { toast } from '../lib/toast'
import { BoxSheet } from './BoxSheet'
import { Icon } from './Thumb'

/** Type what's on the shelf for one part, from a swipe on the Parts list. */
export function QuickCount({ part, onClose }: { part: Part; onClose: () => void }) {
  const [value, setValue] = useState('')
  const [boxes, setBoxes] = useState(false)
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
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Count part" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet-card form" onSubmit={(e) => { e.preventDefault(); if (ok) save(n) }}>
        <h2 className="truncate">{part.description || part.partNumber}</h2>
        <p className="muted small">{[part.partNumber, part.location].filter(Boolean).join(' · ')} · on record {part.quantity} {part.uom}</p>
        <input className="quick-count-input" type="number" inputMode="decimal" min="0" step="any" autoFocus placeholder="How many are there?" aria-label="Counted quantity" value={value} onChange={(e) => setValue(e.target.value)} />
        <button type="button" className="btn ghost wide" onClick={() => setBoxes(true)}><Icon name="box" size={18} /> By the box, a reel or a photo…</button>
        <button type="submit" className="btn primary wide" disabled={!ok}>Save count</button>
        <button type="button" className="btn ghost wide" onClick={() => save(part.quantity)}>Matches {part.quantity}</button>
        <button type="button" className="btn ghost wide" onClick={onClose}>Cancel</button>
      </form>
      {boxes && <BoxSheet part={part} onClose={() => setBoxes(false)} onCount={(n) => { setValue(String(n)); setBoxes(false) }} />}
    </div>
  )
}
