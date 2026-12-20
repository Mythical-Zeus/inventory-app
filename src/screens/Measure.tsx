import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/Thumb'
import { dist, heightFactor, LOOKUP_WORD, REFERENCES, showMm, snapToEdge, tapError, toMm, WHAT, type Gray, type Pt, type What } from '../lib/measure'
import { back, go } from '../lib/router'

type Line = { a: Pt; b?: Pt }
type Reading = { what: What; line: Required<Line> }

/** Measure a part from one photo taken from straight above, with a card (or coin, or ruler) lying beside it. */
export function Measure() {
  const input = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const loupe = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<ImageBitmap>()
  const [refKey, setRefKey] = useState('card')
  const [customMm, setCustomMm] = useState('')
  const [ref, setRef] = useState<Line>()
  const [what, setWhat] = useState<What>('OD')
  const [cur, setCur] = useState<Line>()
  const [readings, setReadings] = useState<Reading[]>([])
  const [drag, setDrag] = useState<{ target: 'ref' | 'cur' | number; end: 'a' | 'b'; at: Pt }>()
  const [err, setErr] = useState('')
  const refSnapped = useRef(false)
  const [snap, setSnap] = useState(() => localStorage.getItem('inv.measureSnap') !== '0')
  const [partH, setPartH] = useState('')
  const [camCm, setCamCm] = useState(() => localStorage.getItem('inv.measureCam') ?? '30')
  useEffect(() => { localStorage.setItem('inv.measureSnap', snap ? '1' : '0') }, [snap])
  useEffect(() => { if (Number(camCm) > 0) localStorage.setItem('inv.measureCam', camCm) }, [camCm])
  const factor = heightFactor(Number(partH.replace(',', '.')), Number(camCm.replace(',', '.')) * 10)

  // Gray copy of the photo (at most ~2400 px across) for snapping dots to edges.
  const gray = useMemo<Gray | undefined>(() => {
    if (!img) return undefined
    const k = Math.min(1, 2400 / Math.max(img.width, img.height))
    const w = Math.round(img.width * k), h = Math.round(img.height * k)
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0, w, h)
    const d = g.getImageData(0, 0, w, h).data
    const v = new Uint8Array(w * h)
    for (let i = 0, j = 0; j < v.length; i += 4, j++) v[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8
    return (x, y) => { const xi = Math.round(x * k), yi = Math.round(y * k); return xi < 0 || yi < 0 || xi >= w || yi >= h ? undefined : v[yi * w + xi] }
  }, [img])

  useEffect(() => () => img?.close(), [img])
  const refMm = refKey === 'custom' ? Number(customMm.replace(',', '.')) : REFERENCES.find((r) => r.key === refKey)!.mm
  const refPx = ref?.b ? dist(ref.a, ref.b) : 0
  const step = !img ? 'photo' : !ref?.b ? 'ref' : 'measure'

  const pick = async (f?: File) => {
    if (!f) return
    setErr('')
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' })
      setImg(bmp); setRef(undefined); setCur(undefined); setReadings([])
    } catch { setErr('Couldn’t open that photo.') }
  }
  useEffect(() => { if (!img) input.current?.click() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Image coordinates are the photo's own pixels; the canvas shows it scaled to the screen width.
  const scale = () => { const c = canvas.current; return c && img ? c.getBoundingClientRect().width / img.width : 1 }
  const toImg = (e: React.PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect(), k = scale()
    return { x: Math.max(0, Math.min(img!.width, (e.clientX - r.left) / k)), y: Math.max(0, Math.min(img!.height, (e.clientY - r.top) / k)) }
  }

  useEffect(() => {
    const c = canvas.current
    if (!c || !img) return
    c.width = img.width; c.height = img.height
    const g = c.getContext('2d')!
    g.drawImage(img, 0, 0)
    const lw = Math.max(2, img.width / 300)
    const line = (l: Line | undefined, color: string, label?: string) => {
      if (!l) return
      g.strokeStyle = color; g.fillStyle = color; g.lineWidth = lw
      for (const p of [l.a, l.b]) if (p) { g.beginPath(); g.arc(p.x, p.y, lw * 4, 0, 7); g.stroke(); g.beginPath(); g.arc(p.x, p.y, lw, 0, 7); g.fill() }
      if (l.b) {
        g.beginPath(); g.moveTo(l.a.x, l.a.y); g.lineTo(l.b.x, l.b.y); g.stroke()
        if (label) { g.font = `bold ${lw * 9}px sans-serif`; g.lineWidth = lw * 2; g.strokeStyle = '#000'; const mx = (l.a.x + l.b.x) / 2, my = (l.a.y + l.b.y) / 2 - lw * 6; g.strokeText(label, mx, my); g.fillText(label, mx, my) }
      }
    }
    line(ref, '#ffd60a', 'ref')
    readings.forEach((r) => line(r.line, '#30d158', r.what))
    line(cur, '#64d2ff', what)
  }, [img, ref, cur, readings, what])

  // Magnifier above the finger while placing or dragging a point.
  useEffect(() => {
    const l = loupe.current, c = canvas.current
    if (!l || !c || !drag || !img) return
    const S = 120, Z = 3
    l.width = S; l.height = S
    const g = l.getContext('2d')!
    const k = scale(), src = S / Z / k
    g.clearRect(0, 0, S, S)
    g.drawImage(c, drag.at.x - src / 2, drag.at.y - src / 2, src, src, 0, 0, S, S)
    g.strokeStyle = '#fff'; g.lineWidth = 1
    g.beginPath(); g.moveTo(S / 2, S / 2 - 12); g.lineTo(S / 2, S / 2 + 12); g.moveTo(S / 2 - 12, S / 2); g.lineTo(S / 2 + 12, S / 2); g.stroke()
  }, [drag, img])

  const near = (p: Pt) => {
    const reach = 28 / scale()
    const cands: { target: 'ref' | 'cur' | number; end: 'a' | 'b'; p: Pt }[] = []
    if (ref) { cands.push({ target: 'ref', end: 'a', p: ref.a }); if (ref.b) cands.push({ target: 'ref', end: 'b', p: ref.b }) }
    if (cur) { cands.push({ target: 'cur', end: 'a', p: cur.a }); if (cur.b) cands.push({ target: 'cur', end: 'b', p: cur.b }) }
    readings.forEach((r, i) => { cands.push({ target: i, end: 'a', p: r.line.a }, { target: i, end: 'b', p: r.line.b }) })
    return cands.filter((c) => dist(c.p, p) <= reach).sort((x, y) => dist(x.p, p) - dist(y.p, p))[0]
  }
  const move = (t: 'ref' | 'cur' | number, end: 'a' | 'b', p: Pt) => {
    if (t === 'ref') setRef((l) => l && { ...l, [end]: p })
    else if (t === 'cur') setCur((l) => l && { ...l, [end]: p })
    else setReadings((rs) => rs.map((r, i) => (i === t ? { ...r, line: { ...r.line, [end]: p } } : r)))
  }
  const down = (e: React.PointerEvent) => {
    if (!img) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = toImg(e)
    const hit = near(p)
    if (hit) { setDrag({ target: hit.target, end: hit.end, at: p }); return }
    // A new point: the reference first, then measurements.
    if (step === 'ref') {
      if (!ref || ref.b) { refSnapped.current = false; setRef({ a: p }); setDrag({ target: 'ref', end: 'a', at: p }) } else { setRef({ ...ref, b: p }); setDrag({ target: 'ref', end: 'b', at: p }) }
    } else {
      if (!cur) { setCur({ a: p }); setDrag({ target: 'cur', end: 'a', at: p }) } else if (!cur.b) { setCur({ ...cur, b: p }); setDrag({ target: 'cur', end: 'b', at: p }) }
    }
  }
  const moveEv = (e: React.PointerEvent) => { if (!drag) return; const p = toImg(e); move(drag.target, drag.end, p); setDrag({ ...drag, at: p }) }
  // A dot lands on the nearest edge along its line (within about a fingertip), when snapping is on.
  const snapLine = <L extends Line>(l: L, only?: 'a' | 'b'): L => {
    if (!snap || !gray || !l.b) return l
    const reach = 14 / scale()
    const a = only === 'b' ? l.a : snapToEdge(gray, l.a, l.b, reach)
    const b = only === 'a' ? l.b : snapToEdge(gray, l.b, l.a, reach)
    return { ...l, a, b }
  }
  const up = () => {
    const d = drag
    setDrag(undefined)
    if (!d) return
    // A finished measurement line becomes a reading.
    if (d.target === 'cur' && cur?.b) { setReadings((rs) => [...rs, { what, line: snapLine(cur as Required<Line>) }]); setCur(undefined); return }
    // The reference: both ends the first time it is finished, after that only the end moved.
    if (d.target === 'ref' && ref?.b) { setRef(snapLine(ref, refSnapped.current ? d.end : undefined)); refSnapped.current = true; return }
    if (typeof d.target === 'number') setReadings((rs) => rs.map((r, i) => (i === d.target ? { ...r, line: snapLine(r.line, d.end) } : r)))
  }

  const k = img ? scale() : 1
  return (
    <div className="screen measure">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Measure from a photo</h1>
      </header>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden aria-label="Photo to measure" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
      {step === 'photo' && <div className="card stack">
        <p>Lay the part on a flat surface with a <strong>bank or ID card</strong> (or a quarter, or a ruler) right beside it, at the same height. Take the photo from <strong>straight above</strong>, close enough that both fill the picture.</p>
        <button className="btn primary wide" onClick={() => input.current?.click()}><Icon name="camera" size={20} /> Take photo</button>
      </div>}
      {img && <>
        <div className="chips measure-ref" role="group" aria-label="What is in the photo for scale">
          {REFERENCES.map((r) => <button key={r.key} className={refKey === r.key ? 'chip on' : 'chip'} aria-pressed={refKey === r.key} onClick={() => setRefKey(r.key)}>{r.label}</button>)}
        </div>
        {refKey === 'custom' && <label className="measure-custom">Length of the yellow line, in mm<input className="input" type="number" inputMode="decimal" step="any" value={customMm} onChange={(e) => setCustomMm(e.target.value)} aria-label="Reference length in millimetres" /></label>}
        <p className="hint-bar measure-step" aria-live="polite">{step === 'ref'
          ? <>1. Tap both ends of the <strong>{refKey === 'custom' ? 'known length' : REFERENCES.find((r) => r.key === refKey)!.label.toLowerCase()}</strong>. Drag a dot to fine-tune it.</>
          : <>2. Pick what to measure, then tap both sides of it. Drag any dot to adjust.</>}</p>
        {step === 'measure' && <div className="chips" role="group" aria-label="What to measure">
          {WHAT.map((w) => <button key={w} className={what === w ? 'chip on' : 'chip'} aria-pressed={what === w} onClick={() => setWhat(w)}>{w}</button>)}
        </div>}
        <div className="measure-wrap">
          <canvas ref={canvas} className="measure-canvas" onPointerDown={down} onPointerMove={moveEv} onPointerUp={up} onPointerCancel={up} aria-label="Photo: tap to place measuring points" />
          {drag && <canvas ref={loupe} className="measure-loupe" aria-hidden />}
        </div>
        {readings.length > 0 && <ul className="card measure-list" aria-label="Measurements">
          {readings.map((r, i) => {
            const raw = toMm(dist(r.line.a, r.line.b), refPx, refMm)
            const mm = raw && raw * factor
            const pm = mm && tapError(dist(r.line.a, r.line.b), refPx, 1 / k) * mm
            return (
              <li key={i}>
                <span><strong>{r.what}</strong> {mm ? showMm(mm) : <span className="muted">enter the reference length</span>}{pm ? <span className="muted small"> ±{pm.toFixed(1)} mm</span> : null}</span>
                {mm && <button className="link" onClick={() => go(`/sizes?q=${encodeURIComponent(`${LOOKUP_WORD[r.what]} ${mm.toFixed(1)}`)}`)}>Look up</button>}
                <button className="icon-btn small" onClick={() => setReadings((rs) => rs.filter((_, j) => j !== i))} aria-label={`Remove ${r.what} measurement`}><Icon name="x" size={16} /></button>
              </li>
            )
          })}
        </ul>}
        <div className="chips measure-opts">
          <button className={snap ? 'chip on' : 'chip'} aria-pressed={snap} onClick={() => setSnap(!snap)}>Snap dots to edges</button>
        </div>
        <details className="fold measure-height">
          <summary>Part sticks up above the card?{factor < 1 ? ` · corrected ${((1 - factor) * 100).toFixed(1)}%` : ''}</summary>
          <p className="muted small">A part’s top is nearer the camera than the card, so it looks bigger. Give how high the measured edge is above the card (e.g. a bearing’s width when lying flat) and about how high the phone was.</p>
          <label className="measure-custom">Edge height above the card, mm<input className="input" type="number" inputMode="decimal" step="any" value={partH} onChange={(e) => setPartH(e.target.value)} aria-label="Edge height above the card in millimetres" /></label>
          <label className="measure-custom">Phone height above the card, cm<input className="input" type="number" inputMode="decimal" step="any" value={camCm} onChange={(e) => setCamCm(e.target.value)} aria-label="Phone height above the card in centimetres" /></label>
        </details>
        <p className="muted small pad">Good to about ±0.5 mm on a sharp photo taken from straight above, with the part’s height entered if it stands up off the card. A tilted photo reads larger or smaller.</p>
        <div className="row-btns">
          <button className="btn" onClick={() => { setRef(undefined); setCur(undefined); setReadings([]) }}>Start over</button>
          <button className="btn" onClick={() => input.current?.click()}><Icon name="camera" size={18} /> New photo</button>
        </div>
      </>}
      {err && <p className="off-text small">{err}</p>}
    </div>
  )
}
