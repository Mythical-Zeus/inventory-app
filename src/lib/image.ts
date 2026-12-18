async function resize(file: Blob, maxSide: number, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encode failed'))), 'image/jpeg', quality),
  )
}

/** Shrinks a camera photo (often 4–10 MB on an S24) to ~150 KB plus a tiny list thumbnail. */
export async function processPhoto(file: Blob): Promise<{ full: Blob; thumb: Blob }> {
  const [full, thumb] = await Promise.all([resize(file, 1280, 0.75), resize(file, 200, 0.7)])
  return { full, thumb }
}

/** Grayscale + contrast stretch: helps Tesseract on shiny or low-contrast nameplates. */
export function prep(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  const g = c.getContext('2d', { willReadFrequently: true })!
  draw(g)
  const img = g.getImageData(0, 0, c.width, c.height)
  const d = img.data
  let min = 255, max = 0
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    d[i] = y
    if (y < min) min = y
    if (y > max) max = y
  }
  const range = Math.max(1, max - min)
  for (let i = 0; i < d.length; i += 4) {
    const y = ((d[i] - min) * 255) / range
    d[i] = d[i + 1] = d[i + 2] = y
  }
  g.putImageData(img, 0, 0)
  return c
}
