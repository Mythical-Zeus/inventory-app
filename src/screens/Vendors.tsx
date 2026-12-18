import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Icon } from '../components/Thumb'
import { db, natural, type Vendor as V } from '../lib/db'
import { back, enc, go } from '../lib/router'
import { toast } from '../lib/toast'

const blank = (name: string): V => ({ name, contact: '', phone: '', email: '', website: '', notes: '' })
/** "Grainger", "GRAINGER" and "grainger " are one vendor. */
const vkey = (n: string) => n.trim().toLowerCase().replace(/\s+/g, ' ')

export function Vendors() {
  const data = useLiveQuery(async () => {
    const [vendors, parts] = await Promise.all([db.vendors.toArray(), db.parts.toArray()])
    const count = new Map<string, number>()
    // Shown name: the saved vendor's spelling, else the most used one on parts.
    const spell = new Map<string, Map<string, number>>()
    for (const p of parts) {
      const k = vkey(p.vendor ?? '')
      if (!k) continue
      count.set(k, (count.get(k) ?? 0) + 1)
      const m = spell.get(k) ?? new Map<string, number>()
      m.set(p.vendor.trim(), (m.get(p.vendor.trim()) ?? 0) + 1)
      spell.set(k, m)
    }
    const byKey = new Map(vendors.map((v) => [vkey(v.name), v]))
    const keys = new Set([...byKey.keys(), ...count.keys()])
    const nameOf = (k: string) => byKey.get(k)?.name ?? [...spell.get(k)!].sort((a, b) => b[1] - a[1])[0][0]
    return [...keys].map((k) => ({ name: nameOf(k), v: byKey.get(k), parts: count.get(k) ?? 0 })).sort((a, b) => natural(a.name, b.name))
  }, [])
  const [adding, setAdding] = useState('')

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = adding.trim()
    if (!n) return
    const same = await db.vendors.filter((v) => vkey(v.name) === vkey(n)).first()
    if (!same) await db.vendors.add(blank(n))
    setAdding('')
    go(`/vendor/${enc(same?.name ?? n)}`)
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Vendors</h1>
      </header>
      <form className="todo-add-row" onSubmit={add}>
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New vendor name…" />
        <button className="confirm" type="submit" aria-label="Add vendor"><Icon name="plus" size={24} /></button>
      </form>
      <ul className="list stack-top">
        {data?.map(({ name, v, parts }) => (
          <li key={name}>
            <button className="row simple" onClick={() => go(`/vendor/${enc(name)}`)}>
              <Icon name="truck" />
              <div className="row-main">
                <div className="row-title">{name}</div>
                <div className="row-sub">{[v?.phone, `${parts} part${parts === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</div>
              </div>
              <Icon name="chevron" />
            </button>
          </li>
        ))}
      </ul>
      {data && data.length === 0 && <div className="empty"><p>No vendors yet.</p><p className="muted">Add one here, or type a vendor on a part.</p></div>}
    </div>
  )
}

export function VendorDetail({ name }: { name: string }) {
  const stored = useLiveQuery(async () => (await db.vendors.get(name)) ?? (await db.vendors.filter((v) => vkey(v.name) === vkey(name)).first()), [name], null)
  const parts = useLiveQuery(async () => (await db.parts.toArray()).filter((p) => vkey(p.vendor ?? '') === vkey(name)).sort((a, b) => natural(a.partNumber, b.partNumber)), [name])
  const [v, setV] = useState<V>()

  useEffect(() => {
    if (stored !== null && !v) setV(stored ?? blank(name))
  }, [stored, v, name])

  if (!v) return <div className="screen" />
  const set = (k: keyof V, val: string) => setV({ ...v, [k]: val })
  const save = () => db.vendors.put(v)

  const del = async () => {
    const old = stored ?? undefined
    if (old) await db.vendors.delete(old.name)
    back('/vendors')
    if (old) toast(`Removed ${name}`, { label: 'Undo', run: () => db.vendors.put(old) }, 6000)
  }

  const web = v.website && (/^https?:/i.test(v.website) ? v.website : `https://${v.website}`)

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/vendors')} aria-label="Back"><Icon name="back" /></button>
        <h1 className="truncate">{name}</h1>
      </header>

      {(v.phone || v.email || web) && (
        <div className="row-btns wrap contact-btns">
          {v.phone && <a className="btn primary" href={`tel:${v.phone.replace(/[^\d+]/g, '')}`}><Icon name="phone" size={18} /> Call</a>}
          {v.email && <a className="btn" href={`mailto:${v.email}`}><Icon name="mail" size={18} /> Email</a>}
          {web && <a className="btn" href={web} target="_blank" rel="noreferrer">Website</a>}
        </div>
      )}

      <div className="card form" onBlur={save}>
        <label>Contact person<input value={v.contact} onChange={(e) => set('contact', e.target.value)} /></label>
        <label>Phone<input type="tel" inputMode="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} /></label>
        <label>Email<input type="email" inputMode="email" value={v.email} onChange={(e) => set('email', e.target.value)} autoCapitalize="off" /></label>
        <label>Website<input type="url" inputMode="url" value={v.website} onChange={(e) => set('website', e.target.value)} autoCapitalize="off" /></label>
        <label>Notes (account #, terms…)<textarea rows={3} value={v.notes} onChange={(e) => set('notes', e.target.value)} /></label>
      </div>

      <h2 className="section-title">Parts from {name} ({parts?.length ?? 0})</h2>
      <ul className="list stack-top">
        {parts?.map((p) => (
          <li key={p.id}>
            <button className="row simple" onClick={() => go(`/part/${p.id}`)}>
              <div className="row-main">
                <div className="row-title">{p.partNumber || p.description}</div>
                <div className="row-sub">{[p.vendorPn && `Vendor #: ${p.vendorPn}`, p.leadTime && `Lead: ${p.leadTime}`].filter(Boolean).join(' · ') || p.description}</div>
              </div>
              <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
            </button>
          </li>
        ))}
      </ul>

      {stored && !parts?.length && (
        <button className="btn ghost wide danger-text" onClick={del}><Icon name="trash" size={18} /> Remove vendor</button>
      )}
    </div>
  )
}
