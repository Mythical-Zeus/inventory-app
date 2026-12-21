import { daysLeft, lifeStatus, lifeText } from '../lib/shelflife'
import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useState, useMemo } from 'react'
import { Gallery } from '../components/Gallery'
import { toast } from '../lib/toast'
import { decodePart } from '../lib/sizes'
import { agoText } from '../lib/due'
import { useDesc } from '../lib/caseText'

/** Long facts left off the one-line size summary (shown on the Size lookup page). */
const BRIEF_SKIP = new Set(['Type', 'Standard', 'Also sold as', 'Seal', 'Not the same as', 'Same thread as', 'Fitting ends', 'Fine thread', 'Coarse thread', 'Fine pitch', 'Note', 'TS', 'U-frame', 'Pump motor', 'Heavy', 'Series', 'Hub', 'Outside dia. (approx.)', 'Mounting holes (2E × 2F)', 'Shaft end to first hole (BA)', 'Shaft height (D)'])
import { VoiceNoteStrip } from '../components/VoiceNote'
import { BorrowedBanner } from '../components/Borrowed'

// Lower on the page or opened on demand: kept out of the first download.
const PartDocs = lazy(() => import('../components/PartDocs').then((m) => ({ default: m.PartDocs })))
const MoveSheet = lazy(() => import('../components/MoveSheet').then((m) => ({ default: m.MoveSheet })))
const MachinePicker = lazy(() => import('../components/Pickers').then((m) => ({ default: m.MachinePicker })))
const PartHistory = lazy(() => import('../components/PartHistory').then((m) => ({ default: m.PartHistory })))
const LendSheet = lazy(() => import('../components/LendSheet').then((m) => ({ default: m.LendSheet })))
import { HeadsUp } from '../components/HeadsUp'
import { NfcButton } from '../components/NfcButton'
import { partUrl } from '../lib/labels'
import { linkParts, unlink } from '../lib/machines'
import { noteViewed } from '../lib/recent'
import { Icon } from '../components/Thumb'
import { ReplacedBanner, ReplaceControl } from '../components/Replaced'
import { StandInBanner, StandInControl } from '../components/StandIns'
import { db, labelOutOfDate, savePart, splitAlts, tidyNum, withReason, isActive, locKey, natural } from '../lib/db'
import { useRef } from 'react'
import { sharePart } from '../lib/sharePart'
import { lookupQuery, supplierUrl } from '../lib/suppliers'
import { back, enc, go } from '../lib/router'
import { cageName, updateSettings, useSettings } from '../lib/settings'
import { addLine, DictateButton } from '../components/Dictate'
import { BoxCodes } from '../components/BoxCodes'

/** Things that scroll or slide sideways themselves: a swipe on them isn't a page swipe. */
const SWIPE_SKIP = '.gal-strip, .gal-big, .machine-chips, .alts, .lookup-btns, input, textarea, select, .swipe-row'

/** "today", "yesterday", "3 days ago". */
function daysAgo(at: number): string {
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}

