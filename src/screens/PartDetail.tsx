import { daysLeft, lifeStatus, lifeText } from '../lib/shelflife'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useMemo } from 'react'
import { MachinePicker } from '../components/Pickers'
import { MoveSheet } from '../components/MoveSheet'
import { Gallery } from '../components/Gallery'
import { toast } from '../lib/toast'
import { decodePart } from '../lib/sizes'

/** Long facts left off the one-line size summary (shown on the Size lookup page). */
const BRIEF_SKIP = new Set(['Type', 'Standard', 'Also sold as', 'Seal', 'Not the same as', 'Same thread as', 'Fitting ends', 'Fine thread', 'Coarse thread', 'Fine pitch', 'Note', 'TS', 'U-frame', 'Pump motor', 'Heavy', 'Series', 'Hub', 'Outside dia. (approx.)', 'Mounting holes (2E × 2F)', 'Shaft end to first hole (BA)', 'Shaft height (D)'])
import { PartHistory } from '../components/PartHistory'
import { NfcButton } from '../components/NfcButton'
import { partUrl } from '../lib/labels'
import { linkParts, unlink } from '../lib/machines'
import { noteViewed } from '../lib/recent'
import { Icon } from '../components/Thumb'
import { db, labelOutOfDate, savePart, splitAlts, withReason, isActive, locKey, natural } from '../lib/db'
import { useRef } from 'react'
import { sharePart } from '../lib/sharePart'
import { lookupQuery, supplierUrl } from '../lib/suppliers'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

