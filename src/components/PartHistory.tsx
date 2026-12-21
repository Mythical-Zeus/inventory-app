import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, tidyNum, type Part } from '../lib/db'
import { cageName, useSettings } from '../lib/settings'

interface Item { key: string; at: number; title: string; lines: React.ReactNode[] }

const when = (at: number) => {
  const d = new Date(at)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) }) + ' · ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** Everything that happened to a part, newest first: counts, quantity changes, moves, edits. */
export function PartHistory({ part }: { part: Part }) {
  const settings = useSettings()
  const [all, setAll] = useState(false)
  const items = useLiveQuery(async () => {
    const [changes, counts] = await Promise.all([
      db.history.where('partId').equals(part.id).toArray(),
      db.counts.where('partId').equals(part.id).toArray(),
    ])
    const out: Item[] = []
    for (const c of counts) {
      const d = tidyNum(c.counted - c.expected)
      out.push({
        key: 'c' + c.id, at: c.at, title: 'Counted',
        lines: [d === 0
          ? <span className="ok">✓ {c.counted} matched</span>
          : <span>{c.expected} → <strong>{c.counted}</strong> <span className={d > 0 ? 'plus' : 'minus'}>({d > 0 ? '+' : ''}{d})</span></span>],
      })
    }
    for (const h of changes) {
      out.push({
        key: 'h' + h.id, at: h.at, title: h.reason,
        lines: h.changes.map((c) => {
          const v = (x: string) => (c.field === 'Cage' ? cageName(settings, x as Part['cage']) : x) || '—'
          if (c.field === 'Notes') return <span>Notes changed</span>
          if (c.field === 'Quantity') {
            const d = tidyNum(Number(c.to) - Number(c.from))
            return <span>Qty {c.from} → <strong>{c.to}</strong> <span className={d > 0 ? 'plus' : 'minus'}>({d > 0 ? '+' : ''}{d})</span></span>
          }
          return <span><span className="muted">{c.field}:</span> {v(c.from)} → <strong>{v(c.to)}</strong></span>
        }),
      })
    }
    if (!changes.some((h) => h.changes.length === 0)) out.push({ key: 'created', at: part.createdAt, title: 'Added', lines: [] })
    return out.sort((a, b) => b.at - a.at)
  }, [part.id, part.createdAt, settings], [] as Item[])

  const shown = all ? items : items.slice(0, 6)
  return (
    <>
      <h2 className="section-title">History</h2>
      <ol className="card history">
        {shown.map((it) => (
          <li key={it.key}>
            <div className="hist-head"><strong>{it.title}</strong><span className="muted small">{when(it.at)}</span></div>
            {it.lines.map((l, i) => <div key={i} className="hist-line">{l}</div>)}
          </li>
        ))}
      </ol>
      {items.length > 6 && <button className="link wide-link" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${items.length}`}</button>}
    </>
  )
}
