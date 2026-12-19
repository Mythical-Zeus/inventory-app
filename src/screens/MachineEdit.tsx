import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { fillFromPhoto } from '../lib/fillPhoto'
import { addMachinePhoto, nameplateFields } from '../lib/machineMedia'
import { Icon } from '../components/Thumb'
import { db, emptyMachine, natural, PLATE_FIELDS, withReason, type Machine, type PlateKey } from '../lib/db'
import { deleteMachine, saveMachine } from '../lib/machines'
import { back, go } from '../lib/router'
import { toast } from '../lib/toast'
import { putInTrash, restoreFromTrash } from '../lib/trash'

export function MachineEdit({ id }: { id?: string }) {
  const existing = useLiveQuery(() => (id ? db.machines.get(id) : undefined), [id], null)
  const [m, setM] = useState<Machine | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [retire, setRetire] = useState(true)
  const [reading, setReading] = useState(false)
  const [ratingsOpen, setRatingsOpen] = useState(false)
  const plateRef = useRef<HTMLInputElement>(null)
  const plate = useRef<Blob | undefined>(undefined)
  const areas = useLiveQuery(async () => [...new Set((await db.machines.toArray()).map((x) => x.area).filter(Boolean))].sort(natural), [], [])
  const clash = useLiveQuery(async () => {
    const n = m?.name.trim().toLowerCase()
    return n ? db.machines.filter((x) => x.id !== m!.id && x.name.toLowerCase() === n).first() : undefined
  }, [m?.name, m?.id])
  const linked = useLiveQuery(() => (id ? db.partMachines.where('machineId').equals(id).count() : 0), [id], 0)
  // Parts used on this machine only: candidates to mark obsolete if the machine is gone.
  const onlyHere = useLiveQuery(async () => {
    if (!id) return []
    const mine = (await db.partMachines.where('machineId').equals(id).toArray()).map((l) => l.partId)
    const elsewhere = new Set((await db.partMachines.where('partId').anyOf(mine).toArray()).filter((l) => l.machineId !== id).map((l) => l.partId))
    return mine.filter((p) => !elsewhere.has(p))
  }, [id], [])

  useEffect(() => {
    if (m) return
    if (!id) setM(emptyMachine())
    else if (existing) setM(existing)
  }, [id, existing, m])

  if (id && existing === undefined && !m) return <div className="screen"><div className="empty"><p>Machine not found.</p><button className="btn" onClick={() => go('/equipment', true)}>Equipment</button></div></div>
  if (!m) return <div className="screen" />
  const set = <K extends keyof Machine>(k: K, v: Machine[K]) => setM({ ...m, [k]: v })

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!m.name.trim()) return alert('Give the machine a name.')
    if (clash) return alert(`There's already a machine called “${clash.name}”.`)
    const rated = Object.fromEntries(Object.entries(m.plate ?? {}).map(([k, v]) => [k, (v ?? '').trim()]).filter(([, v]) => v))
    const clean = { ...m, name: m.name.trim().replace(/\s+/g, ' '), area: m.area.trim(), assetNo: m.assetNo.trim(), make: m.make.trim(), model: m.model.trim(), serial: m.serial.trim(), notes: m.notes.trim(), plate: Object.keys(rated).length ? rated : undefined }
    await saveMachine(clean)
    if (plate.current) await addMachinePhoto(clean.id, plate.current)
    if (id) back()
    else go(`/machine/${clean.id}`, true)
  }

  const onDelete = async () => {
    const retired = retire ? onlyHere : []
    const d = await deleteMachine(m.id)
    if (retired.length) await withReason('Machine deleted', () => db.parts.bulkUpdate(retired.map((key) => ({ key, changes: { obsolete: true, updatedAt: Date.now() } }))))
    go('/equipment', true)
    if (!d) return
    const tid = await putInTrash('machine', d.machine.name, { d, retired }, d.media?.find((x) => x.kind === 'photo')?.thumb)
    toast(`Deleted ${d.machine.name}${retired.length ? ` · ${retired.length} part${retired.length === 1 ? '' : 's'} marked obsolete` : ''}`, {
      label: 'Undo',
      run: () => restoreFromTrash(tid),
    }, 8000)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/equipment')} aria-label="Cancel"><Icon name="x" /></button>
        <h1>{id ? 'Edit machine' : 'New machine'}</h1>
        <button className="btn primary small" form="machine-form" type="submit">Save</button>
      </header>
      <form id="machine-form" className="form" onSubmit={onSave}>
        <label>Name
          <input value={m.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Mixer 3, Line 2 conveyor" autoFocus={!id} />
          {clash && <span className="hint off-text">Already used by another machine</span>}
        </label>
        <label>Area / line / building
          <input value={m.area} onChange={(e) => set('area', e.target.value)} list="area-list" placeholder="e.g. Building 2, Line 3" />
          <datalist id="area-list">{areas.map((a) => <option key={a} value={a} />)}</datalist>
        </label>
        <label>Asset # (Maintenance Connection)
          <input value={m.assetNo} onChange={(e) => set('assetNo', e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        </label>
        <button type="button" className="btn wide plate-btn" onClick={() => plateRef.current?.click()} disabled={reading}>
          <Icon name="scan" size={18} /> {reading ? 'Reading nameplate…' : 'Fill from nameplate photo'}
        </button>
        <input ref={plateRef} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setReading(true)
          try {
            const r = await fillFromPhoto(f)
            const got = nameplateFields(r.lines, r.manufacturer)
            plate.current = f
            const filled = (['make', 'model', 'serial'] as const).filter((k) => got[k] && !m[k].trim())
            const addFrame = got.frame && !new RegExp(`\\b${got.frame}\\b`, 'i').test(m.notes)
            // Ratings only go into empty boxes: what's typed already stays.
            const ratings = (Object.keys(got.plate) as PlateKey[]).filter((k) => !m.plate?.[k]?.trim())
            setM((cur) => cur && ({
              ...cur,
              ...Object.fromEntries(filled.map((k) => [k, got[k]!])),
              ...(addFrame ? { notes: [cur.notes.trim(), `Frame ${got.frame}`].filter(Boolean).join('\n') } : {}),
              ...(ratings.length ? { plate: { ...cur.plate, ...Object.fromEntries(ratings.map((k) => [k, got.plate[k]!])) } } : {}),
            }))
            if (ratings.length) { setRatingsOpen(true); filled.push(ratings.map((k) => PLATE_FIELDS.find(([f]) => f === k)![1]).join(', ') as never) }
            if (addFrame) filled.push('frame (in notes)' as never)
            toast(filled.length ? `Filled ${filled.join(', ')}. Check them. The photo will be saved with the machine.` : 'Couldn’t read the nameplate. The photo will still be saved with the machine.')
          } catch {
            toast('Couldn’t read that photo')
          } finally {
            setReading(false)
          }
        }} />
        <div className="two">
          <label>Make<input value={m.make} onChange={(e) => set('make', e.target.value)} /></label>
          <label>Model<input value={m.model} onChange={(e) => set('model', e.target.value)} autoCapitalize="characters" spellCheck={false} /></label>
        </div>
        <label>Serial #<input value={m.serial} onChange={(e) => set('serial', e.target.value)} autoCapitalize="characters" spellCheck={false} /></label>
        <details className="fold plate-fold" open={ratingsOpen || PLATE_FIELDS.some(([k]) => m.plate?.[k])} onToggle={(e) => setRatingsOpen(e.currentTarget.open)}>
          <summary>Nameplate ratings</summary>
          <div className="plate-grid">
            {PLATE_FIELDS.map(([k, label]) => (
              <label key={k}>{label}
                <input value={m.plate?.[k] ?? ''} inputMode="decimal" onChange={(e) => setM({ ...m, plate: { ...m.plate, [k]: e.target.value } })} aria-label={label} />
              </label>
            ))}
          </div>
        </details>
        <label>Notes<textarea rows={3} value={m.notes} onChange={(e) => set('notes', e.target.value)} /></label>
        <button type="submit" className="btn primary wide">Save</button>
        {id && (
          <div className="danger-zone">
            {confirmDelete ? (
              <>
                <span>Delete this machine? {linked ? `Its ${linked} part link${linked === 1 ? ' is' : 's are'} removed; the parts stay.` : ''}</span>
                {onlyHere.length > 0 && (
                  <label className="check-line">
                    <input type="checkbox" checked={retire} onChange={(e) => setRetire(e.target.checked)} />
                    Mark the {onlyHere.length} part{onlyHere.length === 1 ? '' : 's'} used only on this machine as obsolete
                  </label>
                )}
                <div className="row-btns">
                  <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep</button>
                  <button type="button" className="btn danger" onClick={onDelete}>Delete</button>
                </div>
              </>
            ) : (
              <button type="button" className="btn ghost danger-text" onClick={() => setConfirmDelete(true)}><Icon name="trash" size={18} /> Delete machine</button>
            )}
          </div>
        )}
      </form>
    </div>
  )
}
