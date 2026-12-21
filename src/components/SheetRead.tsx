import { useRef, useState } from 'react'
import { Icon } from './Thumb'
import { db, isActive, recordCount, startRun, type Cage } from '../lib/db'
import { prep } from '../lib/image'
import { inkOnly, readBoxes, readDigits } from '../lib/ocr'
import { readSheet, readNumber, sheetCode, type SheetRow } from '../lib/sheetRead'
import { getSheet } from '../lib/countSheet'
import { forgetSamples, learnSamples, loadSamples, suggestDigit, type DigitSample } from '../lib/handwriting'
import { useLiveQuery } from 'dexie-react-hooks'
import { go } from '../lib/router'
import { toast } from '../lib/toast'

interface Row extends SheetRow {
  text: string
  use: boolean
  crop?: string
  /** One digit picture per box with ink, (for learning the handwriting). */
  feats?: (number[] | undefined)[]
  /** Some '?' boxes were filled from the user's own handwriting samples: a suggestion, left unticked. */
  suggested?: boolean
}

/** A small picture of a row's boxes, shown beside the number read, to check it against the handwriting. */
function cropOf(page: HTMLCanvasElement, b: { x0: number; y0: number; x1: number; y1: number }): string {
  const px = (b.x1 - b.x0) * 0.06, py = (b.y1 - b.y0) * 0.15
  const x0 = Math.max(0, b.x0 - px), y0 = Math.max(0, b.y0 - py), w = Math.min(page.width, b.x1 + px) - x0, h = Math.min(page.height, b.y1 + py) - y0
  if (w < 4 || h < 4) return ''
  const c = document.createElement('canvas'), k = 56 / h
  c.width = Math.round(w * k); c.height = 56
  c.getContext('2d')!.drawImage(page, x0, y0, w, h, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.7)
}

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
  const [busy, setBusy] = useState('')
  const [seen, setSeen] = useState<{ pages: number; got: number[] }>()
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const learned = useLiveQuery(async () => (await loadSamples()).length, [])

  const pick = async (file?: File) => {
    if (input.current) input.current.value = ''
    if (!file) return
    setBusy('Reading page…')
    setErr('')
    try {
      const parts = (await db.parts.where('cage').equals(cage).toArray()).filter(isActive)
      const page = await pageCanvas(file)
      const lines = await readBoxes(page)
      const code = sheetCode(lines)
      const rec = code ? await getSheet(code.id) : undefined
      const read = readSheet(lines, parts, rec?.cage === cage ? rec : undefined)
      const got: (SheetRow & Pick<Row, 'crop' | 'feats' | 'suggested'>)[] = read.rows
      if (!got.length) {
        setErr("Couldn't find any part numbers in that photo. Take it straight on, in good light, with the whole page in view.")
        return
      }
      // Each row's boxes read again on their own, digits only: much better for handwriting.
      const boxed = got.filter((r) => r.box)
      if (boxed.length) {
        const ink = inkOnly(page)
        const feats: (number[] | undefined)[][] = []
        const [texts, samples] = await Promise.all([readDigits(ink, boxed.map((r) => r.box!), (n) => setBusy(`Reading counts ${n + 1} of ${boxed.length}…`), feats), loadSamples()])
        if (localStorage.getItem('inv.debugSheet')) Object.assign(window, { __sheet: { ink: ink.toDataURL('image/png'), rects: boxed.map((r) => r.box), texts } })
        boxed.forEach((r, i) => {
          ;(r as Row).crop = cropOf(page, r.box!) || undefined
          const t = texts[i]
          const f = feats[i] ?? []
          if (f.length === t.length) r.feats = f
          // A box that had ink but didn't read: the whole-page read fills it if it saw a number of that length.
          let fill = t.includes('?') && r.raw && /^\d+$/.test(r.raw) && r.raw.length === t.length && [...t].every((ch, k) => ch === '?' || ch === r.raw![k]) ? r.raw : t
          // Still unread: offer the digit the user's own corrected samples agree on (left unticked to check).
          if (fill.includes('?') && f.length === fill.length) {
            const s = [...fill].map((ch, k) => (ch === '?' && f[k] ? suggestDigit(f[k]!, samples) ?? '?' : ch)).join('')
            if (!s.includes('?')) { fill = s; r.suggested = true }
          }
          const v = fill.includes('?') ? undefined : readNumber(fill)
          if (v !== undefined) { r.value = v; r.raw = fill } else if (!fill) { delete r.value; delete r.raw } else { delete r.value; r.raw = fill }
        })
      }
      setRows((prev) => {
        const next = [...prev]
        for (const g of got) {
          const i = next.findIndex((r) => r.part.id === g.part.id)
          const row: Row = { ...g, text: g.value !== undefined ? String(g.value) : g.raw ?? '', use: g.value !== undefined && !g.suggested }
          if (i < 0) next.push(row)
          // A better photo of the same page fills what was blank, and replaces what was only a suggestion.
          else if (g.value !== undefined && (next[i].value === undefined || (next[i].suggested && !g.suggested))) next[i] = row
        }
        return next
      })
      setPages((n) => n + 1)
      if (read.sheet?.known) setSeen((s) => ({ pages: read.sheet!.pages, got: [...new Set([...(s?.got ?? []), read.sheet!.page])].sort((a, b) => a - b) }))
      const notes: string[] = []
      const unsure = got.filter((r) => r.raw?.includes('?')).length
      const sug = got.filter((r) => r.suggested).length
      if (sug) notes.push(`${sug} count${sug === 1 ? ' was' : 's were'} filled from your handwriting (marked “suggested”, not ticked): check and tick ${sug === 1 ? 'it' : 'them'}.`)
      if (unsure) notes.push(`${unsure} count${unsure === 1 ? '' : 's'} had a digit that couldn’t be read (shown as ?): type ${unsure === 1 ? 'it' : 'them'} in.`)
      if (!read.header) notes.push('The "Counted" heading wasn’t found, so the right side of the page was read. Check the numbers.')
      if (rec && rec.cage !== cage) notes.push('This sheet was printed for another cage: only parts of this cage whose Part # read are listed.')
      else if (read.sheet && !read.sheet.known) notes.push('This sheet was printed on another phone (or long ago), so only rows whose Part # read are listed.')
      if (read.lost) notes.push(`${read.lost} row${read.lost === 1 ? '' : 's'} on this page couldn’t be placed: type ${read.lost === 1 ? 'it' : 'them'} in on the count screen.`)
      setErr(notes.join(' '))
    } catch {
      setErr("Couldn't read that photo. Try again.")
    } finally {
      setBusy('')
    }
  }

  const edit = (i: number, text: string) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, text, value: readNumber(text), use: readNumber(text) !== undefined, suggested: false } : r)))
  const toggle = (i: number) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, use: !r.use, suggested: r.use ? r.suggested : false } : r)))

  const ready = rows.filter((r) => r.use && r.value !== undefined)
  const blank = rows.filter((r) => r.value === undefined && !r.raw).length

  const save = async () => {
    setSaving(true)
    try {
      const run = await startRun(cage)
      for (const r of ready) {
        const fresh = await db.parts.get(r.part.id)
        if (fresh) await recordCount(run.id, fresh, r.value!)
      }
      // Learn the handwriting from what was saved: one digit per box, and the user saw every number.
      const now = Date.now()
      const learn: DigitSample[] = []
      for (const r of ready) {
        if (!r.feats || !/^\d+$/.test(r.text) || r.text.length !== r.feats.length) continue
        r.feats.forEach((f, k) => { if (f) learn.push({ d: r.text[k], f, at: now }) })
      }
      try { await learnSamples(learn) } catch { /* learning is a bonus: never block the save */ }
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
          <p className="muted small">Photograph each page of the paper count sheet for {name} once it’s filled in: flat, straight on, whole page in view. Write one digit per box. Sheets printed from this phone read best. You check every number before anything is saved.</p>
        )}
        {!rows.length && !busy && !!learned && (
          <p className="muted small">Learned from your corrections: {learned} handwritten digit{learned === 1 ? '' : 's'}, used to suggest boxes OCR can’t read. <button className="link inline" onClick={async () => { await forgetSamples(); toast('Handwriting samples forgotten') }}>Forget them</button></p>
        )}
        {busy && <div className="fill-busy"><div className="spinner" /><span>{busy}</span></div>}
        {err && <p className="off-text small">{err}</p>}
        {rows.length > 0 && (
          <>
            <p className="small" aria-live="polite">
              {pages} page{pages === 1 ? '' : 's'} · {rows.length.toLocaleString()} part{rows.length === 1 ? '' : 's'} found · {ready.length.toLocaleString()} to save
              {blank > 0 && <> · {blank.toLocaleString()} blank</>}
            </p>
            {seen && seen.pages > 1 && (
              <p className="small sheet-pages">{seen.got.length === seen.pages ? `All ${seen.pages} pages read` : `Pages read: ${seen.got.join(', ')} of ${seen.pages} · still to photograph: ${Array.from({ length: seen.pages }, (_, i) => i + 1).filter((n) => !seen.got.includes(n)).join(', ')}`}</p>
            )}
            <ul className="sheet-read-list">
              {rows.map((r, i) => (
                <li key={r.part.id} className={r.value === undefined ? 'blank' : ''}>
                  <input type="checkbox" checked={r.use} disabled={r.value === undefined} onChange={() => toggle(i)} aria-label={`Save ${r.part.partNumber}`} />
                  <div className="row-main">
                    <div className="row-title">{r.part.partNumber}{r.suggested && <span className="suggest-tag">suggested</span>}</div>
                    <div className="row-sub">{r.part.description || r.part.location}</div>
                    {r.crop && <img className="sheet-read-crop" src={r.crop} alt={`Handwriting for ${r.part.partNumber}`} />}
                  </div>
                  <input className="input sheet-read-num" inputMode="decimal" value={r.text} placeholder="—" onChange={(e) => edit(i, e.target.value)} aria-label={`Counted for ${r.part.partNumber}`} />
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="row-btns">
          <button className="btn" disabled={!!busy || saving} onClick={() => input.current?.click()}><Icon name="camera" size={18} /> {pages ? 'Add page' : 'Take photo'}</button>
          <button className="btn primary" disabled={!ready.length || !!busy || saving} onClick={save}>Save {ready.length || ''}</button>
        </div>
      </div>
    </div>
  )
}
