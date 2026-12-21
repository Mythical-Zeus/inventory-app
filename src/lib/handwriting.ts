import { db } from './db'

/**
 * Learning the user's own handwriting from their corrections on "Read a filled sheet". Each box they confirm or fix
 * keeps a tiny picture of the digit (a 10 x 14 grid of how much ink is in each square) and the right digit. A box
 * OCR couldn't read is then compared with those: when its nearest samples all agree, that digit is offered as a
 * suggestion, never ticked, never saved without the user. Stays on the phone (db.kv), not in backups.
 */

export const GW = 10, GH = 14
const KEY = 'digitSamples'
const PER_DIGIT = 30
export interface DigitSample { d: string; f: number[]; at: number }

/** A digit's picture from grey pixels (0 black .. 255 white): the ink's own bounding box, scaled to GW x GH. */
export function digitFeature(gray: ArrayLike<number>, w: number, h: number): number[] | undefined {
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (gray[y * w + x] < 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  if (x1 < 0) return undefined
  // Keep the shape's proportions: a 1 is thin, it shouldn't be stretched into a block. Centre it in a box as tall as wide x 1.4.
  let bw = x1 - x0 + 1, bh = y1 - y0 + 1
  const want = GH / GW
  if (bh / bw > want) { const nw = bh / want; x0 -= (nw - bw) / 2; bw = nw } else { const nh = bw * want; y0 -= (nh - bh) / 2; bh = nh }
  const f = new Array<number>(GW * GH).fill(0)
  const n = new Array<number>(GW * GH).fill(0)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gx = Math.floor(((x - x0) / bw) * GW), gy = Math.floor(((y - y0) / bh) * GH)
    if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue
    const i = gy * GW + gx
    n[i]++
    if (gray[y * w + x] < 128) f[i]++
  }
  const raw = f.map((v, i) => (n[i] ? v / n[i] : 0))
  // Blurred a little, so a stroke one square over still overlaps: handwriting never lands in the same place twice.
  const out = new Array<number>(GW * GH).fill(0)
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    let s = 0, w = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy
      if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue
      const k = dx || dy ? 1 : 2
      s += raw[yy * GW + xx] * k; w += k
    }
    out[y * GW + x] = Math.round((s / w) * 100) / 100
  }
  return out
}

const dist = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - (b[i] ?? 0); s += d * d } return s }

/**
 * The digit of the closest sample, but only when it is clearly closer than any sample of another digit (1.5 times)
 * and close enough to look like a digit at all. Nothing with fewer than 20 samples. Tuned to stay quiet when unsure.
 */
export function suggestDigit(f: number[], samples: DigitSample[]): string | undefined {
  if (samples.length < 20) return undefined
  let best: DigitSample | undefined, bx = Infinity
  for (const s of samples) { const x = dist(f, s.f); if (x < bx) { bx = x; best = s } }
  if (!best || bx > 10) return undefined
  let other = Infinity
  for (const s of samples) if (s.d !== best.d) other = Math.min(other, dist(f, s.f))
  return other >= bx * 1.5 ? best.d : undefined
}

/** Adds samples, keeping the newest PER_DIGIT of each digit (so every digit stays represented). */
export function keepSamples(old: DigitSample[], add: DigitSample[]): DigitSample[] {
  const all = [...add, ...old].sort((a, b) => b.at - a.at)
  const per = new Map<string, number>()
  return all.filter((s) => { const n = per.get(s.d) ?? 0; per.set(s.d, n + 1); return n < PER_DIGIT })
}

export async function loadSamples(): Promise<DigitSample[]> {
  return ((await db.kv.get(KEY))?.value as DigitSample[] | undefined) ?? []
}

export async function learnSamples(add: DigitSample[]): Promise<void> {
  if (!add.length) return
  await db.kv.put({ key: KEY, value: keepSamples(await loadSamples(), add) })
}

export async function forgetSamples(): Promise<void> {
  await db.kv.delete(KEY)
}
