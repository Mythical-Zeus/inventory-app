import { mcLosesOnDelete } from '../lib/mc'
import { addMonths, daysLeft, isoDate, lifeStatus, lifeText, parseCure } from '../lib/shelflife'
import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Icon, useBlobUrl } from '../components/Thumb'
import { CAGES, db, deletePart, splitAlts, emptyPart, removePhoto, savePart, setPhoto, type Cage, type Part } from '../lib/db'
import { toast } from '../lib/toast'
import { putInTrash, restoreFromTrash } from '../lib/trash'
import { processPhoto } from '../lib/image'
import { fillFromPhoto, takeHandOff } from '../lib/fillPhoto'
import type { FillResult } from '../lib/labelFill'
import { FillSheet } from '../components/FillSheet'
import { MachinePicker } from '../components/Pickers'
import { setPartMachines } from '../lib/machines'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { allCategories, guessCategory } from '../lib/categories'
import { standardize } from '../lib/describe'
import { itemName } from '../lib/mc'
import { lookAlikes } from '../lib/dupeGuard'
import { addLine, DictateButton } from '../components/Dictate'

const UNITS = ['EA', 'PR', 'SET', 'KIT', 'BOX', 'PK', 'RL', 'FT', 'IN', 'M', 'LB', 'GAL', 'QT', 'OZ', 'TUBE', 'CAN']

type PhotoState = { kind: 'keep' } | { kind: 'new'; full: Blob; thumb: Blob } | { kind: 'remove' }

