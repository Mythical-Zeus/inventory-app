import { useRef, useState } from 'react'
import { Icon } from './Thumb'
import { db, isActive, recordCount, startRun, type Cage } from '../lib/db'
import { prep } from '../lib/image'
import { readBoxes } from '../lib/ocr'
import { readSheet, readNumber, type SheetRow } from '../lib/sheetRead'
import { go } from '../lib/router'
import { toast } from '../lib/toast'

interface Row extends SheetRow { text: string; use: boolean }

/** Grayscale, contrast-stretched page, long side ~2400 px: enough for printed part numbers and most handwriting. */
async function pageCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const scale = Math.min(1.5, 2400 / Math.max(bmp.width, bmp.height))
    const w = bmp.width * scale, h = bmp.height * scale
    return prep(w, h, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h) })
  } finally {
    bmp.close()
  }
}

/** Reads photos of a filled-in paper count sheet back into the cage's count. Every row is shown for checking first. */
export function SheetRead({ cage, name, onClose }: { cage: Cage; name: string; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [pages, setPages] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  const pick = async (file?: File) => {
    if (input.current) input.current.value = ''
    if (!file) return
    setBusy(true)
    setErr('')
    try {
      const parts = (await db.parts.where('cage').equals(cage).toArray()).filter(isActive)
      const { rows: got, header } = readSheet(await readBoxes(await pageCanvas(file)), parts)
      if (!got.length) {
        setErr("Couldn't find any part numbers in that photo. Take it straight on, in good light, with the whole page in view.")
        return
      }
      setRows((prev) => {
        const next = [...prev]
        for (const g of got) {
          const i = next.findIndex((r) => r.part.id === g.part.id)
          const row: Row = { ...g, text: g.value !== undefined ? String(g.value) : g.raw ?? '', use: g.value !== undefined }
          if (i < 0) next.push(row)
          else if (g.value !== undefined && next[i].value === undefined) next[i] = row
        }
        return next
      })
      setPages((n) => n + 1)
      if (!header) setErr('The "Counted" heading wasn’t found, so the right side of the page was read. Check the numbers.')
    } catch {
      setErr("Couldn't read that photo. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const edit = (i: number, text: string) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, text, value: readNumber(text), use: readNumber(text) !== undefined } : r)))
  const toggle = (i: number) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, use: !r.use } : r)))

  const ready = rows.filter((r) => r.use && r.value !== undefined)
  const blank = rows.filter((r) => r.value === undefined).length

  const save = async () => {
    setSaving(true)
    try {
      const run = await startRun(cage)
      for (const r of ready) {
        const fresh = await db.parts.get(r.part.id)
        if (fresh) await recordCount(run.id, fresh, r.value!)
      }
      toast(`${ready.length.toLocaleString()} count${ready.length === 1 ? '' : 's'} added to ${name}`)
      onClose()
      go(`/count/${run.id}`)
    } catch {
      toast("Couldn't save the counts")
      setSaving(false)
    }
  }

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Read a filled sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card sheet-read scroll">
        <h2>Read a filled sheet</h2>
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} aria-label="Photo of the filled sheet" />
        {!rows.length && !busy && (
          <p className="muted small">Photograph each page of the paper count sheet for {name} once it’s filled in: flat, straight on, whole page in view. Clear, separate digits read best. You check every number before anything is saved.</p>
        )}
        {busy && <div className="fill-busy"><div className="spinner" /><span>Reading page…</span></div>}
        {err && <p className="off-text small">{err}</p>}
        {rows.length > 0 && (
          <>
            <p className="small" aria-live="polite">
              {pages} page{pages === 1 ? '' : 's'} · {rows.length.toLocaleString()} part{rows.length === 1 ? '' : 's'} found · {ready.length.toLocaleString()} to save
              {blank > 0 && <> · {blank.toLocaleString()} blank</>}
            </p>
            <ul className="sheet-read-list">
              {rows.map((r, i) => (
                <li key={r.part.id} className={r.value === undefined ? 'blank' : ''}>
                  <input type="checkbox" checked={r.use} disabled={r.value === undefined} onChange={() => toggle(i)} aria-label={`Save ${r.part.partNumber}`} />
                  <div className="row-main">
                    <div className="row-title">{r.part.partNumber}</div>
                    <div className="row-sub">{r.part.description || r.part.location}</div>
                  </div>
                  <input className="input sheet-read-num" inputMode="decimal" value={r.text} placeholder="—" onChange={(e) => edit(i, e.target.value)} aria-label={`Counted for ${r.part.partNumber}`} />
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="row-btns">
          <button className="btn" disabled={busy || saving} onClick={() => input.current?.click()}><Icon name="camera" size={18} /> {pages ? 'Add page' : 'Take photo'}</button>
          <button className="btn primary" disabled={!ready.length || busy || saving} onClick={save}>Save {ready.length || ''}</button>
        </div>
      </div>
    </div>
  )
}
