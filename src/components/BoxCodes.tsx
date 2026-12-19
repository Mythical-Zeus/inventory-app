import { useState } from 'react'
import type { Part } from '../lib/db'
import { linkBarcode, unlinkBarcode } from '../lib/barcodes'
import { go, enc } from '../lib/router'
import { toast } from '../lib/toast'
import { Icon } from './Thumb'

/** The maker's barcodes linked to a part: scan one with the camera, type it, or use a scanner. */
export function BoxCodes({ part }: { part: Part }) {
  const [typed, setTyped] = useState('')
  const add = async () => {
    const why = await linkBarcode(part.id, typed)
    if (why) return toast(why)
    toast(`Box barcode ${typed.trim()} linked`)
    setTyped('')
  }
  return (
    <div className="box-codes">
      <div className="box-codes-head"><span className="muted">Box barcodes</span><span className="muted small">Scanning the box opens this part</span></div>
      {(part.barcodes ?? []).length > 0 && (
        <div className="alts">
          {part.barcodes!.map((c) => (
            <span key={c} className="alt-chip mono box-code">{c}
              <button className="x" onClick={async () => { await unlinkBarcode(part.id, c); toast(`Unlinked ${c}`, { label: 'Undo', run: () => linkBarcode(part.id, c) }) }} aria-label={`Unlink ${c}`}><Icon name="x" size={12} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="box-code-add">
        <button className="btn small" onClick={() => go(`/scan?link=${enc(part.id)}`)}><Icon name="scan" size={16} /> Scan box barcode</button>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); add() } }} placeholder="or type it" aria-label="Type a box barcode" inputMode="text" autoComplete="off" spellCheck={false} />
        {typed.trim() && <button className="btn small" onClick={add}>Add</button>}
      </div>
    </div>
  )
}
