import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/Thumb'
import { db, natural, type LubePoint, type Machine, type Part } from '../lib/db'
import { back, go } from '../lib/router'

/** Every lube point, grouped by oil or grease: what to stock and where it goes. */
export function Lube() {
  const data = useLiveQuery(async () => {
    const [points, machines] = await Promise.all([db.lube.toArray(), db.machines.toArray()])
    const byId = new Map(machines.map((m) => [m.id, m]))
    const partIds = [...new Set(points.map((p) => p.partId).filter((x): x is string => !!x))]
    const parts = new Map((await db.parts.bulkGet(partIds)).filter((p): p is Part => !!p).map((p) => [p.id, p]))
    const groups = new Map<string, { name: string; part?: Part; rows: { l: LubePoint; m?: Machine }[] }>()
    for (const l of points) {
      // Points linked to the same stocked part group together, however the name was typed.
      const part = l.partId ? parts.get(l.partId) : undefined
      const name = part ? (part.partNumber && part.description ? `${part.partNumber} — ${part.description}` : part.partNumber || part.description) : l.lubricant.trim() || 'Not set'
      const k = part ? 'p:' + part.id : name.toLowerCase()
      const g = groups.get(k) ?? { name, part, rows: [] }
      g.rows.push({ l, m: byId.get(l.machineId) })
      groups.set(k, g)
    }
    const list = [...groups.values()].sort((a, b) => (a.name === 'Not set' ? 1 : b.name === 'Not set' ? -1 : b.rows.length - a.rows.length || natural(a.name, b.name)))
    for (const g of list) g.rows.sort((a, b) => natural(a.m?.name ?? '', b.m?.name ?? '') || natural(a.l.point, b.l.point))
    return { list, total: points.length, machines: new Set(points.map((p) => p.machineId)).size }
  }, [])
  const [q, setQ] = useState('')
  const t = q.trim().toLowerCase()
  const shown = data?.list.filter((g) => !t || g.name.toLowerCase().includes(t) || g.rows.some(({ l, m }) => `${m?.name} ${m?.area} ${l.point}`.toLowerCase().includes(t)))
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack"><h1>Lube chart</h1><span>{data ? `${data.total} point${data.total === 1 ? '' : 's'} on ${data.machines} machine${data.machines === 1 ? '' : 's'} · ${data.list.length} lubricant${data.list.length === 1 ? '' : 's'}` : '…'}</span></div>
      </header>
      {data && data.total === 0 ? (
        <div className="empty"><Icon name="drop" size={40} /><p>No lube points yet.</p><p className="muted small">Open a machine in the Equipment tab and tap <strong>Add point</strong> under Lubrication. This page then lists each oil and grease with every machine that takes it.</p><button className="btn" onClick={() => go('/equipment')}>Go to Equipment</button></div>
      ) : (
        <>
          <div className="search"><Icon name="search" size={20} /><input type="search" placeholder="Lubricant, machine or point" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search lube chart" /></div>
          {shown?.map((g) => (
            <section key={g.name} className="card lube-group">
              <div className="lube-group-head">
                <Icon name="drop" size={18} />
                <strong>{g.name}</strong>
                <span className="muted small">{g.rows.length} point{g.rows.length === 1 ? '' : 's'}</span>
              </div>
              {g.part ? <button className="link small" onClick={() => go(`/part/${g.part!.id}`)}>In stock: {g.part.partNumber || g.part.description} · {g.part.quantity} {g.part.uom} ›</button> : g.name !== 'Not set' && <span className="muted small">Not linked to a stocked part</span>}
              <ul className="mini-list">
                {g.rows.map(({ l, m }) => (
                  <li key={l.id}>
                    <button onClick={() => go(`/machine/${l.machineId}`)}>
                      <span><strong>{m?.name ?? 'Deleted machine'}</strong>{l.point ? ` · ${l.point}` : ''}</span>
                      <span className="muted small">{[l.amount, l.interval].filter(Boolean).join(' · ')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  )
}
