import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/Thumb'
import { byLocation, db, labelOutOfDate, locKey, natural, type Part, isActive } from '../lib/db'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { duplicateGroups } from '../lib/dupes'
import { locationGroups } from '../lib/locations'
import { MachinePicker } from '../components/Pickers'
import { linkParts } from '../lib/machines'
import { toast } from '../lib/toast'
import { restoreSnapshot, snapshot, withReason } from '../lib/db'

const CHECKS: { key: string; label: string; test: (p: Part) => boolean; action?: { label: string; to: string } }[] = [
  { key: 'photo', label: 'No photo', test: (p) => !p.hasPhoto, action: { label: 'Start photo walk', to: '/photowalk' } },
  { key: 'loc', label: 'No location', test: (p) => !p.location.trim(), action: { label: 'Put away', to: '/putaway' } },
  { key: 'pn', label: 'No part number', test: (p) => !p.partNumber.trim() },
  { key: 'desc', label: 'No description', test: (p) => !p.description.trim() },
  { key: 'label', label: 'No label printed', test: (p) => !p.labelAt, action: { label: 'Make labels', to: '/labels' } },
  { key: 'reprint', label: 'Label out of date (moved or renamed since printing)', test: (p) => labelOutOfDate(p), action: { label: 'Reprint these labels', to: '/labels?reprint=1' } },
  { key: 'zero', label: 'Quantity is 0', test: (p) => p.quantity === 0 },
]

