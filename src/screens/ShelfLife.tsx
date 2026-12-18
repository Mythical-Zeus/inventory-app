import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, isActive, type Part } from '../lib/db'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { daysLeft, lifeStatus, lifeText, type Life } from '../lib/shelflife'

const GROUPS: [Life, string][] = [['expired', 'Expired'], ['soon', 'Within 30 days'], ['later', 'Within 90 days'], ['ok', 'Later']]

/** Parts with a use-by date, soonest first. */
export function ShelfLife() {
  const settings = useSettings()
  const parts = useLiveQuery(async () => (await db.parts.filter((p) => isActive(p) && !!p.useBy).toArray())
    .map((p) => ({ p, d: daysLeft(p.useBy!) }))
    .filter((x): x is { p: Part; d: number } => x.d !== undefined)
    .sort((a, b) => a.d - b.d), [])
  const [showLater, setShowLater] = useState(false)
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack"><h1>Shelf life</h1><span>{parts ? `${parts.length} part${parts.length === 1 ? '' : 's'} with a use-by date` : '…'}</span></div>
      </header>
      {parts && parts.length === 0 && (
        <div className="empty"><Icon name="clock" size={40} /><p>No use-by dates yet.</p><p className="muted small">Open a part that ages on the shelf (O-rings, seals, adhesives, sealants, batteries), tap Edit and set <strong>Use by</strong>, or work it out from the cure date on the bag.</p></div>
      )}
      {GROUPS.map(([g, title]) => {
        const list = (parts ?? []).filter((x) => lifeStatus(x.d) === g)
        if (!list.length) return null
        const hidden = g === 'ok' && !showLater
        return (
          <section key={g}>
            <h2 className={`section-title life-${g}`}>{title} ({list.length})</h2>
            {hidden ? <button className="btn ghost wide" onClick={() => setShowLater(true)}>Show {list.length}</button> : (
              <ul className="list">
                {list.map(({ p, d }) => (
                  <li key={p.id}>
                    <button className="row" onClick={() => go(`/part/${p.id}`)}>
                      <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
                      <div className="row-main">
                        <div className="row-title">{p.partNumber || p.description}</div>
                        <div className="row-sub">{p.description}</div>
                        <div className="row-meta"><span className={`life-${g}`}>{lifeText(d)}</span><span>{new Date(p.useBy + 'T00:00').toLocaleDateString()}</span><span>{cageName(settings, p.cage)}{p.location ? ` · ${p.location}` : ''}</span></div>
                      </div>
                      <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
      {parts && parts.length > 0 && <p className="muted small pad">When you replace old stock with new, open the part and change its use-by date.</p>}
    </div>
  )
}
