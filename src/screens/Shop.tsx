import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, isActive, natural, type Part } from '../lib/db'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { decode, decodePart } from '../lib/sizes'
import { FITTINGS } from '../lib/threads'
import { beltLength, centreDistance, fmtIn, fmtMm, HOSE, hoseFromId, identifyBelt, lengthIn, SECTIONS, wrapAngle } from '../lib/shop'

type Tab = 'belt' | 'drive' | 'hose'
const TABS: [Tab, string][] = [['belt', 'V-belt ID'], ['drive', 'Belt length'], ['hose', 'Hose']]
type Unit = 'in' | 'mm'

/** Shop tables: measure something, get the size to order. */
export function Shop({ tab: tab0 }: { tab?: string }) {
  const [tab, setTab] = useState<Tab>(TABS.some(([t]) => t === tab0) ? (tab0 as Tab) : 'belt')
  const [unit, setUnit] = useState<Unit>(() => (localStorage.getItem('inv.shopUnit') === 'mm' ? 'mm' : 'in'))
  const pickUnit = (u: Unit) => { setUnit(u); localStorage.setItem('inv.shopUnit', u) }
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Shop tables</h1>
      </header>
      <div className="chips tabs-chips" role="tablist">
        {TABS.map(([t, label]) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'chip on' : 'chip'} onClick={() => { setTab(t); history.replaceState(null, '', `#/shop?tab=${t}`) }}>{label}</button>)}
      </div>
      {tab === 'belt' && <BeltId unit={unit} setUnit={pickUnit} parts={parts} />}
      {tab === 'drive' && <Drive unit={unit} setUnit={pickUnit} parts={parts} />}
      {tab === 'hose' && <Hose unit={unit} setUnit={pickUnit} parts={parts} />}
    </div>
  )
}

function UnitSeg({ unit, setUnit }: { unit: Unit; setUnit: (u: Unit) => void }) {
  return <div className="seg">{(['in', 'mm'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => setUnit(u)}>{u}</button>)}</div>
}
function Num({ label, value, set, unit, setUnit, hint }: { label: string; value: string; set: (s: string) => void; unit?: Unit; setUnit?: (u: Unit) => void; hint?: string }) {
  return (
    <label className="shop-field">
      <span className="label">{label}{hint && <span className="muted small"> · {hint}</span>}</span>
      <div className="dim-entry">
        <input type="text" inputMode="decimal" placeholder={unit === 'mm' ? 'mm' : unit === 'in' ? 'e.g. 1-1/2 or 1.5' : ''} value={value} onChange={(e) => set(e.target.value)} aria-label={label} />
        {unit && setUnit && <UnitSeg unit={unit} setUnit={setUnit} />}
      </div>
    </label>
  )
}

/** Parts that decode to the same size as this code (a belt number). */
function InStock({ code, parts }: { code: string; parts?: Part[] }) {
  const settings = useSettings()
  const key = decode(code)?.key
  const hits = useMemo(() => (key && parts ? parts.filter((p) => decodePart(p)?.key === key).sort((a, b) => natural(a.partNumber, b.partNumber)) : []), [key, parts])
  if (!hits.length) return <span className="muted small">Not in stock</span>
  return (
    <ul className="stock-mini">
      {hits.map((p) => (
        <li key={p.id}><button onClick={() => go(`/part/${p.id}`)}><Thumb partId={p.id} hasPhoto={p.hasPhoto} /><span><strong>{p.partNumber}</strong> · {p.quantity} {p.uom}<span className="muted small block">{cageName(settings, p.cage)}{p.location ? ` · ${p.location}` : ''}</span></span></button></li>
      ))}
    </ul>
  )
}

