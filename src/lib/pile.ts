/**
 * Counts loose parts spread on a plain surface (O-rings, bolts, fittings) from one photo, on the phone.
 * No model: evens out the lighting, splits part from background, finds the blobs, and takes the typical
 * blob as one part so two that touch count as two. Works for parts that are spread out and not stacked;
 * the user checks the dots and fixes any miss before using the number.
 */
export interface PileResult { w: number; h: number; dots: { x: number; y: number }[]; /** Typical size of one part, in pixels across. */ size: number }

const MAX_SIDE = 640

export function countPileImage(img: CanvasImageSource & { width: number; height: number }): PileResult {
  const sc = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * sc)), h = Math.max(1, Math.round(img.height * sc))
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  const cx = cv.getContext('2d', { willReadFrequently: true })!
  cx.drawImage(img, 0, 0, w, h)
  const px = cx.getImageData(0, 0, w, h).data
  return countPile(px, w, h)
}

/** The counting itself, on RGBA pixels (kept apart from the canvas so it can be tested). */
export function countPile(px: Uint8ClampedArray, w: number, h: number): PileResult {
  const n = w * h
  const g = new Float32Array(n)
  for (let i = 0; i < n; i++) g[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]

  // Even out the lighting: divide by a wide local average (shadows, a lamp on one side).
  const r = Math.max(8, Math.round(Math.max(w, h) / 6))
  const ii = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row } }
  const flat = new Uint8Array(n)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1)
      const sum = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0]
      const mean = sum / ((y1 - y0) * (x1 - x0))
      flat[y * w + x] = Math.max(0, Math.min(255, Math.round((g[y * w + x] / Math.max(1, mean)) * 128)))
    }
  }

  // Otsu: the split between part and background that best separates the two.
  const hist = new Array(256).fill(0)
  for (let i = 0; i < n; i++) hist[flat[i]]++
  let sumAll = 0
  for (let t = 0; t < 256; t++) sumAll += t * hist[t]
  let wB = 0, sumB = 0, best = 0, thr = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue
    const wF = n - wB; if (!wF) break
    sumB += t * hist[t]
    const between = wB * wF * (sumB / wB - (sumAll - sumB) / wF) ** 2
    if (between > best) { best = between; thr = t }
  }
  // A plain, evenly lit surface has no real split: nothing to count.
  if (best / n / n < 4) return { w, h, dots: [], size: 0 }

  // The background is whatever most of the photo's edge is.
  let edgeHi = 0, edgeN = 0
  for (let x = 0; x < w; x++) { edgeHi += +(flat[x] > thr) + +(flat[(h - 1) * w + x] > thr); edgeN += 2 }
  for (let y = 0; y < h; y++) { edgeHi += +(flat[y * w] > thr) + +(flat[y * w + w - 1] > thr); edgeN += 2 }
  const bgHi = edgeHi > edgeN / 2
  let fg = new Uint8Array(n)
  for (let i = 0; i < n; i++) fg[i] = +((flat[i] > thr) !== bgHi)

  // Open (shrink then grow by a pixel): breaks thin bridges between parts that only just touch, drops specks.
  const morph = (src: Uint8Array, grow: boolean) => {
    const out = new Uint8Array(n)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1
      for (let dy = -1; dy <= 1 && v === (grow ? 0 : 1); dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy, xx = x + dx
        const s = yy < 0 || yy >= h || xx < 0 || xx >= w ? 0 : src[yy * w + xx]
        if (grow ? s : !s) { v = grow ? 1 : 0; break }
      }
      out[y * w + x] = v
    }
    return out
  }
  fg = morph(morph(fg, false), true)

  // Blobs (connected areas).
  const lab = new Int32Array(n)
  const blobs: { a: number; sx: number; sy: number; x0: number; y0: number; x1: number; y1: number }[] = []
  const stack: number[] = []
  for (let i = 0; i < n; i++) {
    if (!fg[i] || lab[i]) continue
    const b = { a: 0, sx: 0, sy: 0, x0: w, y0: h, x1: 0, y1: 0 }
    blobs.push(b)
    lab[i] = blobs.length
    stack.push(i)
    while (stack.length) {
      const j = stack.pop()!
      const x = j % w, y = (j - x) / w
      b.a++; b.sx += x; b.sy += y
      if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y
      if (x > 0 && fg[j - 1] && !lab[j - 1]) { lab[j - 1] = lab[i]; stack.push(j - 1) }
      if (x < w - 1 && fg[j + 1] && !lab[j + 1]) { lab[j + 1] = lab[i]; stack.push(j + 1) }
      if (y > 0 && fg[j - w] && !lab[j - w]) { lab[j - w] = lab[i]; stack.push(j - w) }
      if (y < h - 1 && fg[j + w] && !lab[j + w]) { lab[j + w] = lab[i]; stack.push(j + w) }
    }
  }
  // Drop specks and anything huge (a shadow, the edge of a tray).
  const minA = Math.max(10, n * 0.00004)
  const kept = blobs.filter((b) => b.a >= minA && b.a < n * 0.25)
  if (!kept.length) return { w, h, dots: [], size: 0 }
  // One part = the typical blob. Specks that survived are far smaller than it: drop those too.
  const areas = kept.map((b) => b.a).sort((a, b) => a - b)
  const typical = areas[Math.floor(areas.length / 2)]
  const real = kept.filter((b) => b.a >= typical * 0.3)
  const size = Math.sqrt(typical) * 1.13
  const dots: PileResult['dots'] = []
  for (const b of real) {
    const k = Math.max(1, Math.round(b.a / typical))
    const cx = b.sx / b.a, cy = b.sy / b.a
    if (k === 1) { dots.push({ x: cx, y: cy }); continue }
    // Touching parts: spread k dots across the blob's long side.
    const horiz = b.x1 - b.x0 >= b.y1 - b.y0
    for (let i = 0; i < k; i++) {
      const f = (i + 0.5) / k
      dots.push(horiz ? { x: b.x0 + f * (b.x1 - b.x0), y: cy } : { x: cx, y: b.y0 + f * (b.y1 - b.y0) })
    }
  }
  return { w, h, dots, size }
}
