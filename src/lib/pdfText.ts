import { itemsToLines } from './manual'

/** Reads the text out of a PDF, page by page (lines per page). pdf.js (~1.8 MB) is only fetched the first time.
 * Empty pages mean a scan (pictures of pages). */
export async function pdfLines(file: Blob, onPage?: (n: number, of: number) => void, maxPages = 400): Promise<string[][]> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 })
  const doc = await task.promise
  const pages: string[][] = []
  try {
    for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
      onPage?.(i, doc.numPages)
      const page = await doc.getPage(i)
      const tc = await page.getTextContent()
      pages.push(itemsToLines(tc.items as { str: string; hasEOL?: boolean; transform?: number[] }[]))
      page.cleanup()
    }
  } finally { await task.destroy() }
  return pages
}

/** Draws PDF pages as pictures one at a time (for reading scanned pages with OCR); each is handed to `onPage` and then
 *  let go, so a long scan never holds every page in memory. The long side is about `px` pixels. */
export async function eachPdfPage(file: Blob, maxPages: number, px: number, onPage: (page: HTMLCanvasElement, n: number, of: number) => Promise<void>): Promise<void> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 })
  const doc = await task.promise
  try {
    const n = Math.min(doc.numPages, maxPages)
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i)
      const base = page.getViewport({ scale: 1 })
      const vp = page.getViewport({ scale: px / Math.max(base.width, base.height) })
      const c = document.createElement('canvas')
      c.width = Math.round(vp.width); c.height = Math.round(vp.height)
      const g = c.getContext('2d')!
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
      await page.render({ canvasContext: g, viewport: vp, canvas: c } as Parameters<typeof page.render>[0]).promise
      page.cleanup()
      await onPage(c, i, n)
      c.width = c.height = 0
    }
  } finally { await task.destroy() }
}
