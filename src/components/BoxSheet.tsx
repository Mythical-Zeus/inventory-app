import { useEffect, useRef, useState } from 'react'
import { db, type Part } from '../lib/db'
import { countPileImage, type PileResult } from '../lib/pile'
import { reelLength, reelOut, THHN_OD, toOut, type ReelUnit } from '../lib/reel'
import { Icon } from './Thumb'

const num = (s: string) => (s.trim() === '' ? 0 : Number(s.replace(',', '.')))

const byLength = (uom: string) => /^(ft|feet|foot|lf|m|mtr|meter|meters|metre|metres)$/i.test(uom.trim())

/** Count by the box (full boxes × how many in a box, plus loose), or by the reel (length from the reel's size). */
export function BoxSheet({ part, onCount, onClose }: { part: Part; onCount: (n: number) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'box' | 'reel'>(part.reel || byLength(part.uom) ? 'reel' : 'box')
  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label={mode === 'box' ? 'Count by the box' : 'Count a reel'} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card weigh box-sheet scroll">
        <div className="seg mode-seg" role="group" aria-label="Count by">
          <button type="button" className={mode === 'box' ? 'on' : ''} aria-pressed={mode === 'box'} onClick={() => setMode('box')}>Boxes</button>
          <button type="button" className={mode === 'reel' ? 'on' : ''} aria-pressed={mode === 'reel'} onClick={() => setMode('reel')}>Reel</button>
        </div>
        {mode === 'box' ? <BoxCount part={part} onCount={onCount} onClose={onClose} /> : <ReelCount part={part} onCount={onCount} onClose={onClose} />}
      </div>
    </div>
  )
}

/** Wire, cable, hose or chain on a reel: measure the reel instead of unrolling it. */
function ReelCount({ part, onCount, onClose }: { part: Part; onCount: (n: number) => void; onClose: () => void }) {
  const r = part.reel
  const [unit, setUnit] = useState<ReelUnit>(r?.unit ?? 'in')
  const [outside, setOutside] = useState('')
  const [core, setCore] = useState(r ? String(r.core) : '')
  const [width, setWidth] = useState(r ? String(r.width) : '')
  const [thick, setThick] = useState(r ? String(r.thick) : '')
  const out = reelOut(part.uom)
  const len = reelLength(num(outside), num(core), num(width), num(thick))
  const total = len === undefined ? undefined : toOut(len, unit, out)
  const why = !outside || !core || !width || !thick ? 'Enter the four sizes' : num(outside) <= num(core) ? 'The outside of the wire must be bigger than the core' : len === undefined ? 'Check the sizes' : ''
  const swap = (u: ReelUnit) => {
    if (u === unit) return
    const f = u === 'mm' ? 25.4 : 1 / 25.4
    const conv = (v: string, d: number) => (v.trim() === '' || !Number.isFinite(num(v)) ? v : String(Math.round(num(v) * f * 10 ** d) / 10 ** d))
    const big = u === 'mm' ? 1 : 3
    setOutside(conv(outside, big)); setCore(conv(core, big)); setWidth(conv(width, big)); setThick(conv(thick, u === 'mm' ? 2 : 3))
    setUnit(u)
  }
  const save = async () => {
    if (total === undefined) return
    const reel = { unit, core: num(core), width: num(width), thick: num(thick) }
    if (JSON.stringify(reel) !== JSON.stringify(part.reel)) await db.parts.update(part.id, { reel })
    onCount(total)
  }
  return (
    <form className="weigh" onSubmit={(e) => { e.preventDefault(); save() }}>
      <h2>Count a reel</h2>
      <p className="muted small">{part.partNumber || part.description}{r ? ' · reel sizes from last time' : ''}</p>
      <div className="seg" role="group" aria-label="Reel sizes in">
        {(['in', 'mm'] as const).map((u) => <button type="button" key={u} className={unit === u ? 'on' : ''} aria-pressed={unit === u} onClick={() => swap(u)} aria-label={u === 'in' ? 'Reel sizes in inches' : 'Reel sizes in millimetres'}>{u}</button>)}
      </div>
      <div className="weigh-row">
        <label>Across the wire (outside)<input type="number" inputMode="decimal" step="any" min={0} value={outside} onChange={(e) => setOutside(e.target.value)} aria-label="Outside of the wound wire" autoFocus /></label>
        <label>Core (drum)<input type="number" inputMode="decimal" step="any" min={0} value={core} onChange={(e) => setCore(e.target.value)} aria-label="Core diameter" /></label>
      </div>
      <div className="weigh-row">
        <label>Inside width<input type="number" inputMode="decimal" step="any" min={0} value={width} onChange={(e) => setWidth(e.target.value)} aria-label="Inside width between the flanges" /></label>
        <label>Wire thickness<input type="number" inputMode="decimal" step="any" min={0} value={thick} onChange={(e) => setThick(e.target.value)} aria-label="Wire outside diameter" /></label>
      </div>
      <div className="chips" role="group" aria-label="THHN wire size">
        <span className="muted small">THHN:</span>
        {THHN_OD.map(([awg, d]) => <button type="button" key={awg} className="chip" onClick={() => setThick(String(unit === 'in' ? d : Math.round(d * 25.4 * 100) / 100))}>{awg} AWG</button>)}
      </div>
      <div className="weigh-result" aria-live="polite">
        {total !== undefined ? <><strong className="box-total">{total}</strong> <span className="muted">{out === 'm' ? 'metres' : 'feet'}, about (±10%)</span></> : <span className="muted">{why}</span>}
      </div>
      <p className="muted small">Measure across the wound wire, not the flanges. Thickness is the wire’s outside, insulation included.</p>
      <div className="row-btns">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={total === undefined}>{total !== undefined ? `Use ${total}` : 'Use'}</button>
      </div>
    </form>
  )
}

