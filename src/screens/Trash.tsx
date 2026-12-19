import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon, useBlobUrl } from '../components/Thumb'
import { db, type TrashItem } from '../lib/db'
import { back } from '../lib/router'
import { toast } from '../lib/toast'
import { daysLeftInTrash, dropFromTrash, emptyTrash, restoreFromTrash, TRASH_DAYS } from '../lib/trash'

const KIND: Record<TrashItem['kind'], string> = { part: 'Part', photo: 'Photo', machine: 'Machine', media: 'Machine file' }

function ago(at: number): string {
  const d = Math.floor((Date.now() - at) / 86_400_000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}

function TrashRow({ t }: { t: TrashItem }) {
  const url = useBlobUrl(t.thumb)
  const left = daysLeftInTrash(t)
  return (
    <li className="trash-row">
      <div className="thumb thumb-sm">{url ? <img src={url} alt="" /> : <Icon name={t.kind === 'machine' ? 'wrench' : t.kind === 'part' ? 'box' : 'camera'} />}</div>
      <div className="row-main">
        <div className="row-title truncate">{t.label}</div>
        <div className="row-sub">{KIND[t.kind]} · deleted {ago(t.at)} · {left <= 1 ? 'goes tomorrow' : `goes in ${left} days`}</div>
      </div>
      <button className="btn small" onClick={async () => {
        const why = await restoreFromTrash(t.id!)
        toast(why ?? `${t.label} is back`)
      }}>Restore</button>
      <button className="icon-btn" aria-label={`Delete ${t.label} now`} onClick={() => dropFromTrash(t.id!)}><Icon name="x" size={18} /></button>
    </li>
  )
}

/** Deleted parts, photos and machines from the last 30 days. */
export function Trash() {
  const items = useLiveQuery(() => db.trash.orderBy('at').reverse().toArray(), [])
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Trash</h1>
      </header>
      <p className="muted small">Parts, photos and machines you delete stay here for {TRASH_DAYS} days, then go for good. Parts removed by a Drive sync aren’t here; that screen has its own Undo.</p>
      {items && items.length === 0 && <div className="empty"><Icon name="trash" size={40} /><p>Trash is empty.</p></div>}
      {!!items?.length && (
        <>
          <ul className="list calm trash-list">{items.map((t) => <TrashRow key={t.id} t={t} />)}</ul>
          {confirm ? (
            <div className="danger-zone">
              <span>Delete all {items.length} for good? This can’t be undone.</span>
              <div className="row-btns">
                <button className="btn ghost" onClick={() => setConfirm(false)}>Keep</button>
                <button className="btn danger" onClick={async () => { await emptyTrash(); setConfirm(false) }}>Empty trash</button>
              </div>
            </div>
          ) : (
            <button className="btn ghost danger-text wide" onClick={() => setConfirm(true)}><Icon name="trash" size={18} /> Empty trash</button>
          )}
        </>
      )}
    </div>
  )
}
