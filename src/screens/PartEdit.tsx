import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, useBlobUrl } from '../components/Thumb'
import { CAGES, db, deletePart, emptyPart, removePhoto, savePart, setPhoto, type Cage, type Part } from '../lib/db'
import { processPhoto } from '../lib/image'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

const UNITS = ['EA', 'PR', 'SET', 'KIT', 'BOX', 'PK', 'RL', 'FT', 'IN', 'M', 'LB', 'GAL', 'QT', 'OZ', 'TUBE', 'CAN']

type PhotoState = { kind: 'keep' } | { kind: 'new'; full: Blob; thumb: Blob } | { kind: 'remove' }

export function PartEdit({ id, cage, loc }: { id?: string; cage?: string; loc?: string }) {
  const settings = useSettings()
  const existing = useLiveQuery(() => (id ? db.parts.get(id) : undefined), [id], null)
  const [part, setPart] = useState<Part | null>(null)
  const [photo, setPhotoState] = useState<PhotoState>({ kind: 'keep' })
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Initialise the form once the record (or a blank one) is available.
  useEffect(() => {
    if (part) return
    if (!id) {
      const c = (CAGES as readonly string[]).includes(cage ?? '') ? (cage as Cage) : settings.lastCage === 'all' ? '1' : settings.lastCage
      setPart({ ...emptyPart(c), location: loc ?? '' })
    }
    else if (existing) setPart(existing)
  }, [id, existing, part, settings.lastCage, cage, loc])

  const storedPhoto = useLiveQuery(() => (id ? db.photos.get(id) : undefined), [id])
  const previewUrl = useBlobUrl(
    photo.kind === 'new' ? photo.full : photo.kind === 'keep' ? storedPhoto?.full : undefined,
  )

  const locations = useLiveQuery(
    async () => {
      if (!part) return []
      const rows = await db.parts.where('cage').equals(part.cage).toArray()
      return [...new Set(rows.map((r) => r.location).filter(Boolean))].sort()
    },
    [part?.cage],
    [],
  )

  const duplicate = useLiveQuery(
    async () => {
      const pn = part?.partNumber.trim()
      if (!pn) return undefined
      const hits = await db.parts.where('partNumber').equalsIgnoreCase(pn).toArray()
      return hits.find((h) => h.id !== part!.id && h.cage === part!.cage && h.location.trim().toLowerCase() === part!.location.trim().toLowerCase())
    },
    [part?.partNumber, part?.cage, part?.location, part?.id],
  )

  const title = useMemo(() => (id ? 'Edit part' : 'New part'), [id])

  if (existing === null && id) return <div className="screen" />
  if (!part) return <div className="screen" />

  const set = <K extends keyof Part>(k: K, v: Part[K]) => setPart({ ...part, [k]: v })

  const onPhoto = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const { full, thumb } = await processPhoto(file)
      setPhotoState({ kind: 'new', full, thumb })
    } catch {
      alert('Could not read that photo.')
    } finally {
      setBusy(false)
    }
  }

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!part.partNumber.trim() && !part.description.trim()) {
      alert('Enter at least a part number or a description.')
      return
    }
    setBusy(true)
    const clean: Part = {
      ...part,
      partNumber: part.partNumber.trim(),
      description: part.description.trim(),
      manufacturer: part.manufacturer.trim(),
      mfrPartNumber: part.mfrPartNumber.trim(),
      location: part.location.trim(),
      uom: part.uom.trim().toUpperCase(),
      notes: part.notes.trim(),
      quantity: Number.isFinite(part.quantity) ? Math.max(0, part.quantity) : 0,
    }
    await savePart(clean)
    if (photo.kind === 'new') await setPhoto(clean.id, photo.full, photo.thumb)
    if (photo.kind === 'remove') await removePhoto(clean.id)
    setBusy(false)
    if (id) back()
    else go(`/part/${clean.id}`, true)
  }

  const onDelete = async () => {
    await deletePart(part.id)
    go('/', true)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Cancel"><Icon name="x" /></button>
        <h1>{title}</h1>
        <button className="btn primary small" form="part-form" type="submit" disabled={busy}>Save</button>
      </header>

      <form id="part-form" className="form" onSubmit={onSave}>
        <div className="photo-pick">
          {previewUrl ? (
            <img src={previewUrl} alt="" />
          ) : (
            <div className="photo-empty"><Icon name="camera" size={36} /></div>
          )}
          <div className="photo-actions">
            <button type="button" className="btn" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Icon name="camera" size={18} /> {previewUrl ? 'Retake' : 'Add photo'}
            </button>
            {previewUrl && (
              <button type="button" className="btn ghost" onClick={() => setPhotoState({ kind: 'remove' })}>Remove</button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
        </div>

        <label>Part number
          <input value={part.partNumber} onChange={(e) => set('partNumber', e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        </label>
        <label>Description
          <input value={part.description} onChange={(e) => set('description', e.target.value)} />
        </label>
        <div className="two">
          <label>Manufacturer
            <input value={part.manufacturer} onChange={(e) => set('manufacturer', e.target.value)} />
          </label>
          <label>Mfr part #
            <input value={part.mfrPartNumber} onChange={(e) => set('mfrPartNumber', e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
          </label>
        </div>

        <span className="label">Cage</span>
        <div className="seg">
          {CAGES.map((c: Cage) => (
            <button type="button" key={c} className={part.cage === c ? 'on' : ''} onClick={() => set('cage', c)}>
              {cageName(settings, c)}
            </button>
          ))}
        </div>

        <label>Location (aisle / shelf / bin)
          <input value={part.location} onChange={(e) => set('location', e.target.value)} list="loc-list" autoCapitalize="characters" autoCorrect="off" />
          <datalist id="loc-list">{locations.map((l) => <option key={l} value={l} />)}</datalist>
        </label>

        {duplicate && (
          <button type="button" className="warn" onClick={() => go(`/part/${duplicate.id}`)}>
            This part number already exists at this location. Tap to view it.
          </button>
        )}

        <div className="two">
          <label>Quantity
            <input type="number" inputMode="decimal" min={0} step="any" value={Number.isNaN(part.quantity) ? '' : part.quantity}
              onChange={(e) => set('quantity', e.target.value === '' ? NaN : Number(e.target.value))} onFocus={(e) => e.target.select()} />
          </label>
          <label>Unit
            <input value={part.uom} onChange={(e) => set('uom', e.target.value)} list="uom-list" autoCapitalize="characters" />
            <datalist id="uom-list">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
          </label>
        </div>

        <label>Notes
          <textarea rows={3} value={part.notes} onChange={(e) => set('notes', e.target.value)} />
        </label>

        {id && (
          <div className="danger-zone">
            {confirmDelete ? (
              <>
                <span>Delete this part permanently?</span>
                <div className="row-btns">
                  <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep</button>
                  <button type="button" className="btn danger" onClick={onDelete}>Delete</button>
                </div>
              </>
            ) : (
              <button type="button" className="btn ghost danger-text" onClick={() => setConfirmDelete(true)}>
                <Icon name="trash" size={18} /> Delete part
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  )
}
