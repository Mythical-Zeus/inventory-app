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
