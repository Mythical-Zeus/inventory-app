/** Measure from a photo: a thing of known size in the same photo sets the scale. */
export const REFERENCES: { key: string; label: string; mm: number }[] = [
  { key: 'card', label: 'Card, long side', mm: 85.6 },
  { key: 'cardw', label: 'Card, short side', mm: 53.98 },
  { key: 'quarter', label: 'US quarter', mm: 24.26 },
  { key: 'custom', label: 'Ruler / other', mm: 0 },
]
export const WHAT = ['OD', 'Bore', 'Width', 'Length', 'Thread'] as const
export type What = (typeof WHAT)[number]
/** The word Size lookup understands for each kind of measurement. */
export const LOOKUP_WORD: Record<What, string> = { OD: 'od', Bore: 'bore', Width: 'width', Length: 'length', Thread: 'thread' }

export type Pt = { x: number; y: number }
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** Millimetres for a span of `px` pixels, given the reference spans `refPx` pixels and is `refMm` long. */
export function toMm(px: number, refPx: number, refMm: number): number | undefined {
  if (!(px > 0) || !(refPx > 0) || !(refMm > 0)) return undefined
  return (px / refPx) * refMm
}

/** "52.1 mm · 2.051″" with sensible rounding. */
export function showMm(mm: number): string {
  const inch = mm / 25.4
  return `${mm >= 100 ? mm.toFixed(0) : mm.toFixed(1)} mm · ${inch.toFixed(inch >= 10 ? 2 : 3)}″`
}

/** How far off a reading can be from tapping: ±1.5 screen pixels at each of the four taps, as a share. */
export function tapError(px: number, refPx: number, perPx: number): number {
  return (1.5 * perPx) / Math.max(1, px) + (1.5 * perPx) / Math.max(1, refPx)
}

/** A part's top is nearer the camera than the card, so it looks bigger: the share to scale a reading by.
 *  `heightMm` is how far the measured edge sits above the card; `cameraMm` how high the phone was over the card. */
export function heightFactor(heightMm: number, cameraMm: number): number {
  if (!(heightMm > 0) || !(cameraMm > heightMm)) return 1
  return (cameraMm - heightMm) / cameraMm
}

/** Gray level (0–255) at a pixel; outside the picture gives undefined. */
export type Gray = (x: number, y: number) => number | undefined

/**
 * Moves a tapped point onto the nearest strong edge along the measuring line (a finger lands a few pixels off).
 * Looks `reach` pixels each way; keeps the tap when there is no clear edge.
 */
export function snapToEdge(gray: Gray, p: Pt, toward: Pt, reach: number, minStep = 28): Pt {
  const len = dist(p, toward)
  if (len < 1 || reach < 1) return p
  const ux = (toward.x - p.x) / len, uy = (toward.y - p.y) / len
  let best = 0, bestT = 0
  for (let t = -reach; t <= reach; t++) {
    const a = gray(p.x + (t - 1) * ux, p.y + (t - 1) * uy), b = gray(p.x + (t + 1) * ux, p.y + (t + 1) * uy)
    if (a === undefined || b === undefined) continue
    // Prefer edges near the tap: a slightly weaker edge right under the finger beats a strong one far off.
    const step = Math.abs(b - a) * (1 - (0.3 * Math.abs(t)) / reach)
    if (step > best) { best = step; bestT = t }
  }
  return best >= minStep ? { x: p.x + bestT * ux, y: p.y + bestT * uy } : p
}
