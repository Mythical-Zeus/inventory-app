import { db, type PartDoc } from './db'
import { wordsOf } from './docWords'

export const MAX_DOC = 50 * 1024 * 1024
const MAX_WORDS = 12000 // characters of words kept per part for search

/** A part's search words, rebuilt from the text of its PDFs. */
async function refreshWords(partId: string): Promise<void> {
  const docs = await db.partDocs.where('partId').equals(partId).toArray()
  const all = new Set<string>()
  for (const d of docs) for (const w of d.words?.split(' ') ?? []) if (w) all.add(w)
  let words = [...all].join(' ')
  if (words.length > MAX_WORDS) words = words.slice(0, words.lastIndexOf(' ', MAX_WORDS))
  await db.parts.update(partId, { docWords: words || undefined })
}

const SCAN_PAGES = 8

/** Text of scanned pages or a photo of a datasheet, by OCR (the first few pages: enough for a datasheet). */
async function ocrWords(file: File, pdf: boolean, onPage?: (n: number, of: number, scan?: boolean) => void): Promise<string[]> {
  const { readLines } = await import('./ocr')
  const text: string[] = []
  if (pdf) {
    const { eachPdfPage } = await import('./pdfText')
    await eachPdfPage(file, SCAN_PAGES, 2000, async (c, n, of) => { onPage?.(n, of, true); text.push(...(await readLines(c)).lines) })
  } else {
    const { prep } = await import('./image')
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    let c: HTMLCanvasElement
    try {
      const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
      c = prep(bmp.width * k, bmp.height * k, (g) => g.drawImage(bmp, 0, 0, bmp.width * k, bmp.height * k))
    } finally { bmp.close() }
    onPage?.(1, 1, true)
    text.push(...(await readLines(c)).lines)
  }
  return wordsOf(text.join(' '))
}

/** Adds a file to a part. A PDF's text is read so searching finds words inside it; a scanned PDF or a photo is read
 *  by OCR instead (slower, and less exact). Returns how many words were found. */
export async function addPartDoc(partId: string, file: File, onPage?: (n: number, of: number, scan?: boolean) => void): Promise<{ words: number; scanned: boolean }> {
  if (file.size > MAX_DOC) throw new Error(`${file.name} is over 50 MB`)
  let words: string[] = []
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  const image = !pdf && (file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name))
  let scanned = false
  if (pdf) {
    try {
      const { pdfLines } = await import('./pdfText')
      words = wordsOf((await pdfLines(file, onPage, 60)).map((p) => p.join(' ')).join(' '))
    } catch { /* unreadable PDF: kept, just not searchable */ }
  }
  if ((pdf && !words.length) || image) {
    scanned = true
    try { words = await ocrWords(file, pdf, onPage) } catch { /* OCR not available (first use with no signal): kept, not searchable */ }
  }
  await db.partDocs.add({ partId, name: file.name, blob: file, type: file.type || (pdf ? 'application/pdf' : 'application/octet-stream'), size: file.size, createdAt: Date.now(), ...(words.length ? { words: words.join(' ') } : {}), ...(scanned && words.length ? { ocr: true } : {}) })
  await refreshWords(partId)
  return { words: words.length, scanned }
}

export async function removePartDoc(id: number): Promise<PartDoc | undefined> {
  const d = await db.partDocs.get(id)
  if (!d) return undefined
  await db.partDocs.delete(id)
  await refreshWords(d.partId)
  return d
}

export async function putBackPartDoc(d: PartDoc): Promise<void> {
  await db.partDocs.put(d)
  await refreshWords(d.partId)
}
