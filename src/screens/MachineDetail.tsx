import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { PartPicker } from '../components/Pickers'
import { NfcButton } from '../components/NfcButton'
import { MachineMediaSection } from '../components/MachineMedia'
import { LubeSection } from '../components/LubeSection'
import { findFrame } from '../lib/sizes'
import { machineUrl } from '../lib/labels'
import { Icon, Thumb } from '../components/Thumb'
import { byLocation, db, locKey, natural, PLATE_FIELDS, type Part, type PartMachine } from '../lib/db'
import { linkParts, relink, unlink, updateLink } from '../lib/machines'
import { standInsOf } from '../lib/standins'
import { back, go } from '../lib/router'
import { cageName, useSettings, type Settings } from '../lib/settings'
import { toast } from '../lib/toast'
import { shareOrDownload, stamp } from '../lib/files'
import { ManualImport } from '../components/ManualImport'

export function MachineDetail({ id }: { id: string }) {
  const settings = useSettings()
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [sheetBusy, setSheetBusy] = useState(false)
  const [manual, setManual] = useState(false)
  const printSheet = async () => {
    setSheetBusy(true)
    try {
      const { machineSheetPdf } = await import('../lib/machineSheet')
      const r = await machineSheetPdf(settings, id)
      const how = await shareOrDownload(r.blob, `Spares_${r.name.replace(/[^\w-]+/g, '_')}_${stamp()}.pdf`, `${r.name} spare parts`)
      if (how !== 'cancelled') toast(`Spares sheet ${how === 'shared' ? 'shared' : 'saved to Downloads'} (${r.parts} part${r.parts === 1 ? '' : 's'})`)
    } catch (e) { toast(`Couldn't make the sheet: ${(e as Error).message}`) }
    setSheetBusy(false)
  }
  const data = useLiveQuery(async () => {
    const machine = await db.machines.get(id)
    if (!machine) return { machine }
    const links = await db.partMachines.where('machineId').equals(id).toArray()
    const parts = await db.parts.bulkGet(links.map((l) => l.partId))
    const rows = links
      .map((link, i) => ({ link, part: parts[i] }))
      .filter((r): r is { link: PartMachine; part: Part } => !!r.part)
      .sort((a, b) => a.part.cage.localeCompare(b.part.cage) || byLocation(locKey(a.part), locKey(b.part)) || natural(a.part.partNumber, b.part.partNumber))
    // Out-of-stock parts: what can be used instead, if it has some.
    const subIds = [...new Set(rows.flatMap((r) => (r.part.quantity <= 0 ? r.part.standIns ?? [] : [])))]
    const subs = new Map((await db.parts.bulkGet(subIds)).filter((p): p is Part => !!p).map((p) => [p.id, p]))
    const standIn = new Map(rows.flatMap((r) => {
      const best = r.part.quantity <= 0 ? standInsOf(r.part, subs).filter((p) => p.quantity > 0 && !p.obsolete).sort((a, b) => b.quantity - a.quantity)[0] : undefined
      return best ? [[r.part.id, best] as const] : []
    }))
    return { machine, rows, standIn }
  }, [id])

  if (!data) return <div className="screen" />
  const { machine, rows, standIn } = data
  if (!machine || !rows) return <div className="screen"><div className="empty"><p>Machine not found.</p><button className="btn" onClick={() => go('/equipment', true)}>Equipment</button></div></div>

  const frame = findFrame(`${machine.model} ${machine.notes} ${machine.name}`)
  const critical = rows.filter((r) => r.part.critical).length
  const out = rows.filter((r) => r.part.quantity <= 0).length
  const facts = [
    ['Asset #', machine.assetNo],
    ['Make', machine.make],
    ['Model', machine.model],
    ['Serial', machine.serial],
    ...PLATE_FIELDS.map(([k, label]) => [label, machine.plate?.[k] ?? '']),
  ].filter(([, v]) => v)

  const add = async (ids: string[]) => {
    setPicking(false)
    const n = await linkParts(id, ids)
    toast(`Added ${n} part${n === 1 ? '' : 's'} to ${machine.name}`)
  }

  const remove = async (partId: string, pn: string) => {
    const l = await unlink(partId, id)
    if (l) toast(`Removed ${pn || 'part'}`, { label: 'Undo', run: () => relink(l) }, 6000)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/equipment')} aria-label="Back"><Icon name="back" /></button>
        <h1 className="truncate">{machine.name}</h1>
        <button className="icon-btn" onClick={() => shareList(machine.name, rows, settings)} aria-label="Share parts list" disabled={!rows.length}><Icon name="share" /></button>
        <button className="icon-btn" onClick={() => go(`/machine/${id}/edit`)} aria-label="Edit machine"><Icon name="edit" /></button>
      </header>

      <section className="card hero">
        {machine.area && <div className="loc"><Icon name="pin" size={18} /><span>{machine.area}</span></div>}
        {facts.length > 0 && (
          <div className="fields compact">
            {facts.map(([k, v]) => <div key={k} className="field-row"><span className="muted">{k}</span><span>{v}</span></div>)}
          </div>
        )}
        {machine.notes && <p className="notes">{machine.notes}</p>}
        {frame && (
          <button className="frame-line" onClick={() => go(`/sizes?q=${encodeURIComponent(frame.code)}`)}>
            <span className="size-kind">Motor frame {frame.code}</span>
            <span className="small">{frame.facts.filter(([k]) => /^(Shaft dia|Keyway|C-face)/.test(k)).map(([k, v]) => `${k.replace(/ \(.\)$/, '')} ${v.split(' (')[0]}`).join(' · ')} <span className="accent">›</span></span>
          </button>
        )}
        <div className="machine-stats">
          <div><strong>{rows.length}</strong><span>spare parts</span></div>
          <div className={critical ? 'bad' : ''}><strong>{critical}</strong><span>critical</span></div>
          <div className={out ? 'bad' : ''}><strong>{out}</strong><span>out of stock</span></div>
        </div>
      </section>

      <button className="btn primary wide machine-add" onClick={() => setPicking(true)}><Icon name="plus" size={20} /> Add parts from inventory</button>
      <div className="row-btns">
        <button className="btn" onClick={() => go(`/new?machine=${id}`)}><Icon name="box" size={18} /> New part</button>
        <button className="btn" onClick={() => go(`/labels?machines=${id}`)} aria-label="Machine label"><Icon name="qr" size={18} /> Label</button>
        <NfcButton url={machineUrl(id)} what="this machine's parts list" />
      </div>
      <div className="row-btns wrap machine-tools">
        <button className="btn" disabled={sheetBusy} onClick={printSheet}><Icon name="file" size={18} /> {sheetBusy ? 'Making…' : 'Spares sheet'}</button>
        <button className="btn" onClick={() => setManual(true)}><Icon name="upload" size={18} /> From a manual…</button>
        <button className="btn" onClick={() => go(`/findphoto?machine=${encodeURIComponent(id)}`)}><Icon name="camera" size={18} /> By photo…</button>
      </div>

      {rows.length > 0 && (
        <div className="select-bar">
          <span className="muted">In shelf order, for picking</span>
          <button className="link" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit list'}</button>
        </div>
      )}

      <ul className="list">
        {rows.map(({ link, part }, i) => {
          const head = i === 0 || rows[i - 1].part.cage !== part.cage || locKey(rows[i - 1].part) !== locKey(part)
          return (
            <li key={link.id} className={editing ? 'link-item' : ''}>
              {head && !editing && <div className="shelf-head"><Icon name="pin" size={16} /><span className="tag">{cageName(settings, part.cage)}</span><strong>{locKey(part)}</strong></div>}
              <div className="row-wrap">
                <button className="row" onClick={() => go(`/part/${part.id}`)}>
                  <Thumb partId={part.id} hasPhoto={part.hasPhoto} />
                  <div className="row-main">
                    <div className="row-title">{part.partNumber || <span className="muted">No part #</span>}{part.critical && <span className="crit-dot" aria-label="Critical" />}</div>
                    <div className="row-sub">{part.description || part.manufacturer || '—'}</div>
                    {!editing && standIn?.get(part.id) && <div className="used-for standin-line">Use instead: <strong>{standIn.get(part.id)!.partNumber || standIn.get(part.id)!.description}</strong> · {standIn.get(part.id)!.quantity} on {standIn.get(part.id)!.location || cageName(settings, standIn.get(part.id)!.cage)}</div>}
                    {(link.qty || link.note || editing) && <div className="used-for">{[link.qty && `Uses ${link.qty}`, link.note].filter(Boolean).join(' · ') || (editing ? `${cageName(settings, part.cage)} · ${locKey(part)}` : '')}</div>}
                  </div>
                  <div className={`row-qty ${part.quantity <= 0 ? 'qty-zero' : ''}`}><strong>{part.quantity}</strong><span>{part.uom}</span></div>
                </button>
              </div>
              {editing && (
                <div className="link-edit">
                  <input className="qty" defaultValue={link.qty} placeholder="Uses" aria-label="How many the machine uses" onBlur={(e) => e.target.value !== link.qty && updateLink(link.id!, { qty: e.target.value.trim() })} />
                  <input className="note" defaultValue={link.note} placeholder="Where (e.g. drive end)" aria-label="Where on the machine" onBlur={(e) => e.target.value !== link.note && updateLink(link.id!, { note: e.target.value.trim() })} />
                  <button className="icon-btn small" onClick={() => remove(part.id, part.partNumber)} aria-label={`Remove ${part.partNumber}`}><Icon name="trash" size={18} /></button>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {rows.length === 0 && (
        <div className="empty">
          <p>No parts attached yet.</p>
          <p className="muted">Tap <strong>Add parts</strong> to pick from your inventory, or <strong>New part</strong> to add one that's not in the app yet.</p>
        </div>
      )}

      <LubeSection machineId={id} />

      <MachineMediaSection machineId={id} />

      {manual && <ManualImport machineId={id} already={new Set(rows.map((r) => r.part.id))} onClose={() => setManual(false)} />}
      {picking && <PartPicker already={new Set(rows.map((r) => r.part.id))} onDone={add} onClose={() => setPicking(false)} />}
    </div>
  )
}

async function shareList(name: string, rows: { link: PartMachine; part: Part }[], s: Settings) {
  const text = [`Spare parts for ${name}:`, ...rows.map(({ link, part: p }) =>
    `• ${p.partNumber || p.description}${p.description && p.partNumber ? ` — ${p.description}` : ''} | ${cageName(s, p.cage)} ${p.location} | ${p.quantity} ${p.uom} on hand${link.qty ? ` | uses ${link.qty}` : ''}${link.note ? ` (${link.note})` : ''}`)].join('\n')
  try {
    if (navigator.share) return await navigator.share({ text, title: name })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
  }
  try { await navigator.clipboard.writeText(text); toast('Parts list copied') } catch { toast("Couldn't share or copy on this device") }
}
