import { useLiveQuery } from 'dexie-react-hooks'
import { TabBar } from '../components/TabBar'
import { Icon } from '../components/Thumb'
import { db } from '../lib/db'
import { go } from '../lib/router'
import { daysLeft } from '../lib/shelflife'
import { driveDot, useSync } from '../lib/sync'

export function More() {
  const open = useLiveQuery(() => db.todos.filter((t) => !t.done).count(), [])
  const vendors = useLiveQuery(async () => new Set([...(await db.vendors.toCollection().primaryKeys()), ...(await db.parts.toArray()).map((p) => p.vendor).filter(Boolean)]).size, [])
  const life = useLiveQuery(async () => {
    const ds = (await db.parts.filter((p) => !p.obsolete && !!p.useBy).toArray()).map((p) => daysLeft(p.useBy!)).filter((d): d is number => d !== undefined)
    return { all: ds.length, expired: ds.filter((d) => d < 0).length, soon: ds.filter((d) => d >= 0 && d <= 30).length }
  }, [])
  const lubeCount = useLiveQuery(() => db.lube.count(), [])
  const trashCount = useLiveQuery(() => db.trash.count(), [])
  const dot = driveDot(useSync())
  const unplaced = useLiveQuery(() => db.parts.filter((p) => !p.obsolete && !p.location.trim()).count(), [])
  type Row = { icon: string; title: string; sub: string; to: string }
  const groups: { name: string; rows: Row[] }[] = [
    { name: 'Everyday', rows: [
      { icon: 'qr', title: 'Labels', sub: 'Parts, shelves and machines · Avery 5160', to: '/labels' },
      { icon: 'history', title: 'This week’s changes', sub: 'Counts and edits from the last 7 days · undo one', to: '/changes' },
      { icon: 'list', title: 'To-do', sub: open ? `${open} open` : 'Nothing open', to: '/todo' },
      { icon: 'camera', title: 'Photo inbox', sub: 'Many label photos at once · matched to parts', to: '/inbox' },
      { icon: 'box', title: 'Put away', sub: unplaced ? `${unplaced.toLocaleString()} part${unplaced === 1 ? '' : 's'} with no shelf` : 'Every part has a shelf', to: '/putaway' },
      { icon: 'broom', title: 'Clean-up', sub: 'Missing photos, locations, labels · duplicates', to: '/cleanup' },
    ] },
    { name: 'Reference', rows: [
      { icon: 'search', title: 'Size lookup', sub: 'Bearings, belts, seals, chain, motors, threads, fittings', to: '/sizes' },
      { icon: 'ruler', title: 'Measure from a photo', sub: 'Bearing, seal or bolt sizes · with a card for scale', to: '/measure' },
      { icon: 'wrench', title: 'Shop tables', sub: 'V-belt ID, belt length, hose, motor amps, fuses, bolt torque', to: '/shop' },
      { icon: 'drop', title: 'Lube chart', sub: lubeCount ? `${lubeCount} lube point${lubeCount === 1 ? '' : 's'} · by oil and grease` : 'Which oil or grease each machine takes', to: '/lube' },
      { icon: 'ruler', title: 'Converter', sub: 'Inch/mm and fractions, pressure, torque, temp, flow…', to: '/converter' },
      { icon: 'clock', title: 'Shelf life', sub: !life?.all ? 'Use-by dates for seals, O-rings, adhesives…' : life.expired || life.soon ? [life.expired && `${life.expired} expired`, life.soon && `${life.soon} within 30 days`].filter(Boolean).join(' · ') : `${life.all} dated, none due soon`, to: '/shelflife' },
      { icon: 'truck', title: 'Vendors', sub: vendors ? `${vendors} vendor${vendors === 1 ? '' : 's'}` : 'None yet', to: '/vendors' },
    ] },
    { name: 'App', rows: [
      { icon: 'file', title: 'Import & export', sub: dot ? dot.label.replace(/^Drive sync: |^Drive: /, 'Drive: ') : 'CSV, full backup with photos', to: '/data' },
      { icon: 'gear', title: 'Settings', sub: 'Theme, colour, sunlight, glove mode, cages, labels', to: '/settings' },
      { icon: 'trash', title: 'Trash', sub: trashCount ? `${trashCount} deleted item${trashCount === 1 ? '' : 's'} · kept 30 days` : 'Deleted parts and photos, kept 30 days', to: '/trash' },
    ] },
  ]
  return (
    <div className="screen with-tabs">
      <header className="topbar"><h1>More</h1></header>
      {groups.map((g) => (
        <section key={g.name} className="more-group">
          <h2 className="home-label">{g.name}</h2>
          <ul className="list calm">
            {g.rows.map((r) => (
              <li key={r.to}>
                <button className="row simple" onClick={() => go(r.to)}>
                  <Icon name={r.icon} />
                  <div className="row-main">
                    <div className="row-title">{r.title}</div>
                    <div className="row-sub">{r.sub}</div>
                  </div>
                  <Icon name="chevron" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <TabBar active="more" />
    </div>
  )
}