function BeltId({ unit, setUnit, parts }: { unit: Unit; setUnit: (u: Unit) => void; parts?: Part[] }) {
  const [top, setTop] = useState('')
  const [depth, setDepth] = useState('')
  const [len, setLen] = useState('')
  const t = lengthIn(top, unit), d = lengthIn(depth, unit), o = lengthIn(len, unit)
  const res = useMemo(() => (t ? identifyBelt(t, d, o) : []), [t, d, o])
  return (
    <>
      <div className="card"><p className="small">Measure the old belt with calipers: <strong>top width</strong> (the wide flat side) and, if you can, <strong>thickness</strong>. For the length, run a tape around the <strong>outside</strong> (back) of the belt. A stretched belt reads a little long.</p></div>
      <Num label="Top width" value={top} set={setTop} unit={unit} setUnit={setUnit} />
      <Num label="Thickness" hint="optional, tells A from 4L, 3V from 3L" value={depth} set={setDepth} unit={unit} setUnit={setUnit} />
      <Num label="Outside length" hint="optional" value={len} set={setLen} unit={unit} setUnit={setUnit} />
      {t && (
        <>
          <h2 className="section-title">Could be ({res.length})</h2>
          {!res.length && <p className="muted small pad">No standard V-belt section has that top width. Check the measurement, or it may be a ribbed or timing belt (look it up in Size lookup).</p>}
          <ul className="list">
            {res.map((m) => (
              <li key={m.section.name} className="card shop-result">
                <div className="shop-head"><strong className="big-code">{m.number ? m.number.split(' ')[0] : m.section.name}</strong><span className="muted small">{m.section.family}</span></div>
                <div className="small">{m.section.name} section: top {fmtIn(m.section.top)} ({(m.section.top * 25.4).toFixed(1)} mm) × {fmtIn(m.section.depth)} thick. {m.section.note}.</div>
                {m.number?.includes('check') && <div className="warn-text small">Nearest number is not a usual stock length: check the measurement.</div>}
                {m.number && <InStock code={m.number.split(' ')[0]} parts={parts} />}
              </li>
            ))}
          </ul>
          {res.length > 1 && !d && <p className="muted small pad">Several sections share that width. Measure the thickness to narrow it down, or look for a number printed on the belt's back.</p>}
          {o && <p className="muted small pad">Lengths are worked out from the outside length and can be one size off. Go one size shorter if the old belt is badly stretched.</p>}
        </>
      )}
    </>
  )
}

function Drive({ unit, setUnit, parts }: { unit: Unit; setUnit: (u: Unit) => void; parts?: Part[] }) {
  const [mode, setMode] = useState<'length' | 'centre'>('length')
  const [section, setSection] = useState('')
  const [d1, setD1] = useState('')
  const [d2, setD2] = useState('')
  const [c, setC] = useState('')
  const [beltLen, setBeltLen] = useState('')
  const [rpm, setRpm] = useState('')
  const sec = SECTIONS.find((s) => s.name === section)
  const off = sec?.odToPd ?? 0
  const a = lengthIn(d1, unit), b = lengthIn(d2, unit), C = lengthIn(c, unit), L = lengthIn(beltLen, unit)
  const pa = a ? a - off : undefined, pb = b ? b - off : undefined
  const ok = pa && pb && pa > 0 && pb > 0
  const big = ok ? Math.max(pa, pb) : 0, small = ok ? Math.min(pa, pb) : 0
  const length = ok && C && mode === 'length' ? beltLength(big, small, C) : undefined
  const centre = ok && L && mode === 'centre' ? centreDistance(L, big, small) : undefined
  const cc = mode === 'length' ? C : centre
  const r = Number(rpm)
  const both = (v: number) => (unit === 'mm' ? `${fmtMm(v)} (${fmtIn(v)})` : `${fmtIn(v)} (${fmtMm(v)})`)
  return (
    <>
      <div className="seg mode-seg">
        <button className={mode === 'length' ? 'on' : ''} onClick={() => setMode('length')}>Belt length</button>
        <button className={mode === 'centre' ? 'on' : ''} onClick={() => setMode('centre')}>Centre distance</button>
      </div>
      <label className="shop-field">
        <span className="label">Belt section <span className="muted small">· converts sheave OD to pitch diameter</span></span>
        <select value={section} onChange={(e) => setSection(e.target.value)} aria-label="Belt section">
          <option value="">Diameters are pitch diameters</option>
          {SECTIONS.map((s) => <option key={s.name} value={s.name}>{s.name} ({s.family}): I measured the OD</option>)}
        </select>
      </label>
      <Num label="Driver pulley (motor)" value={d1} set={setD1} unit={unit} setUnit={setUnit} hint={sec ? 'outside dia.' : 'pitch dia.'} />
      <Num label="Driven pulley" value={d2} set={setD2} unit={unit} setUnit={setUnit} hint={sec ? 'outside dia.' : 'pitch dia.'} />
      {mode === 'length'
        ? <Num label="Centre distance" hint="shaft centre to shaft centre" value={c} set={setC} unit={unit} setUnit={setUnit} />
        : <Num label="Belt pitch length" value={beltLen} set={setBeltLen} unit={unit} setUnit={setUnit} />}
      <Num label="Motor rpm" hint="optional" value={rpm} set={setRpm} />

      {ok && (mode === 'length' ? length : centre !== undefined) && (
        <div className="card shop-result">
          {mode === 'length' && length && (
            <>
              <div className="shop-head"><span className="muted small">Belt pitch length</span><strong className="big-code">{both(length)}</strong></div>
              <div className="belt-picks">
                {(sec ? [sec] : SECTIONS.filter((s) => ['A', 'B', '3V', '5V', '4L'].includes(s.name))).map((s) => {
                  const n = s.fromPitch(length).split(' ')[0]
                  return <div key={s.name} className="belt-pick"><strong className="mono">{n}</strong><InStock code={n} parts={parts} /></div>
                })}
              </div>
            </>
          )}
          {mode === 'centre' && (
            Number.isNaN(centre)
              ? <p className="warn-text">That belt is too short for these pulleys.</p>
              : <div className="shop-head"><span className="muted small">Centre distance</span><strong className="big-code">{both(centre!)}</strong></div>
          )}
          {cc !== undefined && Number.isFinite(cc) && cc > 0 && (
            <div className="fields compact">
              {sec && <div className="field-row"><span>Pitch diameters</span><span>{fmtIn(pa!)} / {fmtIn(pb!)}</span></div>}
              <div className="field-row"><span>Speed ratio</span><span>{(pb! / pa!).toFixed(2)} : 1</span></div>
              {r > 0 && <div className="field-row"><span>Driven speed</span><span>≈ {Math.round((r * pa!) / pb!).toLocaleString()} rpm</span></div>}
              {r > 0 && <div className="field-row"><span>Belt speed</span><span>≈ {Math.round((Math.PI * pa! * r) / 12).toLocaleString()} ft/min</span></div>}
              <div className="field-row"><span>Wrap on small pulley</span><span className={wrapAngle(big, small, cc) < 120 ? 'warn-text' : ''}>{Math.round(wrapAngle(big, small, cc))}°{wrapAngle(big, small, cc) < 120 ? ' (low: belt may slip)' : ''}</span></div>
            </div>
          )}
        </div>
      )}
      <p className="muted small pad">Pitch length assumes the belt rides at the pitch line. Allow take-up to fit the belt and tension it. Numbers are the nearest standard size: check the maker's list.</p>
    </>
  )
}

function Hose({ unit, setUnit, parts }: { unit: Unit; setUnit: (u: Unit) => void; parts?: Part[] }) {
  const settings = useSettings()
  const [id, setId] = useState('')
  const v = lengthIn(id, unit)
  const r = v ? hoseFromId(v) : undefined
  const jic = (dash: number) => FITTINGS.find((f) => f.type === 'JIC' && f.dash === `-${dash}`)?.thread
  const stock = useMemo(() => {
    if (!r || !parts) return []
    const h = r.hose
    const frac = h.idIn.replace('″', '')
    const re = new RegExp(`(^|[^\\d/])(-0?${h.dash}|#${h.dash}|${frac.replace('/', '\\/')}(″|"| ?in\\b| ?id\\b)|${h.dn}\\b)`, 'i')
    return parts.filter((p) => /hose/i.test(`${p.description} ${p.category ?? ''}`) && re.test(`${p.partNumber} ${p.description} ${p.mfrPartNumber}`)).sort((a, b) => natural(a.partNumber, b.partNumber))
  }, [r, parts])
  return (
    <>
      <div className="card"><p className="small">Hose dash size = <strong>inside</strong> diameter in sixteenths of an inch (-8 = 1/2″ ID). Measure the ID at a cut end, or read the layline printed on the hose. Tube is different: its dash size is the <strong>outside</strong> diameter.</p></div>
      <Num label="Hose inside diameter" value={id} set={setId} unit={unit} setUnit={setUnit} />
      {r && (
        <div className="card shop-result">
          <div className="shop-head"><strong className="big-code">-{r.hose.dash}</strong><span className="muted small">{r.hose.idIn} ID · {r.hose.idMm} mm · {r.hose.dn}</span></div>
          {Math.abs(r.off) > 0.06 && <div className="warn-text small">{Math.round(Math.abs(r.off) * 100)}% off the nearest size: measure again.</div>}
          <div className="fields compact">
            <div className="field-row"><span>JIC end for this hose</span><span>{jic(r.hose.dash) ?? '—'}</span></div>
            <div className="field-row"><span>100R1AT (1 wire) max</span><span>{r.hose.r1.toLocaleString()} psi</span></div>
            <div className="field-row"><span>100R2AT (2 wire) max</span><span>{r.hose.r2.toLocaleString()} psi</span></div>
          </div>
          {stock.length > 0 && (
            <>
              <div className="label">Hose in stock that mentions this size</div>
              <ul className="stock-mini">{stock.map((p) => <li key={p.id}><button onClick={() => go(`/part/${p.id}`)}><Thumb partId={p.id} hasPhoto={p.hasPhoto} /><span><strong>{p.partNumber}</strong> · {p.quantity} {p.uom}<span className="muted small block">{p.description} · {cageName(settings, p.cage)}{p.location ? ` ${p.location}` : ''}</span></span></button></li>)}</ul>
            </>
          )}
        </div>
      )}
      <h2 className="section-title">Hose sizes</h2>
      <div className="table-wrap">
        <table className="fit-table">
          <thead><tr><th>Dash</th><th>ID</th><th>DN</th><th>R1AT psi</th><th>R2AT psi</th></tr></thead>
          <tbody>{HOSE.map((h) => <tr key={h.dash} className={r?.hose.dash === h.dash ? 'hl' : ''}><td className="mono">-{h.dash}</td><td>{h.idIn}</td><td>{h.dn}</td><td>{h.r1.toLocaleString()}</td><td>{h.r2.toLocaleString()}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="muted small pad">Typical SAE J517 maximum working pressures. The pressure printed on the hose (layline) and the fitting's rating win: use the lower of the two.</p>
    </>
  )
}
