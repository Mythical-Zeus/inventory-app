import { useHideOnScroll } from '../lib/useHideOnScroll'
import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useDeferredValue, useState } from 'react'
import { TabBar } from '../components/TabBar'
import { Icon } from '../components/Thumb'
import { db, natural } from '../lib/db'
import { go } from '../lib/router'

/** Machines and lines, each with its spare parts. */
export function Equipment() {
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query.trim().toLowerCase())

  const data = useLiveQuery(async () => {
    const [machines, links, parts] = await Promise.all([db.machines.toArray(), db.partMachines.toArray(), db.parts.toArray()])
    const byId = new Map(parts.map((p) => [p.id, p]))
    const stats = new Map<string, { parts: number; critical: number; out: number }>()
    for (const l of links) {
      const p = byId.get(l.partId)
      if (!p || p.obsolete) continue
      const s = stats.get(l.machineId) ?? { parts: 0, critical: 0, out: 0 }
      s.parts++
      if (p.critical) s.critical++
      if (p.quantity <= 0) s.out++
      stats.set(l.machineId, s)
    }
    return { machines: machines.sort((a, b) => natural(a.area || '\uffff', b.area || '\uffff') || natural(a.name, b.name)), stats }
  }, [])

  const fabHidden = useHideOnScroll()
  const shown = (data?.machines ?? []).filter((m) => !q || [m.name, m.area, m.assetNo, m.make, m.model, m.serial].join(' ').toLowerCase().includes(q))

  return (
    <div className="screen with-tabs">
      <header className="topbar"><h1>Equipment</h1></header>

      {data && data.machines.length > 0 && (
        <div className="search">
          <Icon name="search" size={20} />
          <input type="search" placeholder="Find a machine, line or asset #" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" spellCheck={false} />
        </div>
      )}

      {data && data.machines.length === 0 && (
        <div className="empty">
          <Icon name="wrench" size={44} />
          <p>No machines yet.</p>
          <p className="muted">Add a machine or line, then attach the spare parts it uses. You can also attach machines from any part (Edit → Used on).</p>
        </div>
      )}

      <ul className="list calm">
        {shown.map((m, i) => {
          const s = data!.stats.get(m.id)
          const head = !q && (i === 0 || shown[i - 1].area !== m.area)
          return (
            <Fragment key={m.id}>
              {head && <li className="shelf-head"><Icon name="pin" size={16} /><strong>{m.area || 'No area'}</strong></li>}
              <li>
                <button className="row simple" onClick={() => go(`/machine/${m.id}`)}>
                  <Icon name="wrench" />
                  <div className="row-main">
                    <div className="row-title">{m.name}</div>
                    {(m.assetNo || m.make || m.model) && <div className="row-sub">{[m.assetNo && `Asset ${m.assetNo}`, [m.make, m.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</div>}
                    <div className="row-meta">
                      <span>{s?.parts ?? 0} part{s?.parts === 1 ? '' : 's'}</span>
                      {!!s?.critical && <span className="crit-text">· {s.critical} critical</span>}
                      {!!s?.out && <span className="off-text">· {s.out} out of stock</span>}
                    </div>
                  </div>
                  <Icon name="chevron" />
                </button>
              </li>
            </Fragment>
          )
        })}
      </ul>
      {q && shown.length === 0 && <div className="empty"><p>No machine matches “{query}”.</p><p className="muted small">Try the asset # or one word of the name, or tap <strong>+</strong> to add it.</p></div>}

      <button className={`fab ${fabHidden ? 'hide' : ''}`} onClick={() => go('/machine/new')} aria-label="Add machine"><Icon name="plus" size={28} /></button>
      <TabBar active="equipment" />
    </div>
  )
}
