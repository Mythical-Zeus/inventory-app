/** Does a shelf look the same as in its last photo? A rough check (light, angle and distance vary), only a hint. */

export const GRID_W = 48, GRID_H = 36

/** Similarity of two small gray pictures (-1…1): the best normalized correlation over small shifts (a photo
 *  is never taken from exactly the same spot). */
export function alike(a: Float32Array, b: Float32Array, w = GRID_W, h = GRID_H, shift = 3): number {
  let best = -1
  for (let dy = -shift; dy <= shift; dy++)
    for (let dx = -shift; dx <= shift; dx++) {
      let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0
      for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y++)
        for (let x = Math.max(0, -dx); x < Math.min(w, w - dx); x++) {
          const va = a[y * w + x], vb = b[(y + dy) * w + x + dx]
          n++; sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb
        }
      if (n < (w * h) / 2) continue
      const cov = sab - (sa * sb) / n, va = saa - (sa * sa) / n, vb = sbb - (sb * sb) / n
      if (va <= 1e-6 || vb <= 1e-6) continue
      best = Math.max(best, cov / Math.sqrt(va * vb))
    }
  return best
}

export type Verdict = 'same' | 'some' | 'changed'
export const verdict = (score: number): Verdict => (score >= 0.88 ? 'same' : score >= 0.7 ? 'some' : 'changed')

/** A photo shrunk to the small gray grid (slightly blurred by the shrinking itself). */
export async function grid(photo: Blob): Promise<Float32Array> {
  const bmp = await createImageBitmap(photo)
  try {
    const c = document.createElement('canvas'); c.width = GRID_W; c.height = GRID_H
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.imageSmoothingQuality = 'high'
    g.drawImage(bmp, 0, 0, GRID_W, GRID_H)
    const d = g.getImageData(0, 0, GRID_W, GRID_H).data
    const out = new Float32Array(GRID_W * GRID_H)
    for (let i = 0; i < out.length; i++) out[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]
    return out
  } finally { bmp.close() }
}

export async function comparePhotos(before: Blob, after: Blob): Promise<{ score: number; verdict: Verdict }> {
  const score = alike(await grid(before), await grid(after))
  return { score, verdict: verdict(score) }
}