export function PartDetail({ id }: { id: string }) {
  const settings = useSettings()
  const part = useLiveQuery(() => db.parts.get(id), [id], null)
  useEffect(() => {
    if (part) noteViewed(part.id)
  }, [part?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [pickMachines, setPickMachines] = useState(false)
  const [moving, setMoving] = useState(false)
  const [looking, setLooking] = useState(false)
  const [lending, setLending] = useState(false)
  const burst = useRef<{ id: string; start: number; at: number } | undefined>(undefined)
  const desc = useDesc()
  // When this part was last counted (null: never), shown under the quantity.
  const lastCount = useLiveQuery(async () => {
    const cs = await db.counts.where('partId').equals(id).toArray()
    return cs.length ? Math.max(...cs.map((c) => c.at)) : null
  }, [id])
  // The other parts on the same shelf, in Part # order, to step through while standing at it.
  const shelf = useLiveQuery(async () => {
    const p = await db.parts.get(id)
    if (!p) return undefined
    const here = (await db.parts.where('cage').equals(p.cage).toArray()).filter((x) => (isActive(x) || x.id === id) && locKey(x) === locKey(p))
    here.sort((a, b) => natural(a.partNumber, b.partNumber) || a.id.localeCompare(b.id))
    const i = here.findIndex((x) => x.id === id)
    return { n: here.length, i, prev: here[i - 1]?.id, next: here[i + 1]?.id }
  }, [id])
  // When a scan last saw it on the shelf (scan streak or a label scan).
  const seenAt = useLiveQuery(async () => (await db.seen.get(id))?.at ?? null, [id])
  const step = (to?: string, dir?: 'next' | 'prev') => {
    if (!to) return
    if (dir) sessionStorage.setItem('inv.slide', dir)
    if (!settings.shelfSwipeHint) updateSettings({ shelfSwipeHint: true })
    go(`/part/${to}`, true)
  }
  // Arrived by a swipe or the arrows: slide in from that side.
  const [slide] = useState(() => { const d = sessionStorage.getItem('inv.slide'); sessionStorage.removeItem('inv.slide'); return d })
  const touch = useRef<{ x: number; y: number } | undefined>(undefined)
  const copyPn = async (pn: string) => {
    try { await navigator.clipboard.writeText(pn); toast(`Copied ${pn}`) } catch { toast("Couldn't copy on this device") }
  }
  const machines = useLiveQuery(async () => {
    const links = await db.partMachines.where('partId').equals(id).toArray()
    const ms = await db.machines.bulkGet(links.map((l) => l.machineId))
    return links.flatMap((l, i) => (ms[i] ? [{ ...ms[i]!, qty: l.qty }] : [])).sort((a, b) => a.name.localeCompare(b.name))
  }, [id])

  const extraPics = useLiveQuery(() => db.extraPhotos.where('partId').equals(id).count(), [id])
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
        <div className="empty"><p>This part no longer exists.</p><p className="muted small">If it was deleted in the last 30 days, it can be restored from the Trash.</p><button className="btn" onClick={() => go('/trash')}>Open Trash</button></div>
      </div>
    )

  // − / + save at once; a run of taps shares one Undo back to where it started.
  const hasPics = part.hasPhoto || !!extraPics
  const adjust = async (d: number) => {
    const now = Date.now()
    const b = burst.current
    const start = b && b.id === part.id && now - b.at < 6000 ? b.start : part.quantity
    burst.current = { id: part.id, start, at: now }
    // From the stored number, not the one on screen: two quick taps are two steps.
    let n = start
    await withReason('Adjusted', () => db.transaction('rw', db.parts, async () => {
      const cur = await db.parts.get(part.id)
      if (!cur) return
      n = tidyNum(Math.max(0, cur.quantity + d))
      await db.parts.update(part.id, { quantity: n, updatedAt: now })
    }))
    const diff = tidyNum(n - start)
    toast(`Quantity ${n}${diff ? ` (${diff > 0 ? '+' : ''}${diff})` : ''}`, { label: 'Undo', run: async () => {
      burst.current = undefined
      const cur = await db.parts.get(part.id)
      if (cur) await withReason('Undo', () => savePart({ ...cur, quantity: start }))
    } }, 6000)
  }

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
    <div className="screen part-screen"
      // Swipe left or right anywhere on the page (not on things that scroll sideways) for the next part on this shelf.
      onTouchStart={(e) => { touch.current = (e.target as Element).closest(SWIPE_SKIP) ? undefined : { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
      onTouchEnd={(e) => {
        const t = touch.current
        touch.current = undefined
        if (!t || !shelf || document.querySelector('.sheet-modal, .gal-full, .markup')) return
        const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y
        if (Math.abs(dx) > 70 && Math.abs(dy) < 45) step(dx < 0 ? shelf.next : shelf.prev, dx < 0 ? 'next' : 'prev')
      }}>
      <header className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Back"><Icon name="back" /></button>
        <h1 className="truncate">{part.partNumber ? <button className="pn-copy" onClick={() => copyPn(part.partNumber)} aria-label={`Copy ${part.partNumber}`}>{part.partNumber}</button> : 'Part'}</h1>
        <button className={`icon-btn ${part.pinned ? 'pinned' : ''}`} onClick={() => { db.parts.update(part.id, { pinned: !part.pinned }); toast(part.pinned ? 'Unpinned' : 'Pinned to Home') }} aria-label={part.pinned ? 'Unpin' : 'Pin to Home'} aria-pressed={!!part.pinned}><Icon name="pushpin" /></button>
        <button className="icon-btn" onClick={() => sharePart(part, cageName(settings, part.cage))} aria-label="Share"><Icon name="share" /></button>
        <button className="icon-btn" onClick={() => go(`/edit/${part.id}`)} aria-label="Edit"><Icon name="edit" /></button>
      </header>

      {hasPics && <Gallery part={part} />}

      <section className={`part-main ${slide ? 'slide-' + slide : ''}`}>
        <ReplacedBanner part={part} />
        <StandInBanner part={part} />
        <BorrowedBanner part={part} />
        <HeadsUp part={part} />
        <VoiceNoteStrip part={part} />
        {(part.critical || part.obsolete || part.shopStock) && (
          <div className="badges">
            {part.critical && <span className="crit-badge">Critical</span>}
            {part.obsolete && <span className="obs-badge">Obsolete</span>}
            {part.obsolete && !part.replacedBy && <ReplaceControl part={part} compact />}
            {part.shopStock && <span className="obs-badge stock-badge">Shop stock</span>}
          </div>
        )}
        <div className="hero-desc">{desc(part.description) || <span className="muted">No description</span>}</div>

        <div className="qty-line">
          <button className="qty-btn" onClick={() => adjust(-1)} aria-label="Decrease"><Icon name="minus" size={24} /></button>
          <div className={`qty-big ${part.quantity === 0 ? 'out' : ''}`}>
            <strong>{part.quantity}</strong>
            <span>{part.quantity === 0 ? 'Out of stock' : part.uom || 'on hand'}</span>
            <span className="last-count">{lastCount === undefined ? '' : agoText(lastCount ?? undefined).replace('Last counted', 'Counted')}</span>
            {!!seenAt && seenAt > (lastCount ?? 0) && <span className="seen-line">Seen on shelf {daysAgo(seenAt)}</span>}
          </div>
          <button className="qty-btn" onClick={() => adjust(1)} aria-label="Increase"><Icon name="plus" size={24} /></button>
        </div>

        <div className="loc">
          <Icon name="pin" size={18} />
          <button className="link loc-link" onClick={() => part.location.trim() ? go(`/shelf/${part.cage}/${encodeURIComponent(part.location.trim())}`) : setMoving(true)}>
            {cageName(settings, part.cage)}{part.location ? ` · ${part.location}` : ' · no shelf'}
          </button>
          <button className="link move-link" onClick={() => setMoving(true)}>Move</button>
        </div>
        {shelf && shelf.n > 1 && (
          <div className="shelf-step">
            <button className="icon-btn small" onClick={() => step(shelf.prev, 'prev')} disabled={!shelf.prev} aria-label="Previous part on this shelf"><Icon name="back" size={18} /></button>
            <span className="muted small">{shelf.i + 1} of {shelf.n} on this shelf</span>
            <button className="icon-btn small flip" onClick={() => step(shelf.next, 'next')} disabled={!shelf.next} aria-label="Next part on this shelf"><Icon name="back" size={18} /></button>
          </div>
        )}
        {shelf && shelf.n > 1 && !settings.shelfSwipeHint && <p className="muted small swipe-tip">Tip: swipe left or right anywhere here for the next part on this shelf.</p>}
        <div className="machine-chips">
          {(machines ?? []).map((m) => (
            <button key={m.id} className="machine-chip" onClick={() => go(`/machine/${m.id}`)}><Icon name="wrench" size={14} /> {m.name}{m.qty ? ` · uses ${m.qty}` : ''}</button>
          ))}
          <button className="machine-chip add" onClick={() => setPickMachines(true)}><Icon name="plus" size={14} /> {machines?.length ? 'Machine' : 'Used on…'}</button>
          {!hasPics && <Gallery part={part} chip />}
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

      <div className="part-actions">
        <button className={labelOutOfDate(part) ? 'btn warn-btn' : 'btn'} onClick={() => go(`/labels?ids=${part.id}`)} aria-label={labelOutOfDate(part) ? 'Label out of date: reprint' : part.labelAt ? 'Reprint label' : 'Make label'}>
          <Icon name="qr" size={18} /> Label
        </button>
        {lookupQuery(part) && settings.suppliers.length > 0 && (
          <button className="btn" onClick={() => setLooking(!looking)} aria-expanded={looking}>
            <Icon name="search" size={18} /> Look up
          </button>
        )}
        <button className="btn" onClick={() => go(`/todo?part=${part.id}`)}>
          <Icon name="list" size={18} /> To-do
        </button>
        {part.quantity > 0 && (
          <button className="btn" onClick={() => setLending(true)}>
            <Icon name="truck" size={18} /> Lend
          </button>
        )}
        <button className="btn" onClick={() => go(`/compare?a=${enc(part.id)}`)}>
          <Icon name="columns" size={18} /> Compare
        </button>
      </div>
      {labelOutOfDate(part) && <p className="muted small label-old">The label no longer matches this part.</p>}

      {looking && lookupQuery(part) && (
        <section className="lookup">
          <span className="muted small">Look up <strong className="mono">{lookupQuery(part)}</strong> at</span>
          <div className="lookup-btns">
            {settings.suppliers.map((l) => (
              <a key={l.name + l.url} className="chip" href={supplierUrl(l, part)} target="_blank" rel="noreferrer">{l.name}</a>
            ))}
          </div>
        </section>
      )}

      <ul className="list calm part-links">
        {size && (
          <li><button className="row size-line" onClick={() => go(`/sizes?q=${encodeURIComponent(size.code)}`)}>
            <div className="row-main">
              <div className="row-title size-kind">{size.title}</div>
              <div className="row-sub size-dims">{size.facts.filter(([k]) => !BRIEF_SKIP.has(k)).slice(0, 6).map(([k, v]) => `${k === 'Suffix' ? '' : k + ' '}${k === 'Suffix' ? v.split(':')[0] : v.split(' (')[0]}`).join(' · ')}</div>
              <div className="accent small">{size.kind === 'thread' || size.kind === 'fitting' ? 'Thread details' : size.kind === 'motor' ? 'Frame details and parts that fit' : `Same size in stock${sameSize !== undefined ? `: ${sameSize}` : ''}`}</div>
            </div>
            <Icon name="chevron" />
          </button></li>
        )}
        {part.specUrl && (
          <li><a className="row spec-btn" href={/^https?:/i.test(part.specUrl) ? part.specUrl : `https://${part.specUrl}`} target="_blank" rel="noreferrer">
            <Icon name="file" size={20} />
            <div className="row-main"><div className="row-title">Spec sheet / manual</div></div>
            <Icon name="chevron" />
          </a></li>
        )}
        {part.vendor && (
          <li><button className="row link-row" onClick={() => go(`/vendor/${encodeURIComponent(part.vendor)}`)}>
            <Icon name="truck" size={20} />
            <div className="row-main"><div className="row-title">{part.vendor}</div><div className="row-sub">Vendor</div></div>
            <Icon name="chevron" />
          </button></li>
        )}
      </ul>
      <Suspense fallback={<div className="part-docs-wait" />}><PartDocs part={part} /></Suspense>

      <details className="fold part-details">
        <summary>Details</summary>
        <div className="fields">
          {fields.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="field-row">
              <span className="muted">{k}</span>
              <span className={k === 'ID' ? 'mono' : ''}>{v}</span>
            </div>
          ))}
          {part.updatedAt > 0 && (
            <div className="field-row">
              <span className="muted">Updated</span>
              <span>{new Date(part.updatedAt).toLocaleString()}</span>
            </div>
          )}
        </div>
        <div className="note-dictate">
          <DictateButton label="Dictate a note" onText={async (t) => {
            const cur = await db.parts.get(part.id)
            if (cur) await withReason('Note dictated', () => savePart({ ...cur, notes: addLine(cur.notes, t) }))
            toast(`Note added: ${t}`)
          }} />
        </div>
        <BoxCodes part={part} />
        <div className="replace-box"><ReplaceControl part={part} /></div>
        <StandInControl part={part} />
        {part.labelText && (
          <details className="label-text">
            <summary>Text read off the label</summary>
            <pre>{part.labelText}</pre>
          </details>
        )}
        <div className="row-btns"><NfcButton url={partUrl(part.id)} what="this part" /></div>
      </details>

      <details className="fold part-history">
        <summary>History</summary>
        <Suspense fallback={null}><PartHistory part={part} /></Suspense>
      </details>
      {moving && <Suspense fallback={null}><MoveSheet part={part} onClose={() => setMoving(false)} /></Suspense>}
      {pickMachines && (
        <Suspense fallback={null}><MachinePicker
          selected={(machines ?? []).map((m) => m.id)}
          onToggle={(mid, on) => (on ? linkParts(mid, [id]) : unlink(id, mid))}
          onClose={() => setPickMachines(false)}
        /></Suspense>
      )}
      {lending && <Suspense fallback={null}><LendSheet part={part} onClose={() => setLending(false)} /></Suspense>}
    </div>
  )
}
