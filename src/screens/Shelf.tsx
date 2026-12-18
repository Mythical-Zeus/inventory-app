import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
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
export function Shelf({ cage, loc }: { cage: string; loc: string }) {
  const settings = useSettings()
  const valid = (CAGES as readonly string[]).includes(cage)
  const parts = useLiveQuery(
    async () => (await db.parts.where('cage').equals(cage).toArray()).filter((p) => p.location.trim().toLowerCase() === loc.trim().toLowerCase()).sort((a, b) => natural(a.partNumber, b.partNumber)),
    [cage, loc],
  )

  const [picking, setPicking] = useState(false)
  const moveHere = async (ids: string[]) => {
    setPicking(false)
    const snap = await snapshot(ids)
    const at = Date.now()
    const target = parts?.[0]?.location.trim() || loc
    await withReason('Moved', () => db.parts.bulkUpdate(ids.map((key) => ({ key, changes: { cage: cage as Cage, location: target, updatedAt: at } }))))
    toast(`Moved ${ids.length} part${ids.length === 1 ? '' : 's'} here`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 8000)
  }

  const countShelf = async () => {
    const run = await startRun(cage as Cage)
    go(`/count/${run.id}/loc/${enc(parts?.[0]?.location.trim() || loc)}`)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1 className="truncate">{loc}</h1>
          <span>{valid ? cageName(settings, cage as Cage) : 'Unknown cage'} · {parts?.length ?? '…'} parts</span>
        </div>
      </header>

      {valid && <ShelfPhoto cage={cage as Cage} loc={parts?.[0]?.location.trim() || loc} />}

      <ul className="list">
        {parts?.map((p) => (
          <li key={p.id}>
            <button className="row" onClick={() => go(`/part/${p.id}`)}>
              <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
              <div className="row-main">
                <div className="row-title">{p.partNumber || p.description}</div>
                <div className="row-sub">{p.description || p.manufacturer || '—'}</div>
              </div>
              <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
            </button>
          </li>
        ))}
      </ul>
      {parts && parts.length === 0 && <div className="empty"><p>Nothing is listed on this shelf.</p></div>}

      {valid && (
        <>
          {!!parts?.length && <button className="btn primary wide shelf-count" onClick={countShelf}><Icon name="check" size={18} /> Count shelf</button>}
          <div className="row-btns wrap">
            <button className="btn" onClick={() => setPicking(true)}><Icon name="box" size={18} /> Move parts here</button>
            <button className="btn" onClick={() => go(`/new?cage=${cage}&loc=${enc(loc)}`)}><Icon name="plus" size={18} /> New part</button>
            <NfcButton url={shelfUrl(cage, parts?.[0]?.location.trim() || loc)} what="this shelf" />
          </div>
        </>
      )}
      {picking && <PartPicker title={`Move to ${loc}`} verb="Move" alreadyText="Already on this shelf" already={new Set(parts?.map((p) => p.id))} onDone={moveHere} onClose={() => setPicking(false)} />}
    </div>
  )
}