export function PartDetail({ id }: { id: string }) {
  const settings = useSettings()
  const part = useLiveQuery(() => db.parts.get(id), [id], null)
  useEffect(() => {
    if (part) noteViewed(part.id)
  }, [part?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [pickMachines, setPickMachines] = useState(false)
  const [moving, setMoving] = useState(false)
  // The other parts on the same shelf, in Part # order, to step through while standing at it.
  const shelf = useLiveQuery(async () => {
    const p = await db.parts.get(id)
    if (!p) return undefined
    const here = (await db.parts.where('cage').equals(p.cage).toArray()).filter((x) => (isActive(x) || x.id === id) && locKey(x) === locKey(p))
    here.sort((a, b) => natural(a.partNumber, b.partNumber) || a.id.localeCompare(b.id))
    const i = here.findIndex((x) => x.id === id)
    return { n: here.length, i, prev: here[i - 1]?.id, next: here[i + 1]?.id }
  }, [id])
  const step = (to?: string) => { if (to) go(`/part/${to}`, true) }
  const touch = useRef<{ x: number; y: number } | undefined>(undefined)
  const copyPn = async (pn: string) => {
    try { await navigator.clipboard.writeText(pn); toast(`Copied ${pn}`) } catch { toast("Couldn't copy on this device") }
  }
  const machines = useLiveQuery(async () => {
    const links = await db.partMachines.where('partId').equals(id).toArray()
    const ms = await db.machines.bulkGet(links.map((l) => l.machineId))
    return links.flatMap((l, i) => (ms[i] ? [{ ...ms[i]!, qty: l.qty }] : [])).sort((a, b) => a.name.localeCompare(b.name))
  }, [id])

  const size = useMemo(() => (part ? decodePart(part) : undefined), [part])
  const sameSize = useLiveQuery(async () => {
    if (!size) return undefined
    return (await db.parts.filter(isActive).toArray()).filter((p) => decodePart(p)?.key === size.key).length
  }, [size?.key])

  if (part === null) return <div className="screen" />
  if (!part)
    return (
      <div className="screen">
        <header className="topbar">
          <button className="icon-btn" onClick={() => back()} aria-label="Back"><Icon name="back" /></button>
          <h1>Not found</h1>
        </header>
        <div className="empty"><p>This part no longer exists.</p></div>
      </div>
    )

  const adjust = (d: number) => withReason('Adjusted', () => savePart({ ...part, quantity: Math.max(0, part.quantity + d) }))

  const fields: [string, string][] = [
    ['Category', part.category ?? ''],
    ['Manufacturer', part.manufacturer],
    ['Mfr part #', part.mfrPartNumber],
    ['Unit', part.uom],
    ['Notes', part.notes],
    ['Vendor part #', part.vendorPn ?? ''],
    ['Lead time', part.leadTime ?? ''],
    // The user's own columns from the Drive CSV (edited on the PC).
    ...(settings.extraColumns ?? []).map((c): [string, string] => [c, part.extra?.[c] ?? '']),
    ['ID', part.id],
  ]

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Back"><Icon name="back" /></button>
        <h1 className="truncate">{part.partNumber ? <button className="pn-copy" onClick={() => copyPn(part.partNumber)} aria-label={`Copy ${part.partNumber}`}>{part.partNumber}</button> : 'Part'}</h1>
        <button className={`icon-btn ${part.pinned ? 'pinned' : ''}`} onClick={() => { db.parts.update(part.id, { pinned: !part.pinned }); toast(part.pinned ? 'Unpinned' : 'Pinned to the top of Parts') }} aria-label={part.pinned ? 'Unpin' : 'Pin to top of Parts'} aria-pressed={!!part.pinned}><Icon name="pushpin" /></button>
        <button className="icon-btn" onClick={() => sharePart(part, cageName(settings, part.cage))} aria-label="Share"><Icon name="share" /></button>
        <button className="icon-btn" onClick={() => go(`/edit/${part.id}`)} aria-label="Edit"><Icon name="edit" /></button>
      </header>

      <Gallery part={part} />

      <section className="card hero"
        onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
        onTouchEnd={(e) => {
          const t = touch.current
          touch.current = undefined
          if (!t || !shelf) return
          const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y
          if (Math.abs(dx) > 70 && Math.abs(dy) < 45) step(dx < 0 ? shelf.next : shelf.prev)
        }}>
        {part.critical && <span className="crit-badge">Critical</span>}
        {part.obsolete && <span className="obs-badge">Obsolete</span>}
        {part.shopStock && <span className="obs-badge stock-badge">Shop stock</span>}
        <div className="hero-desc">{part.description || <span className="muted">No description</span>}</div>
        <div className="loc">
          <Icon name="pin" size={18} />
          <span>{cageName(settings, part.cage)}</span>
          {part.location && <><span className="dot">·</span><span>{part.location}</span></>}
          <button className="link move-link" onClick={() => setMoving(true)}>Move</button>
        </div>
        {shelf && shelf.n > 1 && (
          <div className="shelf-step">
            <button className="icon-btn small" onClick={() => step(shelf.prev)} disabled={!shelf.prev} aria-label="Previous part on this shelf"><Icon name="back" size={18} /></button>
            <span className="muted small">{shelf.i + 1} of {shelf.n} on this shelf</span>
            <button className="icon-btn small flip" onClick={() => step(shelf.next)} disabled={!shelf.next} aria-label="Next part on this shelf"><Icon name="back" size={18} /></button>
          </div>
        )}
        <div className="machine-chips">
          {(machines ?? []).map((m) => (
            <button key={m.id} className="machine-chip" onClick={() => go(`/machine/${m.id}`)}><Icon name="wrench" size={14} /> {m.name}{m.qty ? ` · uses ${m.qty}` : ''}</button>
          ))}
          <button className="machine-chip add" onClick={() => setPickMachines(true)}><Icon name="plus" size={14} /> {machines?.length ? 'Machine' : 'Used on…'}</button>
        </div>
        {splitAlts(part.altNumbers).length > 0 && (
          <div className="alts">
            <span className="muted small">Also known as</span>
            {splitAlts(part.altNumbers).map((a) => <span key={a} className="alt-chip">{a}</span>)}
          </div>
        )}
      </section>

      {part.useBy && daysLeft(part.useBy) !== undefined && (
        <div className={`card life-line life-${lifeStatus(daysLeft(part.useBy)!)}`}>
          <Icon name="clock" size={18} />
          <span><strong>Use by {new Date(part.useBy + 'T00:00').toLocaleDateString()}</strong> · {lifeText(daysLeft(part.useBy)!)}</span>
        </div>
      )}

      <section className="card qty-card">
        <button className="qty-btn" onClick={() => adjust(-1)} aria-label="Decrease"><Icon name="minus" size={26} /></button>
        <div className="qty-big">
          <strong>{part.quantity}</strong>
          <span>{part.uom || 'on hand'}</span>
        </div>
        <button className="qty-btn" onClick={() => adjust(1)} aria-label="Increase"><Icon name="plus" size={26} /></button>
      </section>

      <section className="card fields">
        {part.vendor && (
          <button className="field-row link-row" onClick={() => go(`/vendor/${encodeURIComponent(part.vendor)}`)}>
            <span className="muted">Vendor</span>
            <span className="accent">{part.vendor} ›</span>
          </button>
        )}
        {fields.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="field-row">
            <span className="muted">{k}</span>
            <span className={k === 'ID' ? 'mono' : ''}>{v}</span>
          </div>
        ))}
        <div className="field-row">
          <span className="muted">Updated</span>
          <span>{new Date(part.updatedAt).toLocaleString()}</span>
        </div>
      </section>

      {size && (
        <button className="card size-line" onClick={() => go(`/sizes?q=${encodeURIComponent(size.code)}`)}>
          <div className="row-main">
            <div className="size-kind">{size.title}</div>
            <div className="size-dims">{size.facts.filter(([k]) => !BRIEF_SKIP.has(k)).slice(0, 6).map(([k, v]) => `${k === 'Suffix' ? '' : k + ' '}${k === 'Suffix' ? v.split(':')[0] : v.split(' (')[0]}`).join(' · ')}</div>
            <div className="accent small">{size.kind === 'thread' || size.kind === 'fitting' ? 'Thread details' : size.kind === 'motor' ? 'Frame details and parts that fit' : `Same size in stock${sameSize !== undefined ? `: ${sameSize}` : ''}`} ›</div>
          </div>
        </button>
      )}

      {lookupQuery(part) && settings.suppliers.length > 0 && (
        <section className="lookup">
          <span className="muted small">Look up <strong className="mono">{lookupQuery(part)}</strong></span>
          <div className="lookup-btns">
            {settings.suppliers.map((l) => (
              <a key={l.name + l.url} className="chip" href={supplierUrl(l, part)} target="_blank" rel="noreferrer">{l.name}</a>
            ))}
          </div>
        </section>
      )}

      {part.labelText && (
        <details className="card label-text">
          <summary>Text read off the label</summary>
          <pre>{part.labelText}</pre>
        </details>
      )}

      {part.specUrl && (
        <a className="btn wide spec-btn" href={/^https?:/i.test(part.specUrl) ? part.specUrl : `https://${part.specUrl}`} target="_blank" rel="noreferrer">
          <Icon name="file" size={18} /> Spec sheet / manual
        </a>
      )}

      <div className="row-btns stack-top wrap">
        <button className={labelOutOfDate(part) ? 'btn warn-btn' : 'btn'} onClick={() => go(`/labels?ids=${part.id}`)}>
          <Icon name="qr" size={18} /> {labelOutOfDate(part) ? 'Label out of date: reprint' : part.labelAt ? 'Reprint label' : 'Make label'}
        </button>
        <button className="btn" onClick={() => go(`/todo?part=${part.id}`)}>
          <Icon name="list" size={18} /> Add to-do
        </button>
        <NfcButton url={partUrl(part.id)} what="this part" />
      </div>

      <PartHistory part={part} />
      {moving && <MoveSheet part={part} onClose={() => setMoving(false)} />}
      {pickMachines && (
        <MachinePicker
          selected={(machines ?? []).map((m) => m.id)}
          onToggle={(mid, on) => (on ? linkParts(mid, [id]) : unlink(id, mid))}
          onClose={() => setPickMachines(false)}
        />
      )}
    </div>
  )
}
