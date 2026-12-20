import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, isActive, natural, type Part } from '../lib/db'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { decode, decodePart } from '../lib/sizes'
import { FITTINGS } from '../lib/threads'
import { AWG, awgName, FLANGES, identifyFlange, SMALL_WIRE_OCPD, wireFor, beltLength, BOLTS, boltTorque, centreDistance, FLA_1PH, FLA_3PH, fmtIn, fmtMm, FUSES, HOSE, hoseFromId, HP_LIST, hpName, identifyBelt, identifyFuse, INCH_GRADES, lengthIn, LUBES, METRIC_CLASSES, SECTIONS, SPEEDS, wrapAngle } from '../lib/shop'

type Tab = 'belt' | 'drive' | 'hose' | 'motor' | 'wire' | 'fuse' | 'torque' | 'flange'
const TABS: [Tab, string][] = [['belt', 'V-belt ID'], ['drive', 'Belt length'], ['hose', 'Hose'], ['motor', 'Motor amps'], ['wire', 'Wire amps'], ['fuse', 'Fuse ID'], ['torque', 'Bolt torque'], ['flange', 'Flanges']]
type Unit = 'in' | 'mm'

/** Shop tables: measure something, get the size to order. */
export function Shop({ tab: tab0 }: { tab?: string }) {
  const [tab, setTab] = useState<Tab>(TABS.some(([t]) => t === tab0) ? (tab0 as Tab) : 'belt')
  // Follow the address when it names another tab (a link into Shop tables), without losing typed values.
  useEffect(() => { if (TABS.some(([t]) => t === tab0)) setTab(tab0 as Tab) }, [tab0])
  // Keep the chosen tab in view in the sideways row (a link can open a tab far to the right).
  useEffect(() => { document.querySelector('.tabs-chips .chip.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }) }, [tab])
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
      {tab === 'motor' && <Motor />}
      {tab === 'fuse' && <Fuse unit={unit} setUnit={pickUnit} />}
      {tab === 'torque' && <Torque />}
      {tab === 'wire' && <Wire />}
      {tab === 'flange' && <Flanges unit={unit} setUnit={pickUnit} />}
    </div>
  )
}

function UnitSeg({ unit, setUnit, label }: { unit: Unit; setUnit: (u: Unit) => void; label?: string }) {
  return <div className="seg" role="group" aria-label={label ? `${label} unit` : 'Unit'}>{(['in', 'mm'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => setUnit(u)} aria-pressed={unit === u} aria-label={`${label ? label + ' in ' : ''}${u === 'in' ? 'inches' : 'millimetres'}`}>{u}</button>)}</div>
}
function Num({ label, value, set, unit, setUnit, hint }: { label: string; value: string; set: (s: string) => void; unit?: Unit; setUnit?: (u: Unit) => void; hint?: string }) {
  return (
    <label className="shop-field">
      <span className="label">{label}{hint && <span className="muted small"> · {hint}</span>}</span>
      <div className="dim-entry">
        <input type="text" inputMode="decimal" placeholder={unit === 'mm' ? 'mm' : unit === 'in' ? 'e.g. 1-1/2 or 1.5' : ''} value={value} onChange={(e) => set(e.target.value)} aria-label={label} />
        {unit && setUnit && <UnitSeg unit={unit} setUnit={setUnit} label={label} />}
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
  // Shaft centres closer than the two radii added: the pulleys would hit each other.
  const overlap = ok && cc !== undefined && Number.isFinite(cc) && cc < (big + small) / 2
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

      {overlap && <div className="warn static">The pulleys would overlap: the centre distance must be more than half the two diameters added ({both((big + small) / 2)}).</div>}
      {ok && !overlap && (mode === 'length' ? length : centre !== undefined) && (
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
    const re = new RegExp(`(^|[^\\d/])((-0?${h.dash}|#${h.dash})(?![\\d/])|${frac.replace('/', '\\/')}(″|"| ?in\\b| ?id\\b)|${h.dn}\\b)`, 'i')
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
            <div className="field-row"><span>1-wire max (1SN / 100R1S)</span><span>{r.hose.r1.toLocaleString()} psi</span></div>
            <div className="field-row"><span>2-wire max (2SN / 100R2S)</span><span>{r.hose.r2.toLocaleString()} psi</span></div>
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
          <thead><tr><th>Dash</th><th>ID</th><th>DN</th><th>1SN psi</th><th>2SN psi</th></tr></thead>
          <tbody>{HOSE.map((h) => <tr key={h.dash} className={r?.hose.dash === h.dash ? 'hl' : ''}><td className="mono">-{h.dash}</td><td>{h.idIn}</td><td>{h.dn}</td><td>{h.r1.toLocaleString()}</td><td>{h.r2.toLocaleString()}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="muted small pad">Maximum working pressures for EN 853 1SN / 2SN hose (same as SAE 100R1S / 100R2S). Older 100R1AT / 100R2AT hose is rated lower in most sizes. The pressure printed on the hose (layline) and the fitting's rating win: use the lower of the two.</p>
    </>
  )
}

function Motor() {
  const [phase, setPhase] = useState<'1' | '3'>(() => (localStorage.getItem('inv.motorPhase') === '1' ? '1' : '3'))
  const table = phase === '3' ? FLA_3PH : FLA_1PH
  const volts = Object.keys(table)
  const [v, setV] = useState(() => localStorage.getItem('inv.motorVolts') ?? '460')
  const volt = volts.includes(v) ? v : volts[volts.length - 1]
  const [hp, setHp] = useState<number>()
  const [kw, setKw] = useState('')
  const kwn = Number(kw.replace(',', '.'))
  const pick = (p: '1' | '3') => { setPhase(p); localStorage.setItem('inv.motorPhase', p) }
  const pickV = (x: string) => { setV(x); localStorage.setItem('inv.motorVolts', x) }
  const rows = HP_LIST.map((h, i) => ({ h, a: table[volt][i] })).filter((r) => r.a !== undefined)
  return (
    <>
      <div className="seg mode-seg">
        <button className={phase === '3' ? 'on' : ''} onClick={() => pick('3')}>3-phase</button>
        <button className={phase === '1' ? 'on' : ''} onClick={() => pick('1')}>Single-phase</button>
      </div>
      <div className="chips">{volts.map((x) => <button key={x} className={`chip ${x === volt ? 'on' : ''}`} onClick={() => pickV(x)}>{x} V</button>)}</div>
      <div className="table-wrap">
        <table className="fit-table motor-table">
          <thead><tr><th>HP</th><th>kW</th><th>Full-load amps</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.h} className={hp === r.h ? 'hl' : ''} onClick={() => setHp(r.h)}><td>{hpName(r.h)}</td><td>{(r.h * 0.746).toFixed(r.h < 2 ? 2 : 1)}</td><td><strong>{r.a}</strong> A</td></tr>)}</tbody>
        </table>
      </div>
      <p className="muted small pad">Code table amps (NEC 430.248 / 430.250) for sizing wire, breakers and fuses. Set overloads from the <strong>nameplate</strong> FLA, not this table.</p>
      <h2 className="section-title">kW ↔ HP</h2>
      <div className="dim-entry"><input type="text" inputMode="decimal" placeholder="kW" value={kw} onChange={(e) => setKw(e.target.value)} aria-label="Kilowatts" /><span className="conv-out">{kwn > 0 ? `= ${(kwn / 0.746).toFixed(2)} HP` : '1 HP = 0.746 kW'}</span></div>
      <h2 className="section-title">Speed (60 Hz)</h2>
      <div className="table-wrap">
        <table className="fit-table">
          <thead><tr><th>Poles</th><th>Synchronous</th><th>Typical nameplate</th></tr></thead>
          <tbody>{SPEEDS.map(([p, s, n]) => <tr key={p}><td>{p}</td><td>{s} rpm</td><td>≈ {n} rpm</td></tr>)}</tbody>
        </table>
      </div>
    </>
  )
}

function Fuse({ unit, setUnit }: { unit: Unit; setUnit: (u: Unit) => void }) {
  const [dia, setDia] = useState('')
  const [len, setLen] = useState('')
  const [all, setAll] = useState(false)
  const d = lengthIn(dia, unit), l = lengthIn(len, unit)
  const res = d && l ? identifyFuse(d, l) : []
  const size = (f: { dia: number; len: number }) => (unit === 'mm' ? `${(f.dia * 25.4).toFixed(1)} × ${(f.len * 25.4).toFixed(0)} mm` : `${fmtFrac(f.dia)} × ${fmtFrac(f.len)}″`)
  const Item = ({ f }: { f: (typeof FUSES)[number] }) => (
    <li className="card shop-result">
      <div className="shop-head"><strong>{f.name}</strong></div>
      <div className="small">{size(f)} · {f.amps} · {f.volts}</div>
      {f.note && <div className="muted small">{f.note}</div>}
    </li>
  )
  return (
    <>
      <div className="card"><p className="small">Measure the fuse body: <strong>diameter</strong> of the end cap and <strong>overall length</strong>. Always replace with the same class, amps and voltage printed on the old fuse or the equipment label.</p></div>
      <Num label="Diameter" value={dia} set={setDia} unit={unit} setUnit={setUnit} />
      <Num label="Length" value={len} set={setLen} unit={unit} setUnit={setUnit} />
      {d && l && (
        <>
          <h2 className="section-title">Could be ({res.length})</h2>
          {!res.length && <p className="muted small pad">No common cartridge fuse is that size. Blade fuses (over 60 A) and Class T / CF aren't listed.</p>}
          <ul className="list">{res.map((f) => <Item key={f.name} f={f} />)}</ul>
        </>
      )}
      <button className="btn ghost wide" onClick={() => setAll(!all)}>{all ? 'Hide all sizes' : 'Show all sizes'}</button>
      {all && <ul className="list">{FUSES.map((f) => <Item key={f.name} f={f} />)}</ul>}
    </>
  )
}
const fmtFrac = (v: number) => {
  const w = Math.floor(v + 1e-9), r = Math.round((v - w) * 32)
  if (r === 0) return String(w)
  if (r === 32) return String(w + 1)
  let n = r, den = 32
  while (n % 2 === 0) { n /= 2; den /= 2 }
  return `${w ? w + '-' : ''}${n}/${den}`
}

function Wire() {
  const [amps, setAmps] = useState('')
  const a = Number(amps.replace(',', '.'))
  const w60 = a > 0 ? wireFor(a, 1) : undefined, w75 = a > 0 ? wireFor(a, 2) : undefined
  return (
    <>
      <div className="card"><p className="small">What wire for a load? Type the amps the circuit carries (nameplate amps, or the Motor amps table for motors). Copper only.</p></div>
      <Num label="Load amps" value={amps} set={setAmps} />
      {a > 0 && (
        <div className="card shop-result wire-pick">
          {w60 || w75 ? (
            <>
              <div><span className="muted small">60 °C: circuits up to 100 A, unless the breaker and equipment are marked 75 °C</span><br /><strong>{w60 ? awgName(w60[0]) : 'Over 500 kcmil'}</strong></div>
              <div><span className="muted small">75 °C: over 100 A, or everything on the circuit marked 75 °C</span><br /><strong>{w75 ? awgName(w75[0]) : 'Over 500 kcmil'}</strong></div>
              <p className="muted small">Continuous load (3 hours or more)? Size for {Math.ceil(a * 1.25)} A (× 1.25). Motor circuits: use 125% of the Motor amps table value.</p>
            </>
          ) : <strong>Over 500 kcmil: use parallel runs; check with an electrician.</strong>}
        </div>
      )}
      <div className="table-wrap">
        <table className="fit-table wire-table">
          <thead><tr><th>Copper</th><th>60 °C</th><th>75 °C</th><th>90 °C</th></tr></thead>
          <tbody>{AWG.map((r) => <tr key={r[0]} className={w60?.[0] === r[0] || w75?.[0] === r[0] ? 'hl' : ''}><td>{awgName(r[0])}</td><td>{r[1]} A</td><td>{r[2]} A</td><td>{r[3]} A</td></tr>)}</tbody>
        </table>
      </div>
      <p className="muted small pad">NEC Table 310.16: copper (THHN / THWN-2 / XHHW), no more than 3 current-carrying wires together, 30 °C (86 °F) room. Hotter rooms or more wires in one conduit need derating. Breaker or fuse on small wire: 14 AWG max {SMALL_WIRE_OCPD['14']} A, 12 AWG max {SMALL_WIRE_OCPD['12']} A, 10 AWG max {SMALL_WIRE_OCPD['10']} A. The 90 °C column is only for derating. Aluminum wire is not listed.</p>
    </>
  )
}

function Flanges({ unit, setUnit }: { unit: Unit; setUnit: (u: Unit) => void }) {
  const [cls, setCls] = useState<'150' | '300'>(() => (localStorage.getItem('inv.flangeClass') === '300' ? '300' : '150'))
  const pick = (c: '150' | '300') => { setCls(c); localStorage.setItem('inv.flangeClass', c) }
  const [bc, setBc] = useState('')
  const [bolts, setBolts] = useState(0)
  const b = lengthIn(bc, unit)
  const hits = b ? identifyFlange(b, bolts || undefined) : []
  const len = (v: number) => (unit === 'mm' ? `${Math.round(v * 25.4)}` : v.toFixed(2))
  return (
    <>
      <div className="card"><p className="small">Which flange is it? Measure the <strong>bolt circle</strong>: centre of one bolt hole to the centre of the one straight across. With 4 bolts, measure two side by side and multiply by 1.414.</p></div>
      <Num label="Bolt circle" value={bc} set={setBc} unit={unit} setUnit={setUnit} />
      <div className="chips">{[0, 4, 8, 12, 16].map((n) => <button key={n} className={`chip ${bolts === n ? 'on' : ''}`} onClick={() => setBolts(n)}>{n ? `${n} bolts` : 'Any bolts'}</button>)}</div>
      {b && (
        <>
          <h2 className="section-title">Could be ({hits.length})</h2>
          {!hits.length && <p className="muted small pad">No Class 150 or 300 flange (½–12″) has that bolt circle. Check the measurement; it may be a metric (EN / DIN) or Class 600+ flange.</p>}
          <ul className="list">{hits.map(({ cls: c, f }) => (
            <li key={c + f.nps} className="card shop-result">
              <div className="shop-head"><strong>{f.nps}″ Class {c}</strong></div>
              <div className="small">{f.bolts} × {f.bolt}″ bolts · flange OD {len(f.od)}{unit === 'mm' ? ' mm' : '″'}</div>
              <div className="muted small">Ring gasket {len(f.gasketId)} × {len(f.gasketOd)}{unit === 'mm' ? ' mm' : '″'} (ID × OD)</div>
            </li>
          ))}</ul>
        </>
      )}
      <h2 className="section-title">All sizes</h2>
      <div className="seg mode-seg">
        <button className={cls === '150' ? 'on' : ''} onClick={() => pick('150')}>Class 150</button>
        <button className={cls === '300' ? 'on' : ''} onClick={() => pick('300')}>Class 300</button>
      </div>
      <div className="table-wrap">
        <table className="fit-table flange-table">
          <thead><tr><th>Pipe</th><th>Bolts</th><th>Bolt circle</th><th>Flange OD</th><th>Gasket ID × OD</th></tr></thead>
          <tbody>{FLANGES[cls].map((f) => <tr key={f.nps} className={hits.some((h) => h.cls === cls && h.f.nps === f.nps) ? 'hl' : ''}><td>{f.nps}″</td><td>{f.bolts} × {f.bolt}″</td><td>{len(f.bc)}</td><td>{len(f.od)}</td><td>{len(f.gasketId)} × {len(f.gasketOd)}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="muted small pad">ASME B16.5 flanges; flat ring gaskets for raised-face flanges per ASME B16.21, {unit === 'mm' ? 'mm' : 'inches'}. Full-face gaskets (flat-face flanges) match the flange OD and have bolt holes. Check the gasket maker’s chart for material and thickness.</p>
    </>
  )
}

function Torque() {
  const [metric, setMetric] = useState(() => localStorage.getItem('inv.torqueMetric') === '1')
  const [grade, setGrade] = useState<string>(metric ? '8.8' : '5')
  const [lube, setLube] = useState(0)
  const [fine, setFine] = useState(false)
  const grades: readonly string[] = metric ? METRIC_CLASSES : INCH_GRADES
  const g = grades.includes(grade) ? grade : grades[metric ? 0 : 1]
  const sys = (m: boolean) => { setMetric(m); localStorage.setItem('inv.torqueMetric', m ? '1' : ''); setGrade(m ? '8.8' : '5') }
  const coarse = ['1/4-20', '5/16-18', '3/8-16', '7/16-14', '1/2-13', '9/16-12', '5/8-11', '3/4-10', '7/8-9', '1-8', '1-1/8-7', '1-1/4-7']
  const list = BOLTS.filter((b) => b.metric === metric && (metric || coarse.includes(b.name) !== fine))
  const k = LUBES[lube][1]
  return (
    <>
      <div className="seg mode-seg">
        <button className={!metric ? 'on' : ''} onClick={() => sys(false)}>Inch (SAE)</button>
        <button className={metric ? 'on' : ''} onClick={() => sys(true)}>Metric</button>
      </div>
      <div className="chips">{grades.map((x) => <button key={x} className={`chip ${x === g ? 'on' : ''}`} onClick={() => setGrade(x)}>{metric ? `Class ${x}` : `Grade ${x}`}</button>)}</div>
      <div className="chips">{LUBES.map(([n], i) => <button key={n} className={`chip ${i === lube ? 'on' : ''}`} onClick={() => setLube(i)}>{n}</button>)}</div>
      {!metric && <div className="chips"><button className={`chip ${!fine ? 'on' : ''}`} onClick={() => setFine(false)}>Coarse (UNC)</button><button className={`chip ${fine ? 'on' : ''}`} onClick={() => setFine(true)}>Fine (UNF)</button></div>}
      <div className="table-wrap">
        <table className="fit-table torque-table">
          <thead><tr><th>Size</th><th>ft·lb</th><th>N·m</th><th>Clamp lb</th></tr></thead>
          <tbody>{list.map((b) => { const t = boltTorque(b, g, k); return <tr key={b.name}><td className="mono">{b.name}</td><td><strong>{t.ftlb < 20 ? `${Math.round(t.ftlb * 12)} in·lb` : Math.round(t.ftlb).toLocaleString()}</strong></td><td>{Math.round(t.nm).toLocaleString()}</td><td>{Math.round(t.clampLb / 10) * 10 > 0 ? (Math.round(t.clampLb / 10) * 10).toLocaleString() : ''}</td></tr> })}</tbody>
        </table>
      </div>
      <p className="muted small pad">Worked out for 75% of proof load with T = K × d × F (K {k}). A starting point for general bolting only: the equipment maker's torque spec always wins, and gaskets, flanges, soft metals and bolts into aluminium need less.</p>
    </>
  )
}
