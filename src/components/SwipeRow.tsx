import { useEffect, useRef, useState, type ReactNode } from 'react'

/** One list row that slides left to show a few action buttons behind it. Only one row is open at a time. */
const WIDTH = 72
let closeOpen: (() => void) | undefined

export function SwipeRow({ actions, disabled, onOpen, children }: { actions: { label: string; icon: ReactNode; run: () => void }[]; disabled?: boolean; onOpen?: () => void; children: ReactNode }) {
  const full = actions.length * WIDTH
  const [x, setXState] = useState(0)
  // The latest offset, for pointerup (state can lag a fast swipe by a render).
  const xRef = useRef(0)
  const setX = (v: number) => { xRef.current = v; setXState(v) }
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; y: number; base: number; swiping?: boolean } | undefined>(undefined)
  const swiped = useRef(false)
  // Stable across renders, so the one-open-row check can compare it.
  const close = useRef(() => { xRef.current = 0; setXState(0) }).current

  useEffect(() => () => { if (closeOpen === close) closeOpen = undefined })
  useEffect(() => { if (disabled) setX(0) }, [disabled])

  const open = x !== 0
  const settle = (to: number) => {
    setX(to)
    if (to) { if (closeOpen !== close) closeOpen?.(); closeOpen = close; onOpen?.() } else if (closeOpen === close) closeOpen = undefined
  }

  return (
    <li className={`swipe ${open ? 'open' : ''}`}>
      <div className="swipe-actions" aria-hidden={!open} style={{ width: full }}>
        {actions.map((a) => (
          <button key={a.label} tabIndex={open ? 0 : -1} onClick={() => { settle(0); a.run() }}>
            {a.icon}<span>{a.label}</span>
          </button>
        ))}
      </div>
      <div
        className="swipe-body"
        style={{ transform: x ? `translateX(${x}px)` : undefined, transition: dragging ? 'none' : undefined }}
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return
          start.current = { x: e.clientX, y: e.clientY, base: x }
          swiped.current = false
        }}
        onPointerMove={(e) => {
          const s = start.current
          if (!s) return
          const dx = e.clientX - s.x, dy = e.clientY - s.y
          if (s.swiping === undefined) {
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
            s.swiping = Math.abs(dx) > Math.abs(dy) * 1.3
            if (!s.swiping) { start.current = undefined; return }
            setDragging(true)
            e.currentTarget.setPointerCapture?.(e.pointerId)
          }
          swiped.current = true
          setX(Math.max(-full - 24, Math.min(0, s.base + dx)))
        }}
        onPointerUp={() => {
          const s = start.current
          start.current = undefined
          setDragging(false)
          if (s?.swiping) settle(xRef.current < -full / 3 ? -full : 0)
        }}
        onPointerCancel={() => { start.current = undefined; setDragging(false); settle(0) }}
        // A swipe, or a tap while the row is open, doesn't open the part.
        onClickCapture={(e) => {
          if (swiped.current) { e.stopPropagation(); e.preventDefault(); swiped.current = false; return }
          if (open) { e.stopPropagation(); e.preventDefault(); settle(0) }
        }}
      >
        {children}
      </div>
    </li>
  )
}
