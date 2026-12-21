/** Does a shelf look the same as in its last photo? A rough check (light, angle and distance vary), only a hint. */

export const GRID_W = 48, GRID_H = 36

/** Similarity of two small gray pictures (-1…1): the best normalized correlation over small shifts (a photo
 *  is never taken from exactly the same spot). */
export function alike(a: Float32Array, b: Float32Array, w = GRID_W, h = GRID_H, shift = 3): number {
  return align(a, b, w, h, shift).score
}

/** The shift that lines the second picture up with the first best, and how alike they are there. */
export function align(a: Float32Array, b: Float32Array, w = GRID_W, h = GRID_H, shift = 3): { score: number; dx: number; dy: number } {
  let best = -1, bx = 0, by = 0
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
      const r = cov / Math.sqrt(va * vb)
      if (r > best) { best = r; bx = dx; by = dy }
    }
  return { score: best, dx: bx, dy: by }
}

/** Blocks of the shelf (BLOCKS_W × BLOCKS_H) that look different once the photos are lined up: where to look.
 *  Each picture is turned into brightness ranks (0…1) first, so a brighter or dimmer day changes nothing, and
 *  a shelf half emptied doesn't make the untouched half look different. */
export const BLOCKS_W = 8, BLOCKS_H = 6
export function ranks(v: Float32Array): Float32Array {
  const idx = Array.from(v.keys()).sort((i, j) => v[i] - v[j])
  const out = new Float32Array(v.length)
  for (let k = 0; k < idx.length;) {
    let e = k
    while (e + 1 < idx.length && v[idx[e + 1]] === v[idx[k]]) e++
    const r = (k + e) / 2 / Math.max(1, v.length - 1)
    for (let t = k; t <= e; t++) out[idx[t]] = r
    k = e + 1
  }
  return out
}
export function changedBlocks(a: Float32Array, b: Float32Array, dx: number, dy: number, w = GRID_W, h = GRID_H): boolean[] {
  const na = ranks(a), nb = ranks(b)
  const bw = w / BLOCKS_W, bh = h / BLOCKS_H
  const out: boolean[] = []
  for (let j = 0; j < BLOCKS_H; j++)
    for (let i = 0; i < BLOCKS_W; i++) {
      let n = 0, diff = 0
      for (let y = Math.floor(j * bh); y < Math.floor((j + 1) * bh); y++)
        for (let x = Math.floor(i * bw); x < Math.floor((i + 1) * bw); x++) {
          const xb = x + dx, yb = y + dy
          if (xb < 0 || yb < 0 || xb >= w || yb >= h) continue
          n++; diff += Math.abs(na[y * w + x] - nb[yb * w + xb])
        }
      out.push(n > 0 && diff / n > 0.2)
    }
  return out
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

export async function comparePhotos(before: Blob, after: Blob): Promise<{ score: number; verdict: Verdict; blocks: boolean[]; dx: number; dy: number }> {
  const a = await grid(before), b = await grid(after)
  const { score, dx, dy } = align(a, b)
  // How far the new photo is shifted from the old one, as a share of its size. Not trusted when little matches.
  const sure = verdict(score) !== 'changed'
  return { score, verdict: verdict(score), blocks: changedBlocks(a, b, dx, dy), dx: sure ? dx / GRID_W : 0, dy: sure ? dy / GRID_H : 0 }
}

/** Tagged parts that sit in a changed area of the photo, in tag order, each once. */
export function checkThese(tags: { partId: string; x: number; y: number }[] | undefined, blocks: boolean[]): string[] {
  const out: string[] = []
  for (const t of tags ?? []) {
    const bx = Math.min(BLOCKS_W - 1, Math.max(0, Math.floor(t.x * BLOCKS_W)))
    const by = Math.min(BLOCKS_H - 1, Math.max(0, Math.floor(t.y * BLOCKS_H)))
    if (blocks[by * BLOCKS_W + bx] && !out.includes(t.partId)) out.push(t.partId)
  }
  return out
}