export function Cleanup() {
  const settings = useSettings()
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  const [open, setOpen] = useState<string>()
  const dupes = parts ? duplicateGroups(parts).length : 0
  const locSplits = parts ? locationGroups(parts).length : 0
  const uncategorized = parts ? parts.filter((p) => !p.category?.trim()).length : 0

  const sorted = (list: Part[]) => [...list].sort((a, b) => a.cage.localeCompare(b.cage) || byLocation(locKey(a), locKey(b)) || natural(a.partNumber, b.partNumber))

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Clean-up</h1>
      </header>

      <button className="row simple dupe-link" onClick={() => go('/dupes')}>
        <Icon name="copy" />
        <div className="row-main">
          <div className="row-title">Possible duplicates</div>
          <div className="row-sub">{dupes ? `${dupes} group${dupes === 1 ? '' : 's'} to review` : 'None found'}</div>
        </div>
        <Icon name="chevron" />
      </button>

      <button className="row simple dupe-link" onClick={() => go('/photocheck')}>
        <Icon name="camera" />
        <div className="row-main">
          <div className="row-title">Photo check</div>
          <div className="row-sub">Blurry, too dark or missing photos</div>
        </div>
        <Icon name="chevron" />
      </button>
      <button className="row simple dupe-link" onClick={() => go('/tidy/cat')}>
        <Icon name="tag" />
        <div className="row-main">
          <div className="row-title">Sort into categories</div>
          <div className="row-sub">{!parts ? 'Checking…' : uncategorized ? `${uncategorized.toLocaleString()} part${uncategorized === 1 ? '' : 's'} with no category` : 'Every part has a category'}</div>
        </div>
        <Icon name="chevron" />
      </button>
      <button className="row simple dupe-link" onClick={() => go('/tidy/desc')}>
        <Icon name="edit" />
        <div className="row-main">
          <div className="row-title">Standard descriptions</div>
          <div className="row-sub">NOUN, MODIFIER, size — ready for Maintenance Connection</div>
        </div>
        <Icon name="chevron" />
      </button>

      <button className="row simple dupe-link" onClick={() => go('/tidy/loc')}>
        <Icon name="box" />
        <div className="row-main">
          <div className="row-title">Shelf names</div>
          <div className="row-sub">{!parts ? 'Checking…' : locSplits ? `${locSplits} shel${locSplits === 1 ? 'f' : 'ves'} written more than one way (A-1, A-01…)` : 'Every shelf written one way'}</div>
        </div>
        <Icon name="chevron" />
      </button>
      <button className="row simple dupe-link" onClick={() => go('/mccheck')}>
        <Icon name="upload" />
        <div className="row-main">
          <div className="row-title">Ready for Maintenance Connection?</div>
          <div className="row-sub">Missing Part #, clashing descriptions or units</div>
        </div>
        <Icon name="chevron" />
      </button>

      <ul className="list stack-top">
        {parts && <NoMachine parts={parts} open={open === 'nomachine'} onToggle={() => setOpen(open === 'nomachine' ? undefined : 'nomachine')} />}
        {CHECKS.map((c) => {
          const hits = parts?.filter(c.test) ?? []
          const isOpen = open === c.key
          return (
            <li key={c.key} className="check-card">
              <button className="row simple" onClick={() => setOpen(isOpen ? undefined : c.key)} disabled={!hits.length}>
                <span className={`count-pill ${hits.length ? '' : 'zero'}`}>{hits.length ? hits.length.toLocaleString() : '✓'}</span>
                <div className="row-main"><div className="row-title">{c.label}</div></div>
                {hits.length > 0 && <span className={`chev ${isOpen ? 'up' : ''}`}><Icon name="chevron" /></span>}
              </button>
              {isOpen && (
                <div className="check-body">
                  {c.action && <button className="btn primary wide" onClick={() => go(c.action!.to)}>{c.action.label}</button>}
                  <ul className="mini-list">
                    {sorted(hits).slice(0, 150).map((p) => (
                      <li key={p.id}>
                        <button onClick={() => go(`/part/${p.id}`)}>
                          <span className="mono">{p.partNumber || p.description || p.id}</span>
                          <span className="muted small">{cageName(settings, p.cage)}{p.location ? ` · ${p.location}` : ''}</span>
                        </button>
                      </li>
                    ))}
                    {hits.length > 150 && <li className="muted small">…and {hits.length - 150} more</li>}
                  </ul>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Parts linked to no machine, by category. Pick some to link them, or mark them shop stock. */
function NoMachine({ parts, open, onToggle }: { parts: Part[]; open: boolean; onToggle: () => void }) {
  const settings = useSettings()
  const linked = useLiveQuery(async () => new Set((await db.partMachines.toArray()).map((l) => l.partId)), [])
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [linking, setLinking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const finishLink = async () => {
    setLinking(false)
    const machines = picked
    setPicked([])
    if (!machines.length) return
    const ids = [...sel]
    const snap = await snapshot(ids)
    await withReason('Linked to machine', async () => { for (const m of machines) await linkParts(m, ids) })
    setSel(new Set())
    toast(`Linked ${ids.length} part${ids.length === 1 ? '' : 's'} to ${machines.length} machine${machines.length === 1 ? '' : 's'}`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 8000)
  }
  if (!linked) return null
  const hits = parts.filter((p) => !p.shopStock && !linked.has(p.id))
  const stock = parts.filter((p) => p.shopStock).length
  const groups = new Map<string, Part[]>()
  for (const p of [...hits].sort((a, b) => natural(a.partNumber, b.partNumber))) {
    const c = p.category?.trim() || 'No category'
    groups.set(c, [...(groups.get(c) ?? []), p])
  }
  const cats = [...groups.keys()].sort((a, b) => (a === 'No category' ? 1 : b === 'No category' ? -1 : a.localeCompare(b)))
  const toggle = (ids: string[], on: boolean) => setSel((s) => { const n = new Set(s); for (const id of ids) on ? n.add(id) : n.delete(id); return n })
  const markStock = async () => {
    const ids = [...sel]
    const snap = await snapshot(ids)
    await withReason('Marked shop stock', () => db.parts.bulkUpdate(ids.map((key) => ({ key, changes: { shopStock: true, updatedAt: Date.now() } }))))
    setSel(new Set())
    toast(`${ids.length} marked as shop stock`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 8000)
  }
  return (
    <li className="check-card">
      <button className="row simple" onClick={onToggle} disabled={!hits.length}>
        <span className={`count-pill ${hits.length ? '' : 'zero'}`}>{hits.length ? hits.length.toLocaleString() : '✓'}</span>
        <div className="row-main">
          <div className="row-title">Not linked to any machine</div>
          {stock > 0 && <div className="row-sub">{stock.toLocaleString()} shop-stock part{stock === 1 ? '' : 's'} left out</div>}
        </div>
        {hits.length > 0 && <span className={`chev ${open ? 'up' : ''}`}><Icon name="chevron" /></span>}
      </button>
      {open && (
        <div className="check-body">
          <p className="muted small">Pick parts to link them to the machine they belong to. Parts used everywhere (bolts, fittings) can be marked <strong>shop stock</strong> so they stop showing here.</p>
          {cats.map((c) => {
            const list = groups.get(c)!
            const all = list.every((p) => sel.has(p.id))
            return (
              <div key={c} className="nm-group">
                <div className="nm-head">
                  <strong>{c}</strong><span className="muted small">{list.length}</span>
                  <button className="link" onClick={() => toggle(list.map((p) => p.id), !all)}>{all ? 'None' : 'All'}</button>
                </div>
                <ul className="mini-list">
                  {list.slice(0, 100).map((p) => (
                    <li key={p.id} className="nm-item">
                      <button className={`checkbox ${sel.has(p.id) ? 'on' : ''}`} aria-label={`Select ${p.partNumber}`} aria-pressed={sel.has(p.id)} onClick={() => toggle([p.id], !sel.has(p.id))}>{sel.has(p.id) && <Icon name="check" size={16} />}</button>
                      <button onClick={() => go(`/part/${p.id}`)}>
                        <span className="mono">{p.partNumber || p.description || p.id}</span>
                        <span className="muted small">{p.partNumber ? p.description : ''}{p.location ? ` · ${cageName(settings, p.cage)} ${p.location}` : ''}</span>
                      </button>
                    </li>
                  ))}
                  {list.length > 100 && <li className="muted small">…and {list.length - 100} more (use All to pick them too)</li>}
                </ul>
              </div>
            )
          })}
        </div>
      )}
      {open && sel.size > 0 && (
        <div className="label-dock select-dock">
          <div className="select-bar tight">
            <strong>{sel.size.toLocaleString()} selected</strong>
            <button className="link" onClick={() => setSel(new Set())}>Clear</button>
          </div>
          <div className="row-btns">
            <button className="btn" onClick={markStock}>Shop stock</button>
            <button className="btn primary" onClick={() => setLinking(true)}>Link to machine</button>
          </div>
        </div>
      )}
      {linking && <MachinePicker selected={picked} onToggle={(id, on) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)))} onClose={finishLink} />}
    </li>
  )
}
