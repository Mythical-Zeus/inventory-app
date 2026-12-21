import { useLiveQuery } from 'dexie-react-hooks'
import { PartRow } from '../components/PartRow'
import { Icon } from '../components/Thumb'
import { LONG_DAYS } from '../lib/borrow'
import { db } from '../lib/db'
import { back } from '../lib/router'

const days = (t: number) => Math.floor((Date.now() - t) / 86_400_000)

/** Every part someone has (lent without a work order), the longest out first. */
export function Lent() {
  const rows = useLiveQuery(async () => (await db.parts.filter((p) => !!p.borrowed?.length).toArray())
    .map((p) => ({ p, oldest: Math.min(...p.borrowed!.map((b) => b.at)) }))
    .sort((a, b) => a.oldest - b.oldest), [])
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack"><h1>Lent out</h1><span>{rows ? `${rows.length} part${rows.length === 1 ? '' : 's'}` : '…'}</span></div>
      </header>
      {rows?.length === 0 && <div className="empty"><Icon name="check" size={40} /><p>Nothing lent out.</p><p className="muted small">On a part, tap <strong>Lend</strong> when someone takes it without a work order.</p></div>}
      <ul className="list calm">
        {rows?.map(({ p }) => (
          <PartRow key={p.id} part={p} sub={[p.partNumber, ...p.borrowed!.map((b) => `${b.qty} with ${b.who} · ${days(b.at)}d`)].filter(Boolean).join(' · ')}
            meta={p.borrowed!.some((b) => days(b.at) >= LONG_DAYS) ? <span className="warn-text small">Over a week</span> : undefined} />
        ))}
      </ul>
    </div>
  )
}
