/** Photo check: flags part photos that are blurry, too dark or washed out (measured on the phone, no upload). */
import { db } from './db'

export interface Quality { bright: number; sharp: number }
export type Problem = 'blurry' | 'dark' | 'bright'

/** Below this, edges are soft (variance of the Laplacian on a 512 px grey copy). */
export const BLURRY = 45
export const DARK = 55
export const BRIGHT = 235

export function problems(q: Quality): Problem[] {
  const out: Problem[] = []
  // A dark photo also measures soft (less contrast); "too dark" says enough.
  if (q.bright < DARK) out.push('dark')
  else if (q.sharp < BLURRY) out.push('blurry')
  if (q.bright > BRIGHT) out.push('bright')
  return out
}

export async function measure(blob: Blob): Promise<Quality> {
  const bmp = await createImageBitmap(blob, { resizeWidth: 512, resizeQuality: 'medium' })
  const w = bmp.width, h = bmp.height
  const c = new OffscreenCanvas(w, h)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const px = ctx.getImageData(0, 0, w, h).data
  const g = new Float32Array(w * h)
  let sum = 0
  for (let i = 0, j = 0; i < px.length; i += 4, j++) { g[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; sum += g[j] }
  // Sharpness: variance of the Laplacian over the middle 80% (edges of the frame are often background).
  const x0 = Math.floor(w * 0.1), x1 = Math.ceil(w * 0.9), y0 = Math.floor(h * 0.1), y1 = Math.ceil(h * 0.9)
  let n = 0, m = 0, m2 = 0
  for (let y = Math.max(1, y0); y < Math.min(h - 1, y1); y++) {
    for (let x = Math.max(1, x0); x < Math.min(w - 1, x1); x++) {
      const k = y * w + x
      const l = g[k - 1] + g[k + 1] + g[k - w] + g[k + w] - 4 * g[k]
      n++; const d = l - m; m += d / n; m2 += d * (l - m)
    }
  }
  return { bright: sum / (w * h), sharp: n > 1 ? m2 / (n - 1) : 0 }
}

const KEY = 'inv.photoQuality'
type Cache = Record<string, [number, number, number]> // partId → [photo size, bright, sharp]
const load = (): Cache => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }

/** Measures every main photo (cached by photo size, so only new or replaced photos are read again). */
export async function checkPhotos(onProgress: (done: number, total: number) => void, stop: () => boolean): Promise<Map<string, Quality>> {
  const cache = load()
  const ids = (await db.photos.toCollection().primaryKeys()) as string[]
  const out = new Map<string, Quality>()
  const live = new Set(ids)
  for (const k of Object.keys(cache)) if (!live.has(k)) delete cache[k]
  let done = 0
  for (const id of ids) {
    if (stop()) break
    const ph = await db.photos.get(id)
    done++
    if (!ph) continue
    const c = cache[id]
    if (c && c[0] === ph.full.size) out.set(id, { bright: c[1], sharp: c[2] })
    else {
      try {
        const q = await measure(ph.full)
        cache[id] = [ph.full.size, Math.round(q.bright * 10) / 10, Math.round(q.sharp * 10) / 10]
        out.set(id, q)
      } catch { /* unreadable: skip */ }
    }
    if (done % 10 === 0) { onProgress(done, ids.length); await new Promise((r) => setTimeout(r, 0)) }
  }
  try { localStorage.setItem(KEY, JSON.stringify(cache)) } catch { /* full: fine, just not cached */ }
  onProgress(ids.length, ids.length)
  return out
}
