import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { db, type MachineMedia as Media } from '../lib/db'
import { addMachineFile, addMachineLink, addMachinePhoto, fileSize, openMedia, removeMedia, shareMedia } from '../lib/machineMedia'
import { toast } from '../lib/toast'
import { dropFromTrash, putInTrash } from '../lib/trash'
import { Icon, useBlobUrl } from './Thumb'

const undoable = async (id: number, what: string) => {
  const m = await removeMedia(id)
  if (!m) return
  const tid = await putInTrash('media', `${what} · ${m.name}`, m, m.thumb ?? (m.kind === 'photo' ? m.blob : undefined))
  toast(`${what} removed`, { label: 'Undo', run: async () => { await db.machineMedia.put(m); await dropFromTrash(tid) } }, 7000)
}

function PhotoTile({ m, onOpen }: { m: Media; onOpen: () => void }) {
  const url = useBlobUrl(m.thumb ?? m.blob)
  return <button className="gal-thumb" onClick={onOpen} aria-label="Machine photo">{url && <img src={url} alt="" />}</button>
}

function FullPhoto({ m, onClose }: { m: Media; onClose: () => void }) {
  const url = useBlobUrl(m.blob)
  return (
    <div className="gal-full" role="dialog" aria-modal="true" aria-label="Photo">
      {url && <img src={url} alt="" />}
      <button className="icon-btn on-dark gal-close" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      <button className="btn danger gal-del" onClick={() => { undoable(m.id!, 'Photo'); onClose() }}><Icon name="trash" size={18} /> Delete photo</button>
    </div>
  )
}

/** Photos (nameplate, the machine in place) and documents (manuals, drawings, links) for a machine. */
export function MachineMediaSection({ machineId }: { machineId: string }) {
  const media = useLiveQuery(() => db.machineMedia.where('machineId').equals(machineId).sortBy('createdAt'), [machineId], [] as Media[])
  const photos = media.filter((m) => m.kind === 'photo')
  const docs = media.filter((m) => m.kind !== 'photo')
  const [full, setFull] = useState<Media>()
  const [adding, setAdding] = useState(false)
  const [linkName, setLinkName] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const photoRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const onFiles = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) {
      if (f.size > 50 * 1024 * 1024) { toast(`${f.name} is over 50 MB; add it as a link instead`); continue }
      await addMachineFile(machineId, f)
    }
  }

  return (
    <>
      <h2 className="section-title">Photos</h2>
      <div className="gal-strip machine-photos">
        {photos.map((m) => <PhotoTile key={m.id} m={m} onOpen={() => setFull(m)} />)}
        <button className="gal-add" onClick={() => photoRef.current?.click()} aria-label="Add machine photo"><Icon name="camera" size={22} /></button>
      </div>

      <h2 className="section-title">Manuals & documents</h2>
      {docs.length > 0 && (
        <ul className="list">
          {docs.map((m) => (
            <li key={m.id} className="doc-row">
              <button className="row simple" onClick={() => openMedia(m)}>
                <Icon name={m.kind === 'link' ? 'share' : 'file'} />
                <div className="row-main">
                  <div className="row-title">{m.name}</div>
                  <div className="row-sub">{m.kind === 'link' ? (m.url ? new URL(m.url).hostname : '') : `${(m.type?.split('/')[1] ?? 'file').toUpperCase()} · ${fileSize(m.size)} · on this phone`}</div>
                </div>
              </button>
              {m.kind === 'file' && <button className="icon-btn small" onClick={async () => { if (!(await shareMedia(m))) toast("Can't share files on this device") }} aria-label={`Share ${m.name}`}><Icon name="share" size={18} /></button>}
              <button className="icon-btn small" onClick={() => undoable(m.id!, m.kind === 'link' ? 'Link' : 'File')} aria-label={`Remove ${m.name}`}><Icon name="trash" size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <form className="card form link-form" onSubmit={async (e) => { e.preventDefault(); if (!linkUrl.trim()) return; await addMachineLink(machineId, linkName, linkUrl); setLinkName(''); setLinkUrl(''); setAdding(false) }}>
          <label>Name<input value={linkName} onChange={(e) => setLinkName(e.target.value)} placeholder="Operator manual" /></label>
          <label>Web address<input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://…" inputMode="url" autoCapitalize="off" autoCorrect="off" /></label>
          <div className="row-btns">
            <button type="button" className="btn ghost" onClick={() => setAdding(false)}>Cancel</button>
            <button type="submit" className="btn primary" disabled={!linkUrl.trim()}>Add link</button>
          </div>
        </form>
      ) : (
        <div className="row-btns">
          <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="file" size={18} /> Add file</button>
          <button className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={18} /> Add link</button>
        </div>
      )}
      {docs.some((d) => d.kind === 'file') && <p className="muted small pad">Files are kept on this phone (they work offline) and go into backups.</p>}

      {full && <FullPhoto m={full} onClose={() => setFull(undefined)} />}
      <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await addMachinePhoto(machineId, f) }} />
      <input ref={fileRef} type="file" multiple hidden accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx,.txt,.csv,.dwg,.dxf" onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
    </>
  )
}
