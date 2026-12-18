import { db } from './db'
import { prep } from './image'
import { fillFromText, type Barcode, type FillResult } from './labelFill'
import { readLines } from './ocr'

declare class BarcodeDetector {
  constructor(o?: { formats: string[] })
  static getSupportedFormats(): Promise<string[]>
  detect(src: ImageBitmapSource): Promise<{ format: string; rawValue: string }[]>
}

const WANT = ['code_128', 'code_39', 'code_93', 'data_matrix', 'qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'pdf417', 'codabar']

async function readBarcodes(bmp: ImageBitmap): Promise<Barcode[]> {
  if (typeof BarcodeDetector === 'undefined') return []
  try {
    const supported = await BarcodeDetector.getSupportedFormats()
    const formats = WANT.filter((f) => supported.includes(f))
    if (!formats.length) return []
    const found = await new BarcodeDetector({ formats }).detect(bmp)
    // Our own QR labels point back into the app: not useful for filling in a part.
    return found.map((b) => ({ format: b.format, value: b.rawValue })).filter((b) => !/#\/(part|shelf)\//.test(b.value))
  } catch {
    return []
  }
}

/** Reads a label photo: barcodes first (exact), then text. Tries sideways too if the text reads poorly. */
export async function fillFromPhoto(file: Blob): Promise<FillResult> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const barcodes = await readBarcodes(bmp)
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
    const w = bmp.width * scale, h = bmp.height * scale
    const draw = (deg: number) =>
      prep(deg % 180 ? h : w, deg % 180 ? w : h, (g) => {
        g.translate((deg % 180 ? h : w) / 2, (deg % 180 ? w : h) / 2)
        g.rotate((deg * Math.PI) / 180)
        g.drawImage(bmp, -w / 2, -h / 2, w, h)
      })
    let best = await readLines(draw(0))
    if (best.score < 25) {
      for (const deg of [90, 270]) {
        const r = await readLines(draw(deg))
        if (r.score > best.score * 1.5) best = r
      }
    }
    const known = [...new Set((await db.parts.toArray()).map((p) => p.manufacturer.trim()).filter(Boolean))]
    return fillFromText(best.lines, barcodes, known)
  } finally {
    bmp.close()
  }
}

/** A photo handed from the Scan screen to "Add part" (kept in memory only). */
let pending: Blob | undefined
export const handOff = (b: Blob) => { pending = b }
export const takeHandOff = () => { const b = pending; pending = undefined; return b }