export function PartEdit({ id, cage, loc, fill: fillOnOpen, machine, pn }: { id?: string; cage?: string; loc?: string; fill?: boolean; machine?: string; pn?: string }) {
  const settings = useSettings()
  const existing = useLiveQuery(() => (id ? db.parts.get(id) : undefined), [id], null)
  const [part, setPart] = useState<Part | null>(null)
  const [photo, setPhotoState] = useState<PhotoState>({ kind: 'keep' })
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const mcLoses = useLiveQuery(async () => (confirmDelete && id ? mcLosesOnDelete([id]) : []), [confirmDelete, id], [] as string[])
  const fileRef = useRef<HTMLInputElement>(null)
  const fillRef = useRef<HTMLInputElement>(null)
  const [fill, setFill] = useState<{ kind: 'idle' } | { kind: 'reading' } | { kind: 'review'; result: FillResult; full: Blob; thumb: Blob }>({ kind: 'idle' })
  const handedOff = useRef(false)
  const [machineIds, setMachineIds] = useState<string[] | null>(id ? null : machine ? [machine] : [])
  const [pickMachines, setPickMachines] = useState(false)
  const machineNamesById = useLiveQuery(async () => new Map((await db.machines.toArray()).map((m) => [m.id, m.name])), [], new Map<string, string>())
  useEffect(() => {
    if (id && machineIds === null) db.partMachines.where('partId').equals(id).toArray().then((ls) => setMachineIds(ls.map((l) => l.machineId)))
  }, [id, machineIds])
  const pnRef = useRef<HTMLInputElement>(null)
  /** The part as it was when the form opened, to tell what was edited here from what changed elsewhere meanwhile. */
  const loaded = useRef<Part | null>(null)
  const addAnother = useRef(false)

  // Initialise the form once the record (or a blank one) is available.
  useEffect(() => {
    if (part) return
    if (!id) {
      const c = (CAGES as readonly string[]).includes(cage ?? '') ? (cage as Cage) : settings.lastCage === 'all' ? '1' : settings.lastCage
      setPart({ ...emptyPart(c), location: loc ?? '', partNumber: pn ?? '' })
    }
    else if (existing) { loaded.current = existing; setPart(existing) }
  }, [id, existing, part, settings.lastCage, cage, loc])

  // Photo handed over from the Scan screen ("Add as new part from this photo").
  useEffect(() => {
    if (!fillOnOpen || !part || handedOff.current) return
    handedOff.current = true
    const b = takeHandOff()
    if (b) readLabel(b)
  })

  const storedPhoto = useLiveQuery(() => (id ? db.photos.get(id) : undefined), [id])
  const previewUrl = useBlobUrl(
    photo.kind === 'new' ? photo.full : photo.kind === 'keep' ? storedPhoto?.full : undefined,
  )

  const usedCats = useLiveQuery(async () => allCategories((await db.parts.toArray()).map((p) => p.category)), [], [] as string[])
  const stdDesc = useMemo(() => (part ? standardize(part) : undefined), [part])
  const catGuess = useMemo(() => (part && !part.category?.trim() ? guessCategory(part) : undefined), [part])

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

  // Adding a part: warn about ones already here with the same number or size (another shelf, a cross-ref…).
  const allParts = useLiveQuery(() => (id ? [] : db.parts.toArray()), [id], [] as Part[])
  const draft = useDeferredValue(part)
  const alikes = useMemo(() => (!id && draft ? lookAlikes(draft, allParts, (p) => `${cageName(settings, p.cage)} · ${p.location || 'no shelf'}`) : []), [id, draft, allParts, settings])

  const vendorNames = useLiveQuery(
    async () => [...new Set([...(await db.vendors.toCollection().primaryKeys()), ...(await db.parts.toArray()).map((p) => p.vendor).filter(Boolean)])].sort(),
    [],
    [],
  )

  const title = useMemo(() => (id ? 'Edit part' : 'New part'), [id])

  if (existing === null && id) return <div className="screen" />
  if (id && existing === undefined && !part) return <div className="screen"><header className="topbar"><button className="icon-btn" onClick={() => back()} aria-label="Back"><Icon name="back" /></button><h1>Edit part</h1></header><div className="empty"><p>This part no longer exists.</p></div></div>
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

  async function readLabel(file: Blob) {
    setFill({ kind: 'reading' })
    try {
      const [result, { full, thumb }] = await Promise.all([fillFromPhoto(file), processPhoto(file)])
      setFill({ kind: 'review', result, full, thumb })
    } catch {
      setFill({ kind: 'idle' })
      alert('Could not read that photo. If this is the first time, the reader needs one online start to download.')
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
      whereUsed: (part.whereUsed ?? '').trim(),
      vendor: (part.vendor ?? '').trim(),
      vendorPn: (part.vendorPn ?? '').trim(),
      leadTime: (part.leadTime ?? '').trim(),
      altNumbers: splitAlts(part.altNumbers).join('; '),
      specUrl: (part.specUrl ?? '').trim(),
      useBy: part.useBy || undefined,
      mc: part.mc && Object.keys(part.mc).length ? Object.fromEntries(Object.entries(part.mc).map(([k, v]) => [k, ['ItemName', 'ClassificationID', 'CategoryID'].includes(k) ? v.trim().toUpperCase() : v.trim()]).filter(([, v]) => v)) : undefined,
      category: (part.category ?? '').trim() || undefined,
      quantity: Number.isFinite(part.quantity) ? Math.max(0, part.quantity) : 0,
    }
    // A count, label print or weight saved while this form was open is kept unless that field was edited here.
    const now = id ? await db.parts.get(clean.id) : undefined
    const orig = loaded.current
    if (now && orig) {
      const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
      const keys = new Set([...Object.keys(clean), ...Object.keys(now)]) as Set<keyof Part>
      for (const k of keys) if (same(part[k], orig[k]) && !same(now[k], orig[k])) (clean as unknown as Record<string, unknown>)[k] = now[k]
    }
    await savePart(clean)
    if (machineIds) await setPartMachines(clean.id, machineIds)
    if (photo.kind === 'new') await setPhoto(clean.id, photo.full, photo.thumb)
    if (photo.kind === 'remove') await removePhoto(clean.id)
    setBusy(false)
    if (id) back()
    else if (addAnother.current) {
      // Same cage and shelf, everything else cleared: fast entry while walking the cages.
      addAnother.current = false
      setPart({ ...emptyPart(clean.cage), location: clean.location, uom: clean.uom })
      setPhotoState({ kind: 'keep' })
      toast(`Saved ${clean.partNumber || clean.description}`, { label: 'View', run: () => go(`/part/${clean.id}`) })
      window.scrollTo({ top: 0, behavior: 'smooth' })
      pnRef.current?.focus()
    } else go(`/part/${clean.id}`, true)
  }

  const onDelete = async () => {
    const removed = await deletePart(part.id)
    go('/parts', true)
    if (!removed) return
    const name = removed.part.partNumber || removed.part.description || removed.part.id
    const tid = await putInTrash('part', name, removed, removed.photo?.thumb)
    toast(`Deleted ${name} · kept in Trash for 30 days`, { label: 'Undo', run: () => restoreFromTrash(tid) }, 7000)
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
            <button type="button" className="btn fill" onClick={() => fillRef.current?.click()} disabled={busy || fill.kind === 'reading'}>
              <Icon name="scan" size={18} /> Fill from photo
            </button>
          </div>
          <input ref={fillRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) readLabel(f); e.target.value = '' }} />
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
        </div>

        <label>Part number
          <input ref={pnRef} value={part.partNumber} onChange={(e) => set('partNumber', e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        </label>
        <label>Description
          <input value={part.description} onChange={(e) => set('description', e.target.value)} />
          {stdDesc && stdDesc !== part.description.trim() && (
            <button type="button" className="suggest" onClick={() => set('description', stdDesc)}>
              <span className="muted">Standard:</span> {stdDesc} <strong>Use</strong>
            </button>
          )}
        </label>
        <label>Category
          <input value={part.category ?? ''} onChange={(e) => set('category', e.target.value)} list="cat-list" placeholder="Bearings, Belts, Electrical…" />
          <datalist id="cat-list">{usedCats.map((c) => <option key={c} value={c} />)}</datalist>
          {catGuess && (
            <button type="button" className="suggest" onClick={() => set('category', catGuess)}>
              <span className="muted">Suggested:</span> {catGuess} <strong>Use</strong>
            </button>
          )}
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

        <label>Cross-reference / other makers' numbers
          <textarea rows={2} value={part.altNumbers ?? ''} onChange={(e) => set('altNumbers', e.target.value)} placeholder="e.g. NSK 6205DDU; FAG 6205-2RSR" autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
          <span className="hint">Separate with ; or new lines. Search and the camera find the part by any of these.</span>
        </label>

        <div className="toggle-row inline">
          <div>
            <strong>Critical part</strong>
            <span className="muted small block">Must never run out; reminded to count it more often</span>
          </div>
          <button type="button" className={`switch ${part.critical ? 'on' : ''}`} role="switch" aria-checked={!!part.critical} aria-label="Critical part" onClick={() => set('critical', !part.critical)}><span /></button>
        </div>

        <div className="toggle-row inline">
          <div>
            <strong>Shop stock</strong>
            <span className="muted small block">Used across many machines (fasteners, fittings…): not listed under “Not linked to any machine”</span>
          </div>
          <button type="button" className={`switch ${part.shopStock ? 'on' : ''}`} role="switch" aria-checked={!!part.shopStock} aria-label="Shop stock" onClick={() => set('shopStock', !part.shopStock)}><span /></button>
        </div>

        {(id || part.obsolete) && (
          <div className="toggle-row inline">
            <div>
              <strong>Obsolete</strong>
              <span className="muted small block">No longer used: kept on record, left out of counts and the parts list</span>
            </div>
            <button type="button" className={`switch ${part.obsolete ? 'on' : ''}`} role="switch" aria-checked={!!part.obsolete} aria-label="Obsolete" onClick={() => set('obsolete', !part.obsolete)}><span /></button>
          </div>
        )}

        <div className="field-block">
          <span className="label">Used on (machines / lines)</span>
          <div className="machine-chips">
            {(machineIds ?? []).map((mid) => (
              <span key={mid} className="machine-chip">
                <Icon name="wrench" size={14} /> {machineNamesById.get(mid) ?? '…'}
                <button type="button" className="x" onClick={() => setMachineIds((machineIds ?? []).filter((x) => x !== mid))} aria-label={`Remove ${machineNamesById.get(mid)}`}><Icon name="x" size={14} /></button>
              </span>
            ))}
            <button type="button" className="machine-chip add" onClick={() => setPickMachines(true)}><Icon name="plus" size={14} /> {machineIds?.length ? 'Add' : 'Add machine'}</button>
          </div>
        </div>

        {duplicate && (
          <button type="button" className="warn" onClick={() => go(`/part/${duplicate.id}`)}>
            This part number already exists at this location. Tap to view it.
          </button>
        )}
        {alikes.length > 0 && (
          <div className="warn static look-alikes" role="status">
            <strong>You may have this already:</strong>
            {alikes.map((a) => (
              <button key={a.part.id} type="button" className="look-alike" onClick={() => go(`/part/${a.part.id}`)}>
                <span className="mono">{a.part.partNumber || a.part.id}</span> <span className="muted small">{a.why}</span>
              </button>
            ))}
          </div>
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
        <DictateButton onText={(t) => setPart((cur) => cur && { ...cur, notes: addLine(cur.notes, t) })} />

        <UseByField value={part.useBy ?? ''} onChange={(v) => set('useBy', v || undefined)} />

        <details className="more-fields" open={!!(part.vendor || part.vendorPn || part.leadTime || part.specUrl)}>
          <summary>Vendor &amp; spec sheet (optional)</summary>
          <div className="form">
            <label>Vendor
              <input value={part.vendor ?? ''} onChange={(e) => set('vendor', e.target.value)} list="vendor-list" />
              <datalist id="vendor-list">{vendorNames.map((v) => <option key={v} value={v} />)}</datalist>
            </label>
            <div className="two">
              <label>Vendor part #
                <input value={part.vendorPn ?? ''} onChange={(e) => set('vendorPn', e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
              </label>
              <label>Lead time
                <input value={part.leadTime ?? ''} onChange={(e) => set('leadTime', e.target.value)} placeholder="e.g. 2 weeks" />
              </label>
            </div>
            <label>Spec sheet / manual link
              <input type="url" inputMode="url" value={part.specUrl ?? ''} onChange={(e) => set('specUrl', e.target.value)} placeholder="https://…" autoCapitalize="off" autoCorrect="off" />
            </label>
          </div>
        </details>

        <McFields part={part} onChange={(mc) => set('mc', mc)} />

        {!id && (
          <button type="submit" className="btn wide" disabled={busy} onClick={() => (addAnother.current = true)}>
            Save &amp; add another on this shelf
          </button>
        )}

        {id && (
          <div className="danger-zone">
            {confirmDelete ? (
              <>
                <span>Delete this part permanently?</span>
                {mcLoses.length > 0 && <p className="warn static small mc-delete-warn">Maintenance Connection has {mcLoses[0]}: it will go on the <strong>Retire in MC</strong> list. To keep its history here, switch on <strong>Obsolete</strong> above instead of deleting.</p>}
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
      {pickMachines && (
        <MachinePicker
          selected={machineIds ?? []}
          onToggle={(mid, on) => setMachineIds((cur) => (on ? [...new Set([...(cur ?? []), mid])] : (cur ?? []).filter((x) => x !== mid)))}
          onClose={() => setPickMachines(false)}
        />
      )}
      {fill.kind === 'reading' && (
        <div className="sheet-modal" role="status">
          <div className="sheet-card fill-busy"><div className="spinner" /><div><strong>Reading the label…</strong><div className="muted small">Text and barcodes, on the phone</div></div></div>
        </div>
      )}
      {fill.kind === 'review' && (
        <FillSheet
          result={fill.result}
          part={part}
          canUsePhoto={!previewUrl}
          onClose={() => setFill({ kind: 'idle' })}
          onApply={(patch, usePhoto) => {
            setPart({ ...part, ...patch })
            if (usePhoto) setPhotoState({ kind: 'new', full: fill.full, thumb: fill.thumb })
            setFill({ kind: 'idle' })
            { const n = Object.keys(patch).filter((k) => k !== 'labelText').length; toast(n ? `Filled ${n} field${n === 1 ? '' : 's'}. Check and save.` : 'Photo added. Label text kept for search.') }
          }}
        />
      )}
    </div>
  )
}

/** Use-by date, typed directly or worked out from a cure / made date plus shelf life. */
function UseByField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const [cure, setCure] = useState('')
  const [years, setYears] = useState('')
  const c = parseCure(cure)
  const y = Number(years.replace(',', '.'))
  const result = c && y > 0 ? isoDate(addMonths(c, Math.round(y * 12))) : undefined
  const days = value ? daysLeft(value) : undefined
  return (
    <div className="field-block">
      <label>Use by <span className="muted small">(optional: seals, O-rings, adhesives, batteries…)</span>
        <div className="useby-row">
          <input type="date" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Use by date" />
          {value && <button type="button" className="link" onClick={() => onChange('')}>Clear</button>}
        </div>
      </label>
      {days !== undefined && <span className={`hint life-${lifeStatus(days)}`}>{lifeText(days)}</span>}
      {!open ? (
        <button type="button" className="link small" onClick={() => setOpen(true)}>Work it out from a cure or made date</button>
      ) : (
        <div className="useby-calc">
          <div className="two">
            <label>Cure / made date<input value={cure} onChange={(e) => setCure(e.target.value)} placeholder="2Q24 or 05/2024" autoCapitalize="characters" aria-label="Cure date" /></label>
            <label>Shelf life (years)<input inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} placeholder="e.g. 5" aria-label="Shelf life in years" /></label>
          </div>
          <div className="chips">{[1, 2, 3, 5, 10].map((n) => <button type="button" key={n} className={`chip ${y === n ? 'on' : ''}`} onClick={() => setYears(String(n))}>{n} yr</button>)}</div>
          <span className="hint">{cure && !c ? 'Couldn’t read that date. Try 2Q24, 05/2024 or 2024-05.' : 'O-ring bags often show the cure quarter (2Q24 = April–June 2024; counted from the start of the quarter). The shelf life comes from the maker or your site’s rule.'}</span>
          <button type="button" className="btn wide" disabled={!result} onClick={() => { onChange(result!); setOpen(false) }}>{result ? `Use ${result}` : 'Use this date'}</button>
        </div>
      )}
    </div>
  )
}

/** The Maintenance Connection names for this item. Blank = worked out at export (shown greyed). */
function McFields({ part, onChange }: { part: Part; onChange: (mc: Part['mc']) => void }) {
  const mc = part.mc ?? {}
  const name = itemName(part)
  const cat = part.category?.trim().toUpperCase() || name
  const set = (k: string, v: string) => {
    const next = { ...mc, [k]: v }
    if (!v.trim()) delete next[k]
    onChange(Object.keys(next).length ? next : undefined)
  }
  const fields: [string, string, string][] = [['ItemName', 'Item name', name], ['ClassificationID', 'Classification', mc.CategoryID || cat], ['CategoryID', 'MC category', cat]]
  const extra = Object.entries(mc).filter(([k]) => !fields.some(([f]) => f === k))
  return (
    <details className="more-fields mc-fields" open={!!(mc.ItemName || mc.ClassificationID || mc.CategoryID)}>
      <summary>Maintenance Connection (optional)</summary>
      <div className="form">
        <p className="muted small">Leave blank to use what's shown in grey when exporting.</p>
        {fields.map(([k, label, ph]) => (
          <label key={k}>{label}
            <input value={mc[k] ?? ''} onChange={(e) => set(k, e.target.value)} placeholder={ph} autoCapitalize="characters" autoCorrect="off" spellCheck={false} aria-label={`MC ${label}`} />
          </label>
        ))}
        {extra.length > 0 && <p className="muted small">Also kept from MC: {extra.map(([k, v]) => `${k} ${v}`).join(' · ')}</p>}
      </div>
    </details>
  )
}
