import { mcLosesOnDelete } from '../lib/mc'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { linkParts, machineByName } from '../lib/machines'
import { CAGES, db, restoreSnapshot, snapshot, withReason, type Cage, type Part } from '../lib/db'
import { cageName, useSettings } from '../lib/settings'
import { allCategories } from '../lib/categories'
import { toast } from '../lib/toast'

type Tri = 'same' | 'yes' | 'no'

/** Change several parts at once. Blank fields are left alone. Undo restores everything. */
export function BulkEdit({ ids, onClose }: { ids: string[]; onClose: (changed: boolean) => void }) {
  const settings = useSettings()
  const [cage, setCage] = useState<Cage | ''>('')
  const [location, setLocation] = useState('')
  const [vendor, setVendor] = useState('')
  const [uom, setUom] = useState('')
  const [category, setCategory] = useState('')
  const cats = useLiveQuery(async () => allCategories((await db.parts.toArray()).map((p) => p.category)), [], [] as string[])
  const [whereUsed, setWhereUsed] = useState('')
  const [critical, setCritical] = useState<Tri>('same')
  const [obsolete, setObsolete] = useState<Tri>('same')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const mcLoses = useLiveQuery(async () => (confirmDelete ? mcLosesOnDelete(ids) : []), [confirmDelete, ids.join()], [] as string[])
  const [busy, setBusy] = useState(false)

  const changes: Partial<Part> = {
    ...(cage ? { cage } : {}),
    ...(location.trim() ? { location: location.trim() } : {}),
    ...(vendor.trim() ? { vendor: vendor.trim() } : {}),
    ...(uom.trim() ? { uom: uom.trim().toUpperCase() } : {}),
    ...(category.trim() ? { category: category.trim() } : {}),
    ...(critical !== 'same' ? { critical: critical === 'yes' } : {}),
    ...(obsolete !== 'same' ? { obsolete: obsolete === 'yes' } : {}),
  }
  const n = Object.keys(changes).length + (whereUsed.trim() ? 1 : 0)
  const machineList = useLiveQuery(async () => (await db.machines.toArray()).map((m) => m.name).sort(), [], [])

  const apply = async () => {
    setBusy(true)
    const snap = await snapshot(ids)
    const at = Date.now()
    await withReason('Bulk edit', async () => {
      if (Object.keys(changes).length) await db.parts.bulkUpdate(ids.map((key) => ({ key, changes: { ...changes, updatedAt: at } })))
      if (whereUsed.trim()) await linkParts((await machineByName(whereUsed)).id, ids)
    })
    toast(`Updated ${ids.length} parts`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 8000)
    onClose(true)
  }

  const del = async () => {
    setBusy(true)
    const snap = await snapshot(ids)
    await db.transaction('rw', [db.parts, db.photos, db.counts, db.partMachines, db.extraPhotos], async () => {
      await db.partMachines.where('partId').anyOf(ids).delete()
      await db.extraPhotos.where('partId').anyOf(ids).delete()
      await db.parts.bulkDelete(ids)
      await db.photos.bulkDelete(ids)
      await db.counts.where('partId').anyOf(ids).delete()
    })
    toast(`Deleted ${ids.length} parts`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 10000)
    onClose(true)
  }

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Edit selected parts" onClick={(e) => e.target === e.currentTarget && onClose(false)}>
      <div className="sheet-card scroll form">
        <h2>Edit {ids.length} part{ids.length === 1 ? '' : 's'}</h2>
        <p className="muted small">Only what you fill in changes. Blank = leave as is.</p>

        <span className="label">Move to cage</span>
        <div className="seg">
          <button className={cage === '' ? 'on' : ''} onClick={() => setCage('')}>No change</button>
          {CAGES.map((c) => <button key={c} className={cage === c ? 'on' : ''} onClick={() => setCage(c)}>{cageName(settings, c)}</button>)}
        </div>
        <label>Move to location<input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Leave as is" autoCapitalize="characters" autoCorrect="off" /></label>
        <div className="two">
          <label>Vendor<input value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Leave as is" /></label>
          <label>Unit<input value={uom} onChange={(e) => setUom(e.target.value)} placeholder="Leave as is" autoCapitalize="characters" /></label>
        </div>
        <label>Category<input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Leave as is" list="bulk-cats" /><datalist id="bulk-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></label>
        <label>Add to machine<input value={whereUsed} onChange={(e) => setWhereUsed(e.target.value)} placeholder="Leave as is" list="bulk-machines" /><datalist id="bulk-machines">{machineList.map((m) => <option key={m} value={m} />)}</datalist><span className="hint">Existing name or a new one (it gets created)</span></label>
        <span className="label">Critical</span>
        <div className="seg">
          {(['same', 'yes', 'no'] as Tri[]).map((t) => (
            <button key={t} className={critical === t ? 'on' : ''} onClick={() => setCritical(t)}>{t === 'same' ? 'No change' : t === 'yes' ? 'Mark critical' : 'Not critical'}</button>
          ))}
        </div>
        <span className="label">Obsolete</span>
        <div className="seg">
          {(['same', 'yes', 'no'] as Tri[]).map((t) => (
            <button key={t} className={obsolete === t ? 'on' : ''} onClick={() => setObsolete(t)}>{t === 'same' ? 'No change' : t === 'yes' ? 'Obsolete' : 'In use'}</button>
          ))}
        </div>

        <button className="btn primary wide" onClick={apply} disabled={!n || busy}>
          {n ? `Apply ${n} change${n === 1 ? '' : 's'} to ${ids.length} parts` : 'Nothing to change yet'}
        </button>

        {confirmDelete && mcLoses.length > 0 && <p className="warn static small mc-delete-warn">{mcLoses.length} of these Part #s {mcLoses.length === 1 ? 'is' : 'are'} in Maintenance Connection and will go on the <strong>Retire in MC</strong> list. To keep their history here, set Obsolete above instead of deleting.</p>}
        {confirmDelete ? (
          <div className="row-btns">
            <button className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep them</button>
            <button className="btn danger" onClick={del} disabled={busy}>Delete {ids.length}</button>
          </div>
        ) : (
          <button className="btn ghost wide danger-text" onClick={() => setConfirmDelete(true)}>Delete {ids.length} selected…</button>
        )}
        <button className="link center" onClick={() => onClose(false)}>Cancel</button>
      </div>
    </div>
  )
}
