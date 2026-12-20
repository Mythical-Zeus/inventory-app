import { useEffect, useState } from 'react'
import { PartPicker } from '../components/Pickers'
import { Icon } from '../components/Thumb'
import { addPhoto, db, withReason } from '../lib/db'
import { processPhoto } from '../lib/image'
import { fileSize } from '../lib/machineMedia'
import { addPartDoc } from '../lib/partDocs'
import { back, go } from '../lib/router'
import { toast } from '../lib/toast'

interface Shared { key: string; file: File; as: 'doc' | 'photo' }
const CACHE = 'share-inbox'

async function loadShared(): Promise<{ files: Shared[]; text: string }> {
  if (!('caches' in window)) return { files: [], text: '' }
  const cache = await caches.open(CACHE)
  const files: Shared[] = []
  let text = ''
  for (const req of await cache.keys()) {
    const res = await cache.match(req)
    if (!res) continue
    if (req.url.endsWith('/text')) { text = await res.text(); continue }
    const blob = await res.blob()
    const name = decodeURIComponent(res.headers.get('x-name') ?? 'file')
    const file = new File([blob], name, { type: res.headers.get('content-type') ?? blob.type })
    const image = file.type.startsWith('image/')
    files.push({ key: req.url, file, as: image ? 'photo' : 'doc' })
  }
  return { files, text }
}
const clearShared = async () => { if ('caches' in window) await caches.delete(CACHE) }

/** Files shared to the app from Android's Share menu (email, Files, gallery): added to a part as datasheets or photos. */
export function ShareIn() {
  const [got, setGot] = useState<{ files: Shared[]; text: string }>()
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState('')
  useEffect(() => { loadShared().then(setGot, () => setGot({ files: [], text: '' })) }, [])
  const set = (i: number, as: Shared['as']) => setGot((g) => g && { ...g, files: g.files.map((f, j) => (j === i ? { ...f, as } : f)) })

  const attach = async (partId: string) => {
    if (!got) return
    setPicking(false)
    let docs = 0, photos = 0
    const done = new Set<string>()
    try {
      const cache = await caches.open(CACHE)
      for (const [i, s] of got.files.entries()) {
        setBusy(`Adding ${i + 1} of ${got.files.length}: ${s.file.name}…`)
        if (s.as === 'photo') { const { full, thumb } = await processPhoto(s.file); await addPhoto(partId, full, thumb); photos++ }
        else { await addPartDoc(partId, s.file, (n, of, scan) => setBusy(`${scan ? 'Reading scanned' : 'Reading'} ${s.file.name}: page ${n} of ${of}…`)); docs++ }
        // Out of the inbox once added, so trying again after a failure doesn't add it twice.
        await cache.delete(s.key); done.add(s.key)
      }
      await clearShared()
      const p = await db.parts.get(partId)
      toast(`Added to ${p?.partNumber || 'the part'}: ${[docs && `${docs} datasheet${docs === 1 ? '' : 's'}`, photos && `${photos} photo${photos === 1 ? '' : 's'}`].filter(Boolean).join(', ')}`)
      go(`/part/${partId}`, true)
    } catch (e) {
      toast(`Couldn’t add ${got.files.length === 1 ? 'the file' : 'all the files'}: ${(e as Error).message}${done.size ? ` (${done.size} added)` : ''}`)
      setGot((g) => g && { ...g, files: g.files.filter((f) => !done.has(f.key)) })
      setBusy('')
    }
  }
  const discard = async () => { await clearShared(); back('/') }
  // A web page shared from Chrome (a maker's product page): kept as a part's spec link.
  const link = got?.text.match(/https?:\/\/[^\s<>"]+/)?.[0]
  const [linking, setLinking] = useState(false)
  const setSpec = async (partId: string) => {
    setLinking(false)
    const p = await db.parts.get(partId)
    if (!p || !link) return
    const before = p.specUrl
    await withReason('Spec link', () => db.parts.update(partId, { specUrl: link, updatedAt: Date.now() }))
    if (!got?.files.length) await clearShared()
    toast(`Spec link set on ${p.partNumber || 'the part'}`, { label: 'Undo', run: () => { void withReason('Spec link', () => db.parts.update(partId, { specUrl: before ?? '', updatedAt: Date.now() })) } }, 7000)
    if (!got?.files.length) go(`/part/${partId}`, true)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/')} aria-label="Back"><Icon name="back" /></button>
        <h1>Shared to the app</h1>
      </header>
      {got && !got.files.length && (
        <div className="empty">
          <p>{link ? 'A link was shared.' : got.text ? 'Only text was shared. Share a PDF or a photo to add it to a part.' : 'Nothing is waiting here.'}</p>
          {got.text && <p className="muted small share-text">{got.text}</p>}
          {link && <button className="btn primary" onClick={() => setLinking(true)}>Save as a part’s spec link…</button>}
          <p className="muted small">In another app (Gmail, Files, Photos), tap Share and pick <strong>Parts</strong>: PDFs become datasheets, photos become part photos.</p>
          <button className="btn" onClick={discard}>Done</button>
        </div>
      )}
      {got && got.files.length > 0 && (
        <>
          {got.text && <p className="muted small share-text">Came with: {got.text}</p>}
          {link && <button className="link small pad" onClick={() => setLinking(true)}>Save the link as a part’s spec link…</button>}
          <ul className="list calm share-list">
            {got.files.map((s, i) => (
              <li key={s.key} className="share-item">
                <div className="row-main">
                  <div className="row-title truncate">{s.file.name}</div>
                  <div className="row-sub">{(s.file.type.split('/')[1] ?? 'file').toUpperCase()} · {fileSize(s.file.size)}</div>
                </div>
                <div className="seg" role="group" aria-label={`Add ${s.file.name} as`}>
                  <button className={s.as === 'doc' ? 'on' : ''} aria-pressed={s.as === 'doc'} onClick={() => set(i, 'doc')}>Datasheet</button>
                  {s.file.type.startsWith('image/') && <button className={s.as === 'photo' ? 'on' : ''} aria-pressed={s.as === 'photo'} onClick={() => set(i, 'photo')}>Photo</button>}
                </div>
              </li>
            ))}
          </ul>
          {busy && <div className="fill-busy pad"><div className="spinner" /><span>{busy}</span></div>}
          <div className="row-btns pad">
            <button className="btn" disabled={!!busy} onClick={discard}>Discard</button>
            <button className="btn primary" disabled={!!busy} onClick={() => setPicking(true)}>Add to a part…</button>
          </div>
        </>
      )}
      {linking && <PartPicker single already={new Set()} title="Spec link for which part?" verb="Save" onDone={(ids) => ids[0] && setSpec(ids[0])} onClose={() => setLinking(false)} />}
      {picking && <PartPicker single already={new Set()} title="Add to which part?" verb="Add" onDone={(ids) => ids[0] && attach(ids[0])} onClose={() => setPicking(false)} />}
    </div>
  )
}
