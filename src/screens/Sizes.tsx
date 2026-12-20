import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, isActive, natural, type Part } from '../lib/db'
import { keyFor, parseDimQuery, partsBySize, SEARCHES, toMm, type DimSearch, type Hit } from '../lib/dimsearch'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { decode, decodePart, KIND_NAME, type Decoded } from '../lib/sizes'
import { FITTINGS, GRADES, identify, SEATS, type ThreadSpec } from '../lib/threads'

const EXAMPLES = ['6205-2RS', 'UCP205-16', 'A42', '3V500', '8M-1200-30', '-214', '25x47x7 TC', '40-2', '40B18', '184TC', '1/4-20', 'M8', '1/2 NPT', '-8 JIC']
type Tab = 'look' | 'size' | 'thread' | 'fit' | 'grade'
const TABS: [Tab, string][] = [['look', 'Look up'], ['size', 'By size'], ['thread', 'Thread ID'], ['fit', 'Fittings'], ['grade', 'Bolt grades']]

/** Size lookup: what a part number means, what's in stock in that size, and thread / fitting identification. */
export function Sizes({ q, tab: tab0 }: { q?: string; tab?: string }) {
  const [tab, setTab] = useState<Tab>(TABS.some(([t]) => t === tab0) ? (tab0 as Tab) : 'look')
  useEffect(() => { document.querySelector('.tabs-chips .chip.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }) }, [tab])
  const [text, setText] = useState(q ?? '')
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  const lookUp = (s: string) => { setText(s); setTab('look'); window.scrollTo(0, 0) }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Size lookup</h1>
      </header>
      <div className="chips tabs-chips" role="tablist">
        {TABS.map(([t, label]) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'chip on' : 'chip'} onClick={() => setTab(t)}>{label}</button>)}
      </div>
      {tab === 'look' && <LookUp text={text} setText={setText} parts={parts} autoFocus={!q} />}
      {tab === 'size' && <BySize parts={parts} />}
      {tab === 'thread' && <ThreadId onPick={lookUp} />}
      {tab === 'fit' && <Fittings onPick={lookUp} />}
      {tab === 'grade' && <Grades />}
    </div>
  )
}

function LookUp({ text, setText, parts, autoFocus }: { text: string; setText: (s: string) => void; parts?: Part[]; autoFocus: boolean }) {
  const d = useMemo(() => decode(text), [text])
  const dim = useMemo(() => (d ? undefined : parseDimQuery(text)), [d, text])
  const same = useMemo(() => {
    if (!d || !parts) return []
    return parts.map((p) => ({ p, s: decodePart(p) })).filter((x) => x.s?.key === d.key).sort((a, b) => natural(a.p.partNumber, b.p.partNumber))
  }, [d, parts])
  const exact = d?.variant !== undefined && d.kind === 'bearing' ? same.filter((x) => x.s!.variant === d.variant) : same
  const near = d?.variant !== undefined && d.kind === 'bearing' ? same.filter((x) => x.s!.variant !== d.variant) : []
  const hits = useMemo(() => (dim && parts ? partsBySize(parts, dim.search, dim.mm) : []), [dim, parts])

  return (
    <>
      <div className="search">
        <Icon name="search" size={20} />
        <input type="search" placeholder="Part number, or “bore 25”, “shaft 1-1/8”" value={text} onChange={(e) => setText(e.target.value)}
          autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} autoFocus={autoFocus} aria-label="Size or part number" />
        {text && <button className="clear" onClick={() => setText('')} aria-label="Clear"><Icon name="x" size={18} /></button>}
      </div>

      {!text.trim() && (
        <div className="card">
          <p className="muted small">Type a number to see its size and what it means. Try:</p>
          <div className="lookup-btns">{EXAMPLES.map((e) => <button key={e} className="chip" onClick={() => setText(e)}>{e}</button>)}</div>
          <p className="muted small stack-top">Bearings, V / timing / ribbed belts, O-rings, oil seals, roller chain and sprockets, NEMA motor frames, threads and hydraulic fittings. Or search by size: “bore 25”, “shaft 1-1/8in”, “belt 42in”.</p>
        </div>
      )}

      {text.trim() && !d && !dim && (
        <div className="empty"><p>Not a number I know.</p><p className="muted small">Bearings 6205-2RS, UCP205-16 · Belts A42, 3V500, 8M-1200-30 · O-rings -214, 20x2 · Seals 25x47x7 · Chain 40-2, 08B-1 · Sprockets 40B18 · Motors 184TC · Threads 1/4-20, M8x1.25, 1/2 NPT, G1/4 · Fittings -8 JIC, ORFS -6, L12</p></div>
      )}

      {dim && <DimResults search={dim.search} mm={dim.mm} hits={hits} />}

      {d && (
        <>
          <SizeCard d={d} />
          {d.kind !== 'thread' && d.kind !== 'fitting' && d.kind !== 'motor' && (
            <>
              <h2 className="section-title">{near.length ? `Exact match: same seals & clearance (${exact.length})` : `In stock, same size (${same.length})`}</h2>
              {exact.length === 0 && <p className="muted small pad">None of your parts decode to this {near.length ? 'exact type' : 'size'}.</p>}
              <PartRows rows={exact.map(({ p, s }) => ({ p, sub: s!.code, note: s!.variant }))} />
              {near.length > 0 && (
                <>
                  <h2 className="section-title">Same size, different seals or clearance ({near.length})</h2>
                  <PartRows rows={near.map(({ p, s }) => ({ p, sub: s!.code, note: s!.variant }))} />
                </>
              )}
              {same.length > 1 && <p className="muted small pad">Same size doesn't always mean interchangeable: check seals, clearance (C3), cage and material before swapping.</p>}
            </>
          )}
          {(d.kind === 'thread' || d.kind === 'fitting' || d.kind === 'motor') && same.length > 0 && (
            <>
              <h2 className="section-title">{d.kind === 'motor' ? 'Parts listing this frame' : 'Parts with this thread'} ({same.length})</h2>
              <PartRows rows={same.map(({ p, s }) => ({ p, sub: s!.code }))} />
            </>
          )}
          {d.kind === 'motor' && d.dims?.shaft && <ShaftParts parts={parts} mm={d.dims.shaft} />}
        </>
      )}
    </>
  )
}

function SizeCard({ d }: { d: Decoded }) {
  return (
    <section className="card size-card">
      <div className="size-kind">{KIND_NAME[d.kind]}</div>
      <h2 className="size-title mono">{d.code}</h2>
      <p className="muted">{d.title}</p>
      <div className="fields">
        {d.facts.map(([k, v], i) => <div key={i} className="field-row"><span className="muted">{k}</span><span>{v}</span></div>)}
      </div>
    </section>
  )
}

/** Bearings and seals that fit a motor's shaft. */
function ShaftParts({ parts, mm }: { parts?: Part[]; mm: number }) {
  const hits = useMemo(() => (parts ? partsBySize(parts, SEARCHES[0], mm).filter((h) => h.exact && h.d.kind !== 'motor') : []), [parts, mm])
  return (
    <>
      <h2 className="section-title">Fits this shaft ({hits.length})</h2>
      <p className="muted small pad">Bearings, inserts and seals with a {+(mm / 25.4).toFixed(4)}″ bore · {keyFor(mm, true)}</p>
      <PartRows rows={hits.map((h) => ({ p: h.p, sub: h.d.code, note: KIND_NAME[h.d.kind] }))} />
    </>
  )
}

function PartRows({ rows }: { rows: { p: Part; sub: string; note?: string; size?: string }[] }) {
  const settings = useSettings()
  return (
    <ul className="list">
      {rows.map(({ p, sub, note, size }) => (
        <li key={p.id}>
          <button className="row" onClick={() => go(`/part/${p.id}`)}>
            <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
            <div className="row-main">
              <div className="row-title">{p.partNumber || <span className="muted">No part #</span>}</div>
              <div className="row-sub">{[p.manufacturer, sub].filter(Boolean).join(' · ')}</div>
              <div className="row-meta">
                <span className="tag">{cageName(settings, p.cage)}</span>
                {p.location && <span>{p.location}</span>}
                {size && <span className="size-note">{size}</span>}
                {note && <span className="size-note">{note}</span>}
              </div>
            </div>
            <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
          </button>
        </li>
      ))}
    </ul>
  )
}

const showMm = (mm: number) => `${+mm.toFixed(2)} mm · ${+(mm / 25.4).toFixed(3)}″`

function DimResults({ search, mm, hits }: { search: DimSearch; mm: number; hits: Hit[] }) {
  const exact = hits.filter((h) => h.exact), close = hits.filter((h) => !h.exact)
  const row = (h: Hit) => ({ p: h.p, sub: h.d.code, size: showMm(h.size) })
  return (
    <>
      <div className="card">
        <div className="size-kind">{search.label}</div>
        <h2 className="size-title">{showMm(mm)}</h2>
        <p className="muted small">{search.hint}</p>
        {search.key === 'shaft' && (
          <div className="fields">
            {[keyFor(mm, false), keyFor(mm, true)].filter(Boolean).map((k) => <div key={k} className="field-row"><span className="muted">Key</span><span>{k}</span></div>)}
          </div>
        )}
      </div>
      <h2 className="section-title">Exact ({exact.length})</h2>
      {exact.length === 0 && <p className="muted small pad">Nothing in stock decodes to this size.</p>}
      <PartRows rows={exact.map(row)} />
      {close.length > 0 && (
        <>
          <h2 className="section-title">Close: within 3% ({close.length})</h2>
          <p className="muted small pad">Usually not interchangeable (often metric vs inch). Check before using.</p>
          <PartRows rows={close.map(row)} />
        </>
      )}
      <p className="muted small pad">Only parts whose number or description decodes to a size are searched.</p>
    </>
  )
}

function BySize({ parts }: { parts?: Part[] }) {
  const [key, setKey] = useState('shaft')
  const [val, setVal] = useState('')
  const [unit, setUnit] = useState<'mm' | 'in'>('mm')
  const search = SEARCHES.find((s) => s.key === key)!
  const mm = val.trim() ? toMm(val, unit) : undefined
  const hits = useMemo(() => (mm && parts ? partsBySize(parts, search, mm) : []), [mm, parts, search])
  return (
    <>
      <div className="lookup-btns pad-x">
        {SEARCHES.map((s) => <button key={s.key} className={key === s.key ? 'chip on' : 'chip'} onClick={() => setKey(s.key)}>{s.label}</button>)}
      </div>
      <div className="dim-entry">
        <input type="text" inputMode="decimal" placeholder={unit === 'mm' ? 'e.g. 25' : 'e.g. 1-1/8'} value={val} onChange={(e) => setVal(e.target.value)} aria-label={search.label} autoFocus />
        <div className="seg">
          {(['mm', 'in'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => setUnit(u)}>{u}</button>)}
        </div>
      </div>
      {mm ? <DimResults search={search} mm={mm} hits={hits} /> : <p className="muted small pad">{search.hint}. Fractions work: 1-1/8. Type ″ or “in” after a number to use inches.</p>}
    </>
  )
}

function ThreadId({ onPick }: { onPick: (s: string) => void }) {
  const [od, setOd] = useState('')
  const [unit, setUnit] = useState<'mm' | 'in'>('mm')
  const [countKind, setCountKind] = useState<'tpi' | 'pitch'>('tpi')
  const [count, setCount] = useState('')
  const mm = od.trim() ? toMm(od, unit) : undefined
  const c = count.trim() ? Number(count.replace(',', '.')) : undefined
  const res = useMemo(() => (mm ? identify(mm, countKind === 'tpi' ? c : undefined, countKind === 'pitch' ? c : undefined) : []), [mm, c, countKind])
  const lookName = (s: ThreadSpec) => (s.family === 'BSP' ? 'G' + s.name.split(' ')[0] : s.name)
  return (
    <>
      <div className="card">
        <p className="small">Measure the <strong>outside</strong> of a male thread with calipers (or the inside of a female thread and pick the closest). Count the threads in 1 inch with a thread gauge or a ruler, or measure 10 threads in mm and divide by 10 for the pitch.</p>
      </div>
      <div className="dim-entry">
        <input type="text" inputMode="decimal" placeholder="Outside dia." value={od} onChange={(e) => setOd(e.target.value)} aria-label="Thread outside diameter" />
        <div className="seg">{(['mm', 'in'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => setUnit(u)}>{u}</button>)}</div>
      </div>
      <div className="dim-entry">
        <input type="text" inputMode="decimal" placeholder={countKind === 'tpi' ? 'Threads per inch (optional)' : 'Pitch mm (optional)'} value={count} onChange={(e) => setCount(e.target.value)} aria-label={countKind === 'tpi' ? 'Threads per inch' : 'Pitch in mm'} />
        <div className="seg">{(['tpi', 'pitch'] as const).map((u) => <button key={u} className={countKind === u ? 'on' : ''} onClick={() => setCountKind(u)}>{u === 'tpi' ? 'TPI' : 'pitch'}</button>)}</div>
      </div>
      {mm && (
        <>
          <h2 className="section-title">Could be ({res.length})</h2>
          {res.length === 0 && <p className="muted small pad">Nothing standard fits. Check the measurement, or try without the thread count.</p>}
          <ul className="list thread-list">
            {res.map((r) => (
              <li key={r.spec.name}>
                <button className="row simple" onClick={() => onPick(lookName(r.spec))}>
                  <div className="row-main">
                    <div className="row-title">{r.spec.name}</div>
                    <div className="row-sub">{+r.spec.od.toFixed(2)} mm · {+r.spec.tpi.toFixed(1)} TPI{r.spec.pitch ? ` (${r.spec.pitch} mm)` : ''} · {r.spec.angle}°{r.spec.tapered ? ' · tapered' : ''}</div>
                    <div className="row-meta">
                      {r.spec.tapDrill && <span>Tap {r.spec.tapDrill}</span>}
                      {r.fittings.length > 0 && <span className="size-note">{r.fittings.map((f) => `${f.type} ${f.dash}`).join(', ')}</span>}
                      {r.spec.note && !r.fittings.length && <span>{r.spec.note}</span>}
                    </div>
                  </div>
                  <Icon name="chevron" />
                </button>
              </li>
            ))}
          </ul>
          {res.some((r) => r.spec.family === 'NPT') && res.some((r) => r.spec.family === 'BSP') && <p className="muted small pad">NPT and BSP can have the same count: NPT threads are 60° with flat tips, BSP 55° with round tips. A thread gauge settles it.</p>}
        </>
      )}
    </>
  )
}

function Fittings({ onPick }: { onPick: (s: string) => void }) {
  const dashes = [...new Set(FITTINGS.filter((f) => f.dash.startsWith('-')).map((f) => f.dash))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
  const th = (type: string, dash: string) => FITTINGS.find((f) => f.type === type && f.dash === dash)?.thread
  const din = FITTINGS.filter((f) => f.type === 'DIN 24°')
  return (
    <>
      <p className="muted small pad">Dash size = tube OD in sixteenths of an inch (-8 = 8/16 = 1/2″). Tap a thread to look it up.</p>
      <div className="table-wrap">
        <table className="fit-table">
          <thead><tr><th>Dash</th><th>Tube</th><th>JIC / ORB</th><th>SAE 45°</th><th>ORFS</th></tr></thead>
          <tbody>
            {dashes.map((d) => (
              <tr key={d}>
                <td className="mono">{d}</td><td>{FITTINGS.find((f) => f.dash === d)?.tube}</td>
                {(['JIC', 'SAE 45°', 'ORFS'] as const).map((t) => <td key={t}>{th(t, d) ? <button className="link" onClick={() => onPick(`${t === 'SAE 45°' ? 'SAE45' : t} ${d}`)}>{th(t, d)}</button> : '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="section-title">How to tell them apart</h2>
      <div className="card">
        <div className="fields">{Object.entries(SEATS).map(([k, v]) => <div key={k} className="field-row stacked"><strong>{k}</strong><span className="muted small">{v}</span></div>)}</div>
      </div>
      <h2 className="section-title">Metric 24° cone (DIN 2353)</h2>
      <div className="table-wrap">
        <table className="fit-table">
          <thead><tr><th>Light</th><th>Thread</th><th>Heavy</th><th>Thread</th></tr></thead>
          <tbody>
            {din.filter((f) => f.dash.startsWith('L')).map((l, i) => {
              const s = din.filter((f) => f.dash.startsWith('S'))[i]
              return <tr key={l.dash}><td className="mono">{l.dash}</td><td>{l.thread}</td><td className="mono">{s?.dash ?? ''}</td><td>{s?.thread ?? ''}</td></tr>
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small pad">Check a fitting with a seat-angle gauge and thread gauge before ordering. JIC and SAE 45° look alike but don't seal on each other.</p>
    </>
  )
}

function Grades() {
  return (
    <>
      <p className="muted small pad">Head markings on bolts and cap screws. Strength = minimum tensile.</p>
      <ul className="list">
        {GRADES.map((g) => (
          <li key={g.grade} className="card grade-card">
            <div className="row-title">{g.grade}</div>
            <div className="row-sub">Marked: {g.mark}</div>
            <div className="small">{g.strength}</div>
            <div className="muted small">{g.note}</div>
          </li>
        ))}
      </ul>
      <p className="muted small pad">Don't mix grades in one joint. Replace a Grade 8 or 10.9 bolt with the same grade or higher.</p>
    </>
  )
}
