import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, type Part } from '../lib/db'
import type { FillResult } from '../lib/labelFill'
import { matchParts } from '../lib/ocr'
import { go } from '../lib/router'
import { Icon } from './Thumb'

type Key = 'partNumber' | 'mfrPartNumber' | 'manufacturer' | 'description' | 'notes'

/** Review what was read off a label before it goes into the form. Nothing already typed is replaced unless ticked. */
export function FillSheet({ result, part, canUsePhoto, onApply, onClose }: {
  result: FillResult
  part: Part
  canUsePhoto: boolean
  onApply: (patch: Partial<Part>, usePhoto: boolean) => void
  onClose: () => void
}) {
  const top = result.numbers[0]?.value ?? ''
  const upcNote = result.upc ? `UPC ${result.upc}` : ''
  const init: Record<Key, string> = {
    partNumber: top,
    mfrPartNumber: top,
    manufacturer: result.manufacturer ?? '',
    description: result.description ?? '',
    notes: upcNote && !part.notes.includes(upcNote) ? [part.notes, upcNote].filter(Boolean).join('\n') : '',
  }
  const [vals, setVals] = useState(init)
  const [use, setUse] = useState<Record<Key, boolean>>(() => ({
    partNumber: !!init.partNumber && !part.partNumber.trim(),
    mfrPartNumber: !!init.mfrPartNumber && !part.mfrPartNumber.trim(),
    manufacturer: !!init.manufacturer && !part.manufacturer.trim(),
    description: !!init.description && !part.description.trim(),
    notes: !!init.notes,
  }))
  const [usePhoto, setUsePhoto] = useState(canUsePhoto)

  const already = useLiveQuery(async () => {
    if (!result.numbers.length) return []
    const all = await db.parts.toArray()
    return matchParts(all.filter((p) => p.id !== part.id), result.numbers.map((n) => n.value)).filter((m) => m.score >= 85).slice(0, 3)
  }, [result])

  const setVal = (k: Key, v: string) => { setVals({ ...vals, [k]: v }); setUse({ ...use, [k]: !!v.trim() }) }
  const count = (Object.keys(use) as Key[]).filter((k) => use[k] && vals[k].trim()).length
  const nothing = !result.numbers.length && !result.manufacturer && !result.description && !result.upc

  const apply = () => {
    const patch: Partial<Part> = {}
    for (const k of Object.keys(use) as Key[]) if (use[k] && vals[k].trim()) patch[k] = vals[k].trim()
    // Keep everything it read, so a search for anything on the label finds this part.
    if (result.lines.length) patch.labelText = result.lines.join('\n')
    onApply(patch, usePhoto)
  }

  const row = (k: Key, label: string, current: string, opts?: { chips?: boolean; area?: boolean }) => (
    <div className={`fill-row ${use[k] ? 'on' : ''}`}>
      <button type="button" className="fill-check" role="checkbox" aria-checked={use[k]} aria-label={`Use ${label}`} onClick={() => setUse({ ...use, [k]: !use[k] })}>
        {use[k] && <Icon name="check" size={18} />}
      </button>
      <label>{label}
        {opts?.area
          ? <textarea rows={2} value={vals[k]} onChange={(e) => setVal(k, e.target.value)} />
          : <input value={vals[k]} onChange={(e) => setVal(k, e.target.value)} autoCapitalize={opts?.chips ? 'characters' : undefined} spellCheck={false} />}
        {current.trim() && <span className="hint">Now: {current}{use[k] ? ' (will be replaced)' : ''}</span>}
        {opts?.chips && result.numbers.length > 1 && (
          <span className="fill-chips">
            {result.numbers.map((n) => (
              <button type="button" key={n.value} className={`chip small ${vals[k] === n.value ? 'on' : ''}`} onClick={() => setVal(k, n.value)}>
                {n.value}{n.why === 'barcode' && ' ▮'}
              </button>
            ))}
          </span>
        )}
      </label>
    </div>
  )

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Fill from photo" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card scroll form fill-sheet">
        <h2>From the photo</h2>
        {nothing ? (
          <p className="muted">Couldn’t pick out a part number, brand or description. Try closer to the label, straight on, with less glare. You can still tap a line below to use it.</p>
        ) : (
          <p className="muted small">Ticked fields go into the form. Check them, then save as usual. ▮ = read from a barcode (exact).</p>
        )}

        {already && already.length > 0 && (
          <div className="warn static fill-already">
            <strong>Already in the app?</strong>
            {already.map(({ part: p }) => (
              <button type="button" key={p.id} className="link-btn" onClick={() => go(`/part/${p.id}`)}>{p.partNumber} · {p.description || p.location} →</button>
            ))}
          </div>
        )}

        {row('partNumber', 'Part number', part.partNumber, { chips: true })}
        {row('mfrPartNumber', 'Mfr part #', part.mfrPartNumber, { chips: true })}
        {row('manufacturer', 'Manufacturer', part.manufacturer)}
        {row('description', 'Description', part.description)}
        {upcNote && row('notes', 'Notes (barcode number)', part.notes, { area: true })}

        {(
          <div className="toggle-row inline">
            <div><strong>Use as the part’s photo</strong></div>
            <button type="button" className={`switch ${usePhoto ? 'on' : ''}`} role="switch" aria-checked={usePhoto} aria-label="Use as the part's photo" onClick={() => setUsePhoto(!usePhoto)}><span /></button>
          </div>
        )}

        {result.lines.length > 0 && (
          <details className="fill-lines" open={nothing}>
            <summary>Text it read ({result.lines.length} lines) · tap a line to add it to the description</summary>
            <div className="fill-chips">
              {result.lines.map((l, i) => (
                <button type="button" key={i} className="chip small" onClick={() => setVal('description', [vals.description, l].filter(Boolean).join(' '))}>{l}</button>
              ))}
            </div>
          </details>
        )}

        <button type="button" className="btn primary wide" onClick={apply} disabled={!count && !usePhoto && !result.lines.length}>
          {count ? `Fill ${count} field${count === 1 ? '' : 's'}` : usePhoto ? 'Use photo only' : result.lines.length ? 'Keep label text only' : 'Nothing ticked'}
        </button>
        <button type="button" className="btn ghost wide" onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}