function BoxCount({ part, onCount, onClose }: { part: Part; onCount: (n: number) => void; onClose: () => void }) {
  const [boxes, setBoxes] = useState('')
  const [per, setPer] = useState(part.packSize ? String(part.packSize) : '')
  const [loose, setLoose] = useState('')
  const [photo, setPhoto] = useState(false)
  const b = num(boxes), p = num(per), l = num(loose)
  const ok = [b, p, l].every((v) => Number.isFinite(v) && v >= 0) && (b === 0 || p > 0) && (b > 0 || loose.trim() !== '')
  const total = ok ? Math.round((b * p + l) * 1000) / 1000 : undefined

  const save = async () => {
    if (total === undefined) return
    // Remember the box size for next time.
    if (b > 0 && p > 0 && p !== part.packSize) await db.parts.update(part.id, { packSize: p })
    onCount(total)
  }

  return (
    <>
      <form className="weigh" onSubmit={(e) => { e.preventDefault(); save() }}>
        <h2>Count by the box</h2>
        <p className="muted small">{part.partNumber || part.description}</p>
        <div className="weigh-row">
          <label>Full boxes<input type="number" inputMode="numeric" min={0} value={boxes} onChange={(e) => setBoxes(e.target.value)} aria-label="Full boxes" autoFocus /></label>
          <label>In each box<input type="number" inputMode="decimal" step="any" min={0} placeholder="e.g. 25" value={per} onChange={(e) => setPer(e.target.value)} aria-label="How many in each box" /></label>
        </div>
        <div className="weigh-row">
          <label>Loose<input type="number" inputMode="decimal" step="any" min={0} placeholder="0" value={loose} onChange={(e) => setLoose(e.target.value)} aria-label="Loose pieces" /></label>
          <button type="button" className="btn pile-btn" onClick={() => setPhoto(true)}><Icon name="camera" size={18} /> Count loose from a photo</button>
        </div>
        <div className="weigh-result" aria-live="polite">
          {total !== undefined ? <><strong className="box-total">{total}</strong> <span className="muted">{b > 0 ? `= ${b} × ${p}${l ? ` + ${l}` : ''}` : 'loose'}</span></> : <span className="muted">{b > 0 && !(p > 0) ? 'Enter how many are in each box' : 'Enter the boxes and the loose ones'}</span>}
        </div>
        <div className="row-btns">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={total === undefined}>{total !== undefined ? `Use ${total}` : 'Use'}</button>
        </div>
      </form>
      {photo && <PileCount onCount={(n) => { setLoose(String(n)); setPhoto(false) }} onClose={() => setPhoto(false)} />}
    </>
  )
}

/** Take a photo of parts spread out on a plain surface: dots mark each one found. Tap to add a missed one, tap a dot to take it off. */
export function PileCount({ onCount, onClose }: { onCount: (n: number) => void; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<ImageBitmap>()
  const [res, setRes] = useState<PileResult>()
  const [dots, setDots] = useState<{ x: number; y: number }[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => { input.current?.click() }, [])
  useEffect(() => () => img?.close(), [img])

  const pick = async (f?: File) => {
    if (!f) return
    setBusy(true); setErr('')
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' })
      const r = countPileImage(bmp)
      setImg(bmp); setRes(r); setDots(r.dots)
      if (!r.dots.length) setErr('Nothing stood out from the background. Spread the parts on a plain surface that contrasts with them and try again.')
    } catch { setErr("Couldn't open that photo.") }
    setBusy(false)
  }

  // Draw the photo with a dot on each part.
  useEffect(() => {
    const c = canvas.current
    if (!c || !img || !res) return
    c.width = res.w; c.height = res.h
    const g = c.getContext('2d')!
    g.drawImage(img, 0, 0, res.w, res.h)
    const r = Math.max(5, Math.min(14, res.size * 0.22))
    for (const d of dots) {
      g.beginPath(); g.arc(d.x, d.y, r, 0, Math.PI * 2)
      g.fillStyle = '#22c55e'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke()
    }
  }, [img, res, dots])

  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!res) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * res.w, y = ((e.clientY - box.top) / box.height) * res.h
    const reach = Math.max(12, res.size * 0.5)
    let near = -1, best = Infinity
    dots.forEach((d, i) => { const dd = Math.hypot(d.x - x, d.y - y); if (dd < best) { best = dd; near = i } })
    setDots(best <= reach ? dots.filter((_, i) => i !== near) : [...dots, { x, y }])
  }

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Count from a photo" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card pile-sheet scroll">
        <h2>Count from a photo</h2>
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} aria-label="Photo of the parts" />
        {!img && !busy && <p className="muted small">Spread the parts on a plain surface (a sheet of paper, the bench) so they don’t overlap, then take the photo from straight above.</p>}
        {busy && <div className="fill-busy"><div className="spinner" /><span>Counting…</span></div>}
        {img && res && (
          <>
            <canvas ref={canvas} className="pile-canvas" onPointerUp={tap} aria-label={`Photo with ${dots.length} parts marked. Tap to add a missed part, tap a dot to remove it.`} />
            <p className="pile-count" aria-live="polite"><strong>{dots.length}</strong> found</p>
            <p className="muted small">Check the dots: tap a part with no dot to add it, tap a wrong dot to remove it.</p>
          </>
        )}
        {err && <p className="off-text small">{err}</p>}
        <div className="row-btns">
          <button className="btn" onClick={() => input.current?.click()}><Icon name="camera" size={18} /> {img ? 'Retake' : 'Take photo'}</button>
          <button className="btn primary" disabled={!img} onClick={() => onCount(dots.length)}>Use {dots.length}</button>
        </div>
      </div>
    </div>
  )
}
