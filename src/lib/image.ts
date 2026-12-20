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
  return encode(canvas, quality)
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((res) => c.toBlob(res, type, q))

/** WebP (about a third smaller than JPEG at the same look); JPEG where the browser can't write WebP. */
export async function encode(c: HTMLCanvasElement, quality: number): Promise<Blob> {
  const webp = await toBlob(c, 'image/webp', quality)
  if (webp && webp.type === 'image/webp') return webp
  const jpg = await toBlob(c, 'image/jpeg', quality)
  if (!jpg) throw new Error('Image encode failed')
  return jpg
}

/** The image type from a file's first bytes (photos in backups keep a .jpg name whatever they are). */
export function sniffType(h: Uint8Array): string {
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return 'image/jpeg'
  if (h[0] === 0x52 && h[1] === 0x49 && h[2] === 0x46 && h[3] === 0x46 && h[8] === 0x57 && h[9] === 0x45 && h[10] === 0x42 && h[11] === 0x50) return 'image/webp'
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return 'image/png'
  return ''
}

/** A stored blob back as an image with the right type. */
export async function asImage(b: Blob): Promise<Blob> {
  const buf = await b.arrayBuffer()
  return new Blob([buf], { type: sniffType(new Uint8Array(buf, 0, Math.min(12, buf.byteLength))) || 'image/jpeg' })
}

/** JPEG copy for places that need JPEG (Maintenance Connection, sharing to other apps). JPEGs pass straight through. */
export async function toJpeg(b: Blob): Promise<Blob> {
  const h = new Uint8Array(await b.slice(0, 12).arrayBuffer())
  if (sniffType(h) === 'image/jpeg') return b
  const bmp = await createImageBitmap(b)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(bmp, 0, 0)
  bmp.close()
  const jpg = await toBlob(c, 'image/jpeg', 0.85)
  if (!jpg) throw new Error('Image encode failed')
  return jpg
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
