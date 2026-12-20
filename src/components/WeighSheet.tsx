import { useEffect, useRef, useState } from 'react'
import { connectScale, hasBluetooth, type ScaleReading } from '../lib/btscale'
import { Icon } from './Thumb'
import { db, type Part } from '../lib/db'
import { fromGrams, num, piecesFromWeight, sampleHint, toGrams, WEIGHT_UNITS, type WeightUnit } from '../lib/weigh'

/** Count by weight: weigh some pieces (or use the weight saved last time), weigh them all, get the count. */
export function WeighSheet({ part, onCount, onClose }: { part: Part; onCount: (n: number) => void; onClose: () => void }) {
  const [unit, setUnit] = useState<WeightUnit>(() => (part.weightUnit && part.weightUnit in WEIGHT_UNITS ? part.weightUnit as WeightUnit : 'g'))
  const saved = part.pieceGrams && part.pieceGrams > 0 ? part.pieceGrams : undefined
  const [useSaved, setUseSaved] = useState(!!saved)
  const [sampleN, setSampleN] = useState('10')
  const [sampleW, setSampleW] = useState('')
  const [total, setTotal] = useState('')
  const [tare, setTare] = useState('')
  // Bluetooth scale: each reading goes into the weight box last tapped.
  const [target, setTarget] = useState<'sample' | 'total' | 'tare'>(saved ? 'total' : 'sample')
  const [scale, setScale] = useState<{ name: string; reading?: ScaleReading } | null>(null)
  const [scaleErr, setScaleErr] = useState('')
  const stop = useRef<() => void>(undefined)
  const targetRef = useRef(target)
  const unitRef = useRef(unit)
  targetRef.current = target
  unitRef.current = unit
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop.current?.() } }, [])
  const connect = async () => {
    setScaleErr('')
    try {
      const c = await connectScale((r) => {
        setScale((s) => s && { ...s, reading: r })
        const v = String(Math.round(fromGrams(toGrams(r.value, r.unit), unitRef.current) * 1000) / 1000)
        ;({ sample: setSampleW, total: setTotal, tare: setTare })[targetRef.current](v)
      }, () => { setScale(null); setScaleErr('Scale disconnected') })
      if (!alive.current) { c.stop(); return } // sheet closed while connecting
      stop.current = c.stop
      setScale({ name: c.name })
    } catch (e) {
      const m = (e as Error).name === 'NotFoundError' ? '' : (e as Error).message
      setScaleErr(m ? `Couldn't connect: ${m}` : '')
    }
  }

  const n = num(sampleN)
  const piece = useSaved && saved ? fromGrams(saved, unit) : n > 0 ? num(sampleW) / n : NaN
  const tareV = tare.trim() ? num(tare) : 0
  const count = piecesFromWeight(num(total), piece, tareV)
  const short = num(total) - tareV < 0
  const sampleTooBig = !useSaved && n > 0 && num(sampleW) > 0 && num(total) > 0 && num(sampleW) > num(total) - tareV
  const fmt = (v: number) => (v >= 100 ? v.toFixed(1) : v >= 1 ? v.toFixed(3) : v.toPrecision(3)).replace(/\.?0+$/, '')

  const save = async () => {
    if (count === undefined || sampleTooBig) return
    const pieceGrams = toGrams(piece, unit)
    await db.parts.update(part.id, { pieceGrams, weightUnit: unit })
    onCount(count)
  }

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Count by weight" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet-card weigh scroll" onSubmit={(e) => { e.preventDefault(); save() }}>
        <h2>Count by weight</h2>
        <p className="muted small">{part.partNumber || part.description} · any scale, same unit throughout</p>
        <div className="chips">
          {(Object.keys(WEIGHT_UNITS) as WeightUnit[]).map((u) => (
            <button type="button" key={u} className={unit === u ? 'chip on' : 'chip'} onClick={() => setUnit(u)}>{u}</button>
          ))}
        </div>

        {saved && (
          <div className="chips">
            <button type="button" className={useSaved ? 'chip on' : 'chip'} onClick={() => { setUseSaved(true); if (target === 'sample') setTarget('total') }}>Last time: {fmt(fromGrams(saved, unit))} {unit} each</button>
            <button type="button" className={!useSaved ? 'chip on' : 'chip'} onClick={() => { setUseSaved(false); setTarget('sample') }}>Weigh a sample</button>
          </div>
        )}

        {!useSaved && (
          <div className="weigh-row">
            <label>Pieces weighed<input type="number" inputMode="numeric" min={1} value={sampleN} onChange={(e) => setSampleN(e.target.value)} aria-label="Pieces weighed" /></label>
            <label>They weigh ({unit})<input type="number" inputMode="decimal" step="any" min={0} value={sampleW} onChange={(e) => setSampleW(e.target.value)} aria-label="Sample weight" onFocus={() => setTarget('sample')} autoFocus /></label>
          </div>
        )}
        <div className="weigh-row">
          <label>All of them ({unit})<input type="number" inputMode="decimal" step="any" min={0} value={total} onChange={(e) => setTotal(e.target.value)} aria-label="Total weight" onFocus={() => setTarget('total')} autoFocus={useSaved} /></label>
          <label>Bin or bag ({unit})<input type="number" inputMode="decimal" step="any" min={0} placeholder="0" value={tare} onChange={(e) => setTare(e.target.value)} aria-label="Container weight" onFocus={() => setTarget('tare')} /></label>
        </div>

        {hasBluetooth() && (scale
          ? <p className="bt-scale small" aria-live="polite"><Icon name="scale" size={16} /> {scale.name}{scale.reading ? `: ${scale.reading.value} ${scale.reading.unit}` : ': waiting for a weight…'} → <strong>{target === 'sample' ? 'pieces weighed' : target === 'total' ? 'all of them' : 'bin or bag'}</strong> <span className="muted">(tap a box to change)</span></p>
          : <button type="button" className="btn small bt-btn" onClick={connect}><Icon name="scale" size={16} /> Read from Bluetooth scale</button>)}
        {scaleErr && <p className="off-text small">{scaleErr}</p>}

        <div className="weigh-result" aria-live="polite">
          {count !== undefined && !sampleTooBig ? (
            <><strong>{count.toLocaleString()}</strong> <span className="muted">{part.uom || 'pcs'}</span>
              <span className="muted small block">{fmt(piece)} {unit} each{!useSaved && sampleHint(n) ? ` · ${sampleHint(n)}` : ''}</span></>
          ) : (
            <span className="muted">{short ? 'The bin weighs more than the total.' : sampleTooBig ? 'The sample weighs more than the total.' : 'Enter the weights to see the count.'}</span>
          )}
        </div>

        <div className="row-btns">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={count === undefined || sampleTooBig}>Use {count ?? ''}</button>
        </div>
      </form>
    </div>
  )
}
