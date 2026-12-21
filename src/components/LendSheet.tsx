import { useRef, useState } from 'react'
import { lend, recentNames } from '../lib/borrow'
import { restoreSnapshot, snapshot, type Part } from '../lib/db'
import { toast } from '../lib/toast'

/** Lend: who took it and how many. */
export function LendSheet({ part, onClose }: { part: Part; onClose: () => void }) {
  const [who, setWho] = useState('')
  const [qty, setQty] = useState('1')
  const names = recentNames()
  const saving = useRef(false) // a double tap lends once
  const n = Number(qty)
  const ok = who.trim() && n > 0 && n <= Math.max(part.quantity, 0)
  const save = async () => {
    if (!ok || saving.current) return
    saving.current = true
    const snap = await snapshot([part.id])
    const took = await lend(part.id, who, n).catch(() => 0)
    onClose()
    if (!took) { toast('Not lent: none left on the shelf'); return }
    toast(`${took} lent to ${who.trim()}`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 7000)
  }
  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Lend part" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet-card form" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <h2>Lend {part.partNumber || 'this part'}</h2>
        <p className="muted small">Taken without a work order? It comes off the quantity now and shows who has it until it’s back or used.</p>
        <label>Who has it
          <input value={who} onChange={(e) => setWho(e.target.value)} list="lend-names" autoFocus autoComplete="off" />
          <datalist id="lend-names">{names.map((x) => <option key={x} value={x} />)}</datalist>
        </label>
        {names.length > 0 && <div className="fill-chips">{names.slice(0, 5).map((x) => <button type="button" key={x} className={`chip small ${who === x ? 'on' : ''}`} onClick={() => setWho(x)}>{x}</button>)}</div>}
        <label>How many (of {part.quantity})
          <input type="number" inputMode="decimal" min={0} step="any" max={part.quantity} value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <button type="submit" className="btn primary wide" disabled={!ok}>Lend</button>
        <button type="button" className="btn ghost wide" onClick={onClose}>Cancel</button>
      </form>
    </div>
  )
}
