import { useDesc } from '../lib/caseText'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { PartPicker } from '../components/Pickers'
import { NfcButton } from '../components/NfcButton'
import { ShelfPhoto } from '../components/ShelfPhoto'
import { shelfUrl } from '../lib/labels'
import { toast } from '../lib/toast'
import { Icon, Thumb } from '../components/Thumb'
import { CAGES, db, natural, restoreSnapshot, snapshot, startRun, withReason, type Cage } from '../lib/db'
import { back, enc, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

/** What should be on one shelf. Opened by scanning a shelf label. */
export function Shelf({ cage, loc, count }: { cage: string; loc: string; count?: boolean }) {
  const settings = useSettings()
  const valid = (CAGES as readonly string[]).includes(cage)
  const parts = useLiveQuery(
    async () => (await db.parts.where('cage').equals(cage).toArray()).filter((p) => p.location.trim().toLowerCase() === loc.trim().toLowerCase()).sort((a, b) => natural(a.partNumber, b.partNumber)),
    [cage, loc],
  )

  // Where each part here is used: machine names, for the rows.
  const usedOn = useLiveQuery(async () => {
    if (!parts?.length) return new Map<string, string[]>()
    const links = await db.partMachines.where('partId').anyOf(parts.map((p) => p.id)).toArray()
    const machines = new Map((await db.machines.bulkGet([...new Set(links.map((l) => l.machineId))])).filter((m) => !!m).map((m) => [m!.id, m!.name]))
    const m = new Map<string, string[]>()
    for (const l of links) { const n = machines.get(l.machineId); if (n) m.set(l.partId, [...(m.get(l.partId) ?? []), n].sort(natural)) }
    return m
  }, [parts])
  const desc = useDesc()
  const noPhoto = parts?.filter((p) => !p.hasPhoto).length ?? 0

  const [picking, setPicking] = useState(false)
  const moveHere = async (ids: string[]) => {
    setPicking(false)
    const snap = await snapshot(ids)
    const at = Date.now()
    const target = parts?.[0]?.location.trim() || loc
    await withReason('Moved', () => db.parts.bulkUpdate(ids.map((key) => ({ key, changes: { cage: cage as Cage, location: target, updatedAt: at } }))))
    toast(`Moved ${ids.length} part${ids.length === 1 ? '' : 's'} here`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 8000)
  }

  const countShelf = async (voice = false, replace = false) => {
    const run = await startRun(cage as Cage)
    if (voice) { sessionStorage.setItem('inv.voice', '1'); sessionStorage.setItem('inv.voiceCard', '1') }
    go(`/count/${run.id}/loc/${enc(parts?.[0]?.location.trim() || loc)}`, replace)
  }
  // A count card (shelf label made with "QR starts a voice count"): straight into counting this shelf, mic on.
  useEffect(() => {
    if (count && valid && parts?.length) countShelf(true, true)
  }, [count, valid, !!parts?.length]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/parts')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1 className="truncate">{loc}</h1>
          <span>{valid ? cageName(settings, cage as Cage) : 'Unknown cage'} · {parts?.length ?? '…'} parts</span>
        </div>
      </header>

      {valid && <ShelfPhoto cage={cage as Cage} loc={parts?.[0]?.location.trim() || loc} />}

      <ul className="list calm">
        {parts?.map((p) => (
          <li key={p.id}>
            <button className="row" onClick={() => go(`/part/${p.id}`)}>
              {p.hasPhoto && <Thumb partId={p.id} hasPhoto />}
              <div className="row-main">
                <div className="row-title row-desc">{desc(p.description) || p.partNumber}</div>
                <div className="row-sub">{(p.description ? p.partNumber : p.manufacturer) || '—'}</div>
                {!!usedOn?.get(p.id)?.length && <div className="row-meta used-on"><Icon name="wrench" size={14} /><span>{usedOn.get(p.id)!.join(', ')}</span></div>}
              </div>
              <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
            </button>
          </li>
        ))}
      </ul>
      {parts && parts.length === 0 && <div className="empty"><p>Nothing is listed on this shelf.</p>{valid && <p className="muted small">Tap <strong>Move parts here</strong> to put parts on it.</p>}</div>}

      {valid && (
        <>
          {!!parts?.length && <button className="btn primary wide shelf-count" onClick={() => countShelf()}><Icon name="check" size={18} /> Count shelf</button>}
          <div className="row-btns wrap">
            <button className="btn" onClick={() => setPicking(true)}><Icon name="box" size={18} /> Move parts here</button>
            <button className="btn" onClick={() => go(`/new?cage=${cage}&loc=${enc(loc)}`)}><Icon name="plus" size={18} /> New part</button>
            {noPhoto > 0 && <button className="btn shelf-walk" onClick={() => go(`/photowalk?cage=${cage}&loc=${enc(parts?.[0]?.location.trim() || loc)}`)}><Icon name="camera" size={18} /> Photo walk ({noPhoto})</button>}
            <NfcButton url={shelfUrl(cage, parts?.[0]?.location.trim() || loc)} what="this shelf" />
          </div>
        </>
      )}
      {picking && <PartPicker title={`Move to ${loc}`} verb="Move" alreadyText="Already on this shelf" already={new Set(parts?.map((p) => p.id))} onDone={moveHere} onClose={() => setPicking(false)} />}
    </div>
  )
}
