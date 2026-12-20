import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { addPhoto, db, makeMainPhoto, MAX_PHOTOS, removeMainPhoto, undoRemoveMainPhoto, type Part } from '../lib/db'
import { processPhoto } from '../lib/image'
import { toast } from '../lib/toast'
import { dropFromTrash, putInTrash } from '../lib/trash'
import { Icon, useBlobUrl } from './Thumb'
import { PhotoMarkup } from './PhotoMarkup'

const partName = (p: Part) => p.partNumber || p.description || p.id

type Item = { key: string; extraId?: number; full: Blob; thumb: Blob }

/** Main photo plus extras (nameplate, box, in place). */
export function Gallery({ part, chip }: { part: Part; chip?: boolean }) {
  const items = useLiveQuery(async (): Promise<Item[]> => {
    const main = part.hasPhoto ? await db.photos.get(part.id) : undefined
    const extras = await db.extraPhotos.where('partId').equals(part.id).sortBy('createdAt')
    return [...(main ? [{ key: 'main', full: main.full, thumb: main.thumb }] : []), ...extras.map((e) => ({ key: `x${e.id}`, extraId: e.id, full: e.full, thumb: e.thumb }))]
  }, [part.id, part.hasPhoto])
  const [selKey, setSelKey] = useState('main')
  const [full, setFull] = useState(false)
  const [busy, setBusy] = useState(false)
  const [marking, setMarking] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const list = items ?? []
  const idx = Math.max(0, list.findIndex((i) => i.key === selKey))
  const sel = list[idx]
  const bigUrl = useBlobUrl(sel?.full)

  const add = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      const { full, thumb } = await processPhoto(f)
      const where = await addPhoto(part.id, full, thumb)
      if (where === 'main') setSelKey('main')
      toast(where === 'main' ? 'Photo added' : 'Extra photo added')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!sel) return
    if (sel.extraId) {
      const e = await db.extraPhotos.get(sel.extraId)
      await db.extraPhotos.delete(sel.extraId)
      setSelKey('main')
      if (!e) return
      const tid = await putInTrash('photo', `Photo of ${partName(part)}`, { partId: part.id, full: e.full, thumb: e.thumb }, e.thumb)
      toast('Photo deleted', { label: 'Undo', run: async () => { await db.extraPhotos.put(e); await dropFromTrash(tid) } }, 7000)
    } else {
      const r = await removeMainPhoto(part.id)
      const tid = r.main ? await putInTrash('photo', `Photo of ${partName(part)}`, { partId: part.id, full: r.main.full, thumb: r.main.thumb }, r.main.thumb) : undefined
      toast('Photo deleted', { label: 'Undo', run: async () => { await undoRemoveMainPhoto(part.id, r); if (tid) await dropFromTrash(tid) } }, 7000)
    }
  }

  /** Swaps the photo for its marked-up copy; the original goes to the trash. */
  const saveMarked = async (marked: Blob) => {
    if (!sel) return
    const { full, thumb } = await processPhoto(marked)
    const before = { full: sel.full, thumb: sel.thumb }
    const tid = await putInTrash('photo', `Photo of ${partName(part)} (before mark-up)`, { partId: part.id, ...before }, before.thumb)
    const put = (x: { full: Blob; thumb: Blob }) => (sel.extraId ? db.extraPhotos.update(sel.extraId, x) : db.photos.put({ partId: part.id, ...x }))
    await put({ full, thumb })
    await db.parts.update(part.id, { updatedAt: Date.now() })
    setMarking(false)
    toast('Marked photo saved', { label: 'Undo', run: async () => { await put(before); await dropFromTrash(tid) } }, 7000)
  }

  const addTile = list.length < MAX_PHOTOS && (
    <button className="gal-add" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Add photo">
      <Icon name="camera" size={20} />{list.length === 0 && <span>Add photo</span>}
    </button>
  )
  const input = <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files?.[0]); e.target.value = '' }} />

  if (chip) return list.length ? null : <><button className="machine-chip add photo-chip" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Add photo"><Icon name="camera" size={14} /> {busy ? 'Adding…' : 'Photo'}</button>{input}</>
  if (items && list.length === 0) return null

  return (
    <div className="gallery">
      <button className="gal-big" onClick={() => setFull(true)} aria-label="View full screen">
        {bigUrl ? <img src={bigUrl} alt="" /> : <Icon name="box" />}
      </button>
      <div className="gal-strip">
        {list.map((it) => <GalThumb key={it.key} blob={it.thumb} on={it.key === sel?.key} main={!it.extraId} onClick={() => setSelKey(it.key)} />)}
        {addTile}
      </div>
      {sel && (
        <div className="gal-actions">
          <span className="muted small">{sel.extraId ? `Photo ${idx + 1} of ${list.length}` : list.length > 1 ? `Main photo · ${list.length} photos` : 'Main photo'}</span>
          <button className="link" onClick={() => setMarking(true)}>Mark up</button>
          {sel.extraId && <button className="link" onClick={() => { makeMainPhoto(sel.extraId!); setSelKey('main') }}>Make main</button>}
          <button className="link danger-text" onClick={remove}>Delete</button>
        </div>
      )}
      {input}
      {marking && sel && <PhotoMarkup photo={sel.full} onSave={saveMarked} onClose={() => setMarking(false)} />}
      {full && bigUrl && (
        <div className="gal-full" role="dialog" aria-modal="true" aria-label="Photo">
          <img src={bigUrl} alt="" />
          <button className="icon-btn on-dark gal-close" onClick={() => setFull(false)} aria-label="Close"><Icon name="x" /></button>
          {list.length > 1 && (
            <>
              <button className="gal-nav prev" onClick={() => setSelKey(list[(idx - 1 + list.length) % list.length].key)} aria-label="Previous photo"><Icon name="back" /></button>
              <button className="gal-nav next" onClick={() => setSelKey(list[(idx + 1) % list.length].key)} aria-label="Next photo"><Icon name="chevron" /></button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function GalThumb({ blob, on, main, onClick }: { blob: Blob; on: boolean; main: boolean; onClick: () => void }) {
  const url = useBlobUrl(blob)
  return (
    <button className={`gal-thumb ${on ? 'on' : ''}`} onClick={onClick} aria-label={main ? 'Main photo' : 'Photo'} aria-pressed={on}>
      {url && <img src={url} alt="" />}
      {main && <span className="gal-star">★</span>}
    </button>
  )
}
