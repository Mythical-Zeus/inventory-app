import { db, type PartDoc } from './db'
import { wordsOf } from './docWords'
import { packText } from './askDocs'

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

/** Lines of scanned pages or a photo of a datasheet, page by page, by OCR (the first few pages: enough for a datasheet). */
async function ocrPages(file: Blob, pdf: boolean, onPage?: (n: number, of: number, scan?: boolean) => void): Promise<string[][]> {
  const { readLines } = await import('./ocr')
  const pages: string[][] = []
  if (pdf) {
    const { eachPdfPage } = await import('./pdfText')
    await eachPdfPage(file, SCAN_PAGES, 2000, async (c, n, of) => { onPage?.(n, of, true); pages.push((await readLines(c)).lines) })
  } else {
    const { prep } = await import('./image')
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    let c: HTMLCanvasElement
    try {
      const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
      c = prep(bmp.width * k, bmp.height * k, (g) => g.drawImage(bmp, 0, 0, bmp.width * k, bmp.height * k))
    } finally { bmp.close() }
    onPage?.(1, 1, true)
    pages.push((await readLines(c)).lines)
  }
  return pages
}

const isPdf = (name: string, type: string) => type === 'application/pdf' || /\.pdf$/i.test(name)
const isImage = (name: string, type: string) => !isPdf(name, type) && (type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(name))

/** Broken or locked files that no second try will read, as opposed to a reader that isn't on the phone yet (no signal). */
const unreadable = (e: unknown) => ['InvalidPDFException', 'PasswordException', 'InvalidStateError'].includes((e as Error)?.name)

/** A file's text, page by page: the PDF's own text, else OCR for a scan or a photo. `failed`: not read, worth another try. */
async function readText(file: Blob, name: string, type: string, onPage?: (n: number, of: number, scan?: boolean) => void): Promise<{ pages: string[][]; scanned: boolean; failed?: boolean }> {
  const pdf = isPdf(name, type)
  let pages: string[][] = []
  if (pdf) {
    try {
      const { pdfLines } = await import('./pdfText')
      pages = await pdfLines(file, onPage, 60)
    } catch (e) { return { pages: [], scanned: false, failed: !unreadable(e) } /* kept, just not searchable */ }
  }
  if ((pdf && !pages.some((p) => p.some((l) => l.trim()))) || isImage(name, type)) {
    try { return { pages: await ocrPages(file, pdf, onPage), scanned: true } } catch (e) { return { pages: [], scanned: true, failed: !unreadable(e) } /* OCR not available (first use with no signal) */ }
  }
  return { pages, scanned: false }
}

/** Adds a file to a part. A PDF's text is read so searching finds words inside it; a scanned PDF or a photo is read
 *  by OCR instead (slower, and less exact). Returns how many words were found (`failed`: it couldn't be read just now). */
export async function addPartDoc(partId: string, file: File, onPage?: (n: number, of: number, scan?: boolean) => void): Promise<{ words: number; scanned: boolean; failed?: boolean }> {
  if (file.size > MAX_DOC) throw new Error(`${file.name} is over 50 MB`)
  const audio = file.type.startsWith('audio/')
  const { pages, scanned, failed } = audio ? { pages: [], scanned: false, failed: false } : await readText(file, file.name, file.type, onPage)
  const words = wordsOf(pages.map((p) => p.join(' ')).join(' '))
  const text = packText(pages)
  await db.partDocs.add({ partId, name: file.name, blob: file, type: file.type || (isPdf(file.name, file.type) ? 'application/pdf' : 'application/octet-stream'), size: file.size, createdAt: Date.now(), ...(words.length ? { words: words.join(' ') } : {}), ...(scanned && words.length ? { ocr: true } : {}), ...(audio || failed ? {} : { text }) })
  await refreshWords(partId)
  return { words: words.length, scanned, failed }
}

/** Reads a file whose page text isn't kept yet (added before 0.42, or when the reader wasn't available), so it can be
 *  asked and searched. False: it couldn't be read just now, and stays marked as not read. */
export async function readDocText(id: number): Promise<boolean> {
  const d = await db.partDocs.get(id)
  if (!d || d.text !== undefined || d.type.startsWith('audio/')) return true
  const { pages, scanned, failed } = await readText(d.blob, d.name, d.type)
  if (failed) return false
  const words = d.words ? [] : wordsOf(pages.map((p) => p.join(' ')).join(' '))
  // An empty string marks "read, nothing found" so it isn't read again.
  await db.partDocs.update(id, { text: packText(pages), ...(words.length ? { words: words.join(' '), ...(scanned ? { ocr: true } : {}) } : {}) })
  if (words.length) await refreshWords(d.partId)
  return true
}

/** A new name for a datasheet or voice note; the file type ending stays as it was. */
export async function renamePartDoc(id: number, name: string): Promise<string | undefined> {
  const d = await db.partDocs.get(id)
  const t = name.trim().replace(/[\\/:*?"<>|]/g, '-')
  if (!d || !t) return undefined
  const ext = d.name.match(/\.[A-Za-z0-9]{1,5}$/)?.[0] ?? ''
  const next = ext && !t.toLowerCase().endsWith(ext.toLowerCase()) ? t + ext : t
  await db.partDocs.update(id, { name: next })
  return d.name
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
