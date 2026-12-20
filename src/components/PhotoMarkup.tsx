import { useEffect, useRef, useState } from 'react'
import { Icon } from './Thumb'
import { encode } from '../lib/image'

type Tool = 'arrow' | 'circle' | 'pen'
type Shape = { tool: Tool; color: string; pts: [number, number][] }

const COLORS = [
  { c: '#ff2d2d', name: 'Red' },
  { c: '#ffd60a', name: 'Yellow' },
  { c: '#ffffff', name: 'White' },
]
const TOOLS: { t: Tool; label: string }[] = [{ t: 'arrow', label: 'Arrow' }, { t: 'circle', label: 'Circle' }, { t: 'pen', label: 'Draw' }]

function drawShape(g: CanvasRenderingContext2D, s: Shape, lw: number) {
  const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]]
  g.strokeStyle = s.color
  g.lineWidth = lw
  g.lineCap = 'round'
  g.lineJoin = 'round'
  // A dark edge keeps the mark visible on any background.
  g.shadowColor = 'rgba(0,0,0,0.6)'
  g.shadowBlur = lw
  g.beginPath()
  if (s.tool === 'pen') {
    s.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  } else if (s.tool === 'circle') {
    g.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(2, Math.abs(b[0] - a[0]) / 2), Math.max(2, Math.abs(b[1] - a[1]) / 2), 0, 0, Math.PI * 2)
  } else {
    // Arrow: from where the finger went down to where it lifted, head at the end.
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
    const head = lw * 4.5
    g.moveTo(a[0], a[1])
    g.lineTo(b[0], b[1])
    g.moveTo(b[0] - head * Math.cos(ang - 0.45), b[1] - head * Math.sin(ang - 0.45))
    g.lineTo(b[0], b[1])
    g.lineTo(b[0] - head * Math.cos(ang + 0.45), b[1] - head * Math.sin(ang + 0.45))
  }
  g.stroke()
  g.shadowBlur = 0
}

/** Full-screen editor: arrows, circles and freehand marks on a photo. Saves a new JPEG. */
export function PhotoMarkup({ photo, onSave, onClose }: { photo: Blob; onSave: (marked: Blob) => void | Promise<void>; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imgRef = useRef<ImageBitmap | null>(null)
  const [shapes, setShapes] = useState<Shape[]>([])
  const drawing = useRef<Shape | null>(null)
  const [tool, setTool] = useState<Tool>('arrow')
  const [color, setColor] = useState(COLORS[0].c)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)

  const lw = () => Math.max(4, Math.round((canvasRef.current?.width ?? 1000) / 160))
  const redraw = (list: Shape[]) => {
    const c = canvasRef.current, img = imgRef.current
    if (!c || !img) return
    const g = c.getContext('2d')!
    g.drawImage(img, 0, 0, c.width, c.height)
    for (const s of list) drawShape(g, s, lw())
    if (drawing.current) drawShape(g, drawing.current, lw())
  }

  useEffect(() => {
    let gone = false
    createImageBitmap(photo).then((img) => {
      if (gone) return img.close()
      imgRef.current = img
      const c = canvasRef.current!
      c.width = img.width
      c.height = img.height
      setReady(true)
      redraw([])
    })
    return () => { gone = true; imgRef.current?.close() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo])

  const at = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const c = e.currentTarget, r = c.getBoundingClientRect()
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height]
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = { tool, color, pts: [at(e)] }
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current
    if (!d) return
    const p = at(e)
    if (d.tool === 'pen') d.pts.push(p)
    else d.pts = [d.pts[0], p]
    redraw(shapes)
  }
  const up = () => {
    const d = drawing.current
    drawing.current = null
    if (!d) return
    const [a, b] = [d.pts[0], d.pts[d.pts.length - 1]]
    // A tap with no drag draws nothing.
    if (d.pts.length < 2 || Math.hypot(b[0] - a[0], b[1] - a[1]) < lw() * 2) { redraw(shapes); return }
    const next = [...shapes, d]
    setShapes(next)
    redraw(next)
  }
  const undo = () => { const next = shapes.slice(0, -1); setShapes(next); redraw(next) }
  const save = async () => {
    const c = canvasRef.current
    if (!c || !shapes.length) return onClose()
    setBusy(true)
    const blob = await encode(c, 0.88).catch(() => null)
    if (blob) await onSave(blob)
    setBusy(false)
  }

  return (
    <div className="markup" role="dialog" aria-modal="true" aria-label="Mark up photo">
      <div className="markup-top">
        <button className="btn small ghost on-dark-btn" onClick={onClose}>Cancel</button>
        <button className="icon-btn on-dark" onClick={undo} disabled={!shapes.length} aria-label="Undo mark"><Icon name="undo" /></button>
        <button className="btn small primary" onClick={save} disabled={busy || !ready}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
      <div className="markup-stage">
        <canvas ref={canvasRef} className="markup-canvas" aria-label="Photo to mark" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
      <div className="markup-tools">
        <div className="seg markup-seg">
          {TOOLS.map((t) => <button key={t.t} className={tool === t.t ? 'on' : ''} aria-pressed={tool === t.t} onClick={() => setTool(t.t)}>{t.label}</button>)}
        </div>
        <div className="markup-colors">
          {COLORS.map((c) => <button key={c.c} className={`markup-color ${color === c.c ? 'on' : ''}`} style={{ background: c.c }} aria-label={c.name} aria-pressed={color === c.c} onClick={() => setColor(c.c)} />)}
        </div>
      </div>
    </div>
  )
}
