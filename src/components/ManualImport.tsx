import { useEffect, useRef, useState } from 'react'
import { db } from '../lib/db'
import { linkParts } from '../lib/machines'
import { matchManual, itemsToLines, type ManualResult } from '../lib/manual'
import { go } from '../lib/router'
import { toast } from '../lib/toast'
import { Icon } from './Thumb'

/** Reads the text out of a PDF, page by page. pdf.js (~1.8 MB) is only fetched the first time. */
async function pdfLines(file: File, onPage: (n: number, of: number) => void): Promise<string[][]> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  const pages: string[][] = []
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      onPage(i, doc.numPages)
      const page = await doc.getPage(i)
      const tc = await page.getTextContent()
      pages.push(itemsToLines(tc.items as { str: string; hasEOL?: boolean; transform?: number[] }[]))
      page.cleanup()
    }
  } finally { await task.destroy() }
  return pages
}

/** Pick a machine's manual (PDF): the parts list in it is matched against the parts you stock, and you tick which to add to the machine. */
export function ManualImport({ machineId, already, onClose }: { machineId: string; already: Set<string>; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [res, setRes] = useState<ManualResult & { file: string }>()
  const [pick, setPick] = useState<Set<string>>(new Set())
  const [showOthers, setShowOthers] = useState(false)

  useEffect(() => { input.current?.click() }, [])

  const read = async (file: File) => {
    setErr(''); setRes(undefined); setBusy('Opening…')
    try {
      const pages = await pdfLines(file, (n, of) => setBusy(`Reading page ${n} of ${of}…`))
      const parts = (await db.parts.toArray()).filter((p) => !p.obsolete)
      const r = matchManual(pages, parts)
      if (!r.words) setErr('No text in this PDF: it is probably a scan (pictures of pages). Only PDFs with real text can be read.')
      setRes({ ...r, file: file.name })
      setPick(new Set(r.hits.filter((h) => !already.has(h.part.id)).map((h) => h.part.id)))
    } catch (e) {
      const m = (e as Error).message || String(e)
      setErr(/password/i.test(m) ? 'This PDF is password-protected.' : `Couldn't read that PDF (${m}).`)
    }
    setBusy('')
  }

  const toggle = (id: string) => setPick((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const add = async () => {
    const n = await linkParts(machineId, [...pick])
    toast(`Added ${n} part${n === 1 ? '' : 's'} from the manual`)
    onClose()
  }
  const fresh = res?.hits.filter((h) => !already.has(h.part.id)) ?? []
  const on = res?.hits.filter((h) => already.has(h.part.id)) ?? []

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Parts from a manual" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card scroll manual-sheet">
        <h2>Parts from a manual</h2>
        <input ref={input} type="file" accept="application/pdf,.pdf" hidden aria-label="Manual PDF" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(f) }} />
        {!res && !busy && !err && <p className="muted small">Pick the machine’s manual or parts list (a PDF). Part numbers in it are matched against the parts you stock, and you choose which to add to this machine.</p>}
        {busy && <div className="fill-busy"><div className="spinner" /><span>{busy}</span></div>}
        {err && <p className="off-text small">{err}</p>}
        {res && !busy && res.words > 0 && <>
          <p className="muted small">{res.file}: {res.hits.length ? `${res.hits.length} of your parts found` : 'none of your parts found'}{on.length ? ` (${on.length} already on this machine)` : ''}.</p>
          {fresh.length > 0 && <div className="manual-list">
            {fresh.map((h) => (
              <label key={h.part.id} className="manual-hit">
                <input type="checkbox" checked={pick.has(h.part.id)} onChange={() => toggle(h.part.id)} aria-label={`Add ${h.part.partNumber || h.part.description}`} />
                <span className="manual-text">
                  <strong>{h.part.partNumber || '(no part #)'}</strong> {h.part.description}
                  <span className="muted small manual-line">p. {h.page}: “{h.line.length > 90 ? h.line.slice(0, 90) + '…' : h.line}”</span>
                </span>
              </label>
            ))}
          </div>}
          {res.others.length > 0 && <>
            <button type="button" className="link-btn small" onClick={() => setShowOthers((v) => !v)} aria-expanded={showOthers}>
              {showOthers ? 'Hide' : 'Show'} {res.others.length} number{res.others.length === 1 ? '' : 's'} you don’t stock
            </button>
            {showOthers && <ul className="manual-others">
              {res.others.slice(0, 200).map((o) => (
                <li key={o.number + o.page}>
                  <span><strong>{o.number}</strong> <span className="muted small">p. {o.page}: {o.line.length > 70 ? o.line.slice(0, 70) + '…' : o.line}</span></span>
                  <button type="button" className="link-btn small" onClick={() => { onClose(); go(`/new?machine=${encodeURIComponent(machineId)}&pn=${encodeURIComponent(o.number)}`) }} aria-label={`New part ${o.number}`}>New part</button>
                </li>
              ))}
              {res.others.length > 200 && <li className="muted small">…and {res.others.length - 200} more</li>}
            </ul>}
          </>}
        </>}
        <div className="row-btns">
          <button type="button" className="btn" onClick={onClose}>{res && !fresh.length ? 'Close' : 'Cancel'}</button>
          {res && fresh.length > 0
            ? <button type="button" className="btn primary" disabled={!pick.size} onClick={add}>Add {pick.size}</button>
            : <button type="button" className="btn primary" disabled={!!busy} onClick={() => input.current?.click()}><Icon name="file" size={18} /> {res || err ? 'Pick another PDF' : 'Pick PDF'}</button>}
        </div>
      </div>
    </div>
  )
}
