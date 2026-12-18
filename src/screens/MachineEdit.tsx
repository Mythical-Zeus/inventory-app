import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Icon } from '../components/Thumb'
import { db, emptyMachine, natural, type Machine } from '../lib/db'
import { deleteMachine, restoreMachine, saveMachine } from '../lib/machines'
import { back, go } from '../lib/router'
import { toast } from '../lib/toast'

export function MachineEdit({ id }: { id?: string }) {
  const existing = useLiveQuery(() => (id ? db.machines.get(id) : undefined), [id], null)
  const [m, setM] = useState<Machine | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const areas = useLiveQuery(async () => [...new Set((await db.machines.toArray()).map((x) => x.area).filter(Boolean))].sort(natural), [], [])
  const clash = useLiveQuery(async () => {
    const n = m?.name.trim().toLowerCase()
    return n ? db.machines.filter((x) => x.id !== m!.id && x.name.toLowerCase() === n).first() : undefined
  }, [m?.name, m?.id])
  const linked = useLiveQuery(() => (id ? db.partMachines.where('machineId').equals(id).count() : 0), [id], 0)

  useEffect(() => {
    if (m) return
    if (!id) setM(emptyMachine())
    else if (existing) setM(existing)
  }, [id, existing, m])

  if (!m) return <div className="screen" />
  const set = <K extends keyof Machine>(k: K, v: Machine[K]) => setM({ ...m, [k]: v })

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!m.name.trim()) return alert('Give the machine a name.')
    if (clash) return alert(`There's already a machine called “${clash.name}”.`)
    const clean = { ...m, name: m.name.trim().replace(/\s+/g, ' '), area: m.area.trim(), assetNo: m.assetNo.trim(), make: m.make.trim(), model: m.model.trim(), serial: m.serial.trim(), notes: m.notes.trim() }
    await saveMachine(clean)
    if (id) back()
    else go(`/machine/${clean.id}`, true)
  }

  const onDelete = async () => {
    const d = await deleteMachine(m.id)
    go('/equipment', true)
    if (d) toast(`Deleted ${d.machine.name}`, { label: 'Undo', run: () => restoreMachine(d) }, 7000)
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
        <div className="two">
          <label>Make<input value={m.make} onChange={(e) => set('make', e.target.value)} /></label>
          <label>Model<input value={m.model} onChange={(e) => set('model', e.target.value)} autoCapitalize="characters" spellCheck={false} /></label>
        </div>
        <label>Serial #<input value={m.serial} onChange={(e) => set('serial', e.target.value)} autoCapitalize="characters" spellCheck={false} /></label>
        <label>Notes<textarea rows={3} value={m.notes} onChange={(e) => set('notes', e.target.value)} /></label>
        <button type="submit" className="btn primary wide">Save</button>
        {id && (
          <div className="danger-zone">
            {confirmDelete ? (
              <>
                <span>Delete this machine? {linked ? `Its ${linked} part link${linked === 1 ? ' is' : 's are'} removed; the parts stay.` : ''}</span>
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
