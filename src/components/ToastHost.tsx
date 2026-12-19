import { useLayoutEffect, useRef } from 'react'
import { dismissToast, useToast } from '../lib/toast'

/** The fixed or sticky element (tab bar, bottom search, label dock, sticky button…) under this point, if any. */
function dockedAt(x: number, y: number, self: HTMLElement): HTMLElement | undefined {
  for (const hit of document.elementsFromPoint(x, y)) {
    for (let e: Element | null = hit; e && e !== document.body; e = e.parentElement) {
      if (e === self) break
      const pos = getComputedStyle(e).position
      // A sheet's full-screen backdrop is fixed too, but it is not a strip to sit above.
      if ((pos === 'fixed' || pos === 'sticky') && e.getBoundingClientRect().height < innerHeight * 0.4) return e as HTMLElement
    }
  }
  return undefined
}

/** Space to leave under the toast so it sits just above everything docked at the bottom of the screen. */
function clearance(self: HTMLElement): number {
  const H = innerHeight, W = innerWidth
  let y = H - 2
  // Climb past each docked strip (a bottom search box sits on top of the tab bar, and so on).
  for (let guard = 0; guard < 6 && y > H * 0.55; guard++) {
    let top = y
    for (const x of [W * 0.2, W * 0.5, W * 0.8, W - 40]) {
      const d = dockedAt(x, y, self)
      if (d) top = Math.min(top, d.getBoundingClientRect().top)
    }
    if (top >= y) break
    y = top - 2
  }
  return Math.max(16, H - y + 8)
}

export function ToastHost() {
  const t = useToast()
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!t) return
    const place = () => {
      // The body is zoomed in glove / big-text mode: convert screen pixels to the toast's own pixels.
      const zoom = parseFloat(getComputedStyle(document.body).zoom) || 1
      if (ref.current) ref.current.style.bottom = `${clearance(ref.current) / zoom}px`
    }
    place()
    // A toast can outlive its screen (Undo after leaving a part): place it again on the next one.
    const later = () => requestAnimationFrame(() => requestAnimationFrame(place))
    addEventListener('hashchange', later)
    addEventListener('resize', later)
    return () => { removeEventListener('hashchange', later); removeEventListener('resize', later) }
  }, [t?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return null
  return (
    <div className="toast" role="status" key={t.id} ref={ref}>
      <span>{t.text}</span>
      {t.action && (
        <button onClick={() => { t.action!.run(); dismissToast() }}>{t.action.label}</button>
      )}
    </div>
  )
}
