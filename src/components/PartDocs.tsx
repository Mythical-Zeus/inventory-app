import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { db, type Part, type PartDoc } from '../lib/db'
import { fileSize, openMedia, shareMedia } from '../lib/machineMedia'
import { addPartDoc, putBackPartDoc, removePartDoc, renamePartDoc } from '../lib/partDocs'
import { toast } from '../lib/toast'
import { AskDocs } from './AskDocs'
import { Icon } from './Thumb'
import { isAudio, playNote, VoiceNoteRecorder } from './VoiceNote'

const asMedia = (d: PartDoc) => ({ machineId: '', kind: 'file' as const, name: d.name, blob: d.blob, type: d.type, size: d.size, createdAt: d.createdAt })

/** Datasheets and drawings kept with the part: open offline; words in PDFs are searchable. */
export function PartDocs({ part }: { part: Part }) {
  const docs = useLiveQuery(() => db.partDocs.where('partId').equals(part.id).sortBy('createdAt'), [part.id], [] as PartDoc[])
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState('')
  const [naming, setNaming] = useState<{ id: number; text: string }>()
  const saveName = async () => {
    if (!naming) return
    const old = await renamePartDoc(naming.id, naming.text)
    const id = naming.id
    setNaming(undefined)
    if (old) toast('Renamed', { label: 'Undo', run: () => { void db.partDocs.update(id, { name: old }) } }, 6000)
  }

  const add = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) {
      setBusy(`Adding ${f.name}…`)
      try {
        const r = await addPartDoc(part.id, f, (n, of, scan) => setBusy(`${scan ? 'Reading scanned' : 'Reading'} ${f.name}: page ${n} of ${of}…`))
        toast(r.failed ? `${f.name} added, but not read: the reader needs a connection the first time. Read it later from here.` : r.scanned ? (r.words ? `${f.name} added · read by OCR, its words are searchable` : `${f.name} added (its words couldn’t be read)`) : r.words ? `${f.name} added · its words are searchable` : `${f.name} added`)
      } catch (e) { toast(`Couldn’t add ${f.name}: ${(e as Error).message}`) }
    }
    setBusy('')
  }
  const remove = async (d: PartDoc) => {
    const gone = await removePartDoc(d.id!)
    if (gone) toast(`Removed ${d.name}`, { label: 'Undo', run: () => putBackPartDoc(gone) }, 7000)
  }

  return (
    <section className="part-docs" aria-label="Datasheets">
      <AskDocs docs={docs} />
      {docs.length > 0 && (
        <ul className="list calm">
          {docs.map((d) => (
            <li key={d.id} className="doc-row">
              {naming?.id === d.id ? (
                <form className="doc-name-form" onSubmit={(e) => { e.preventDefault(); void saveName() }}>
                  <input className="input" autoFocus value={naming?.text ?? ""} onChange={(e) => setNaming({ id: d.id!, text: e.target.value })} aria-label={`New name for ${d.name}`} />
                  <button type="submit" className="btn small primary" disabled={!naming?.text.trim()}>Save</button>
                  <button type="button" className="btn small" onClick={() => setNaming(undefined)}>Cancel</button>
                </form>
              ) : <>
              <button className="row simple" onClick={() => (isAudio(d) ? playNote(d) : openMedia(asMedia(d)))}>
                <Icon name={isAudio(d) ? 'speaker' : 'file'} />
                <div className="row-main">
                  <div className="row-title">{d.name}</div>
                  <div className="row-sub">{isAudio(d) ? 'Voice note · tap to play' : <>{(d.type.split('/')[1] ?? 'file').toUpperCase()} · {fileSize(d.size)}</>}{d.words ? (d.ocr ? ' · searchable (read by OCR)' : ' · searchable') : ''}</div>
                </div>
              </button>
              <button className="icon-btn small" onClick={async () => { if (!(await shareMedia(asMedia(d)))) toast("Can't share files on this device") }} aria-label={`Share ${d.name}`}><Icon name="share" size={18} /></button>
              <button className="icon-btn small" onClick={() => setNaming({ id: d.id!, text: d.name.replace(/\.[A-Za-z0-9]{1,5}$/, '') })} aria-label={`Rename ${d.name}`}><Icon name="edit" size={18} /></button>
              <button className="icon-btn small" onClick={() => remove(d)} aria-label={`Remove ${d.name}`}><Icon name="trash" size={18} /></button>
              </>}
            </li>
          ))}
        </ul>
      )}
      <button className="btn ghost wide docs-add" disabled={!!busy} onClick={() => input.current?.click()}>
        <Icon name="file" size={18} /> {busy || (docs.length ? 'Add another datasheet' : 'Add a datasheet (PDF)')}
      </button>
      <VoiceNoteRecorder part={part} />
      <input ref={input} type="file" multiple hidden accept="application/pdf,.pdf,image/*" aria-label="Datasheet file" onChange={(e) => { void add(e.target.files); e.target.value = '' }} />
    </section>
  )
}
