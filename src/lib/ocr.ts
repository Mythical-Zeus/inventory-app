import type { Worker } from 'tesseract.js'
import { splitAlts, type Part } from './db'

let workerPromise: Promise<Worker> | undefined

export function getOcrWorker(): Promise<Worker> {
  workerPromise ??= (async () => {
    const { createWorker, PSM } = await import('tesseract.js')
    const BASE = import.meta.env.BASE_URL + 'ocr/'
    const w = await createWorker('eng', 1, {
      workerPath: BASE + 'worker.min.js',
      corePath: BASE,
      langPath: BASE.replace(/\/$/, ''),
      gzip: true,
      // Start the worker from its own file, not a blob copy: only then do its files go
      // through the service worker and stay on the phone for use with no signal.
      workerBlobURL: false,
    })
    await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, preserve_interword_spaces: '1' })
    return w
  })()
  workerPromise.catch(() => (workerPromise = undefined))
  return workerPromise
}

/** Loads the OCR engine in the background once, so the camera works later with no signal. */
export function warmUpOcr(): void {
  // v2: before 0.35.1 the engine's files were never stored offline, so warm up again once.
  if (localStorage.getItem('inv.ocrReady2') || !navigator.onLine) return
  const go = () =>
    getOcrWorker()
      .then(() => localStorage.setItem('inv.ocrReady2', '1'))
      .catch(() => {})
  const later = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 10_000 }) : setTimeout(go, 3000))
  // On the very first open the offline service worker isn't in charge of the page yet, and files
  // fetched then are never stored. Wait until it is.
  const sw = navigator.serviceWorker
  if (!sw || sw.controller || import.meta.env.DEV) later()
  else sw.addEventListener('controllerchange', later, { once: true })
}

export interface OcrWord { text: string; confidence: number }

export async function readText(image: HTMLCanvasElement): Promise<OcrWord[]> {
  const w = await getOcrWorker()
  const { data } = await w.recognize(image, {}, { blocks: true })
  const words: OcrWord[] = []
  for (const b of data.blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines)
        for (const wd of l.words) words.push({ text: wd.text, confidence: wd.confidence })
  return words
}

/** Turns raw OCR output into candidate codes: things that look like part/model numbers. */
export function candidates(words: OcrWord[]): string[] {
  const out = new Set<string>()
  const clean = (s: string) => s.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')
  const tokens = words.map((w) => clean(w.text)).filter((t) => t.length >= 2)
  tokens.forEach((t, i) => {
    if (t.length >= 3 && /\d/.test(t)) out.add(t.toUpperCase())
    // Nameplates often split a number: "6205 2RS", "PSP 104".
    const next = tokens[i + 1]
    if (next && /\d/.test(next) && (/\d/.test(t) || t.length <= 4) && (t + next).length <= 14) out.add(`${t}-${next}`.toUpperCase())
  })
  // Plain words too (manufacturer names), after the code-like ones.
  tokens.filter((t) => t.length >= 4 && /^[A-Za-z]+$/.test(t)).forEach((t) => out.add(t.toUpperCase()))
  return [...out].slice(0, 30)
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** Characters OCR commonly swaps on stamped or worn plates. */
const loose = (s: string) => norm(s).replace(/O/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6')

/** Parts whose part # or mfr part # matches something the camera read, best first. */
export function matchParts(parts: Part[], cands: string[]): { part: Part; via: string; score: number }[] {
  const keys = cands.map((c) => ({ c, n: norm(c), l: loose(c) })).filter((k) => k.n.length >= 3)
  const results: { part: Part; via: string; score: number }[] = []
  for (const p of parts) {
    let best = { score: 0, via: '' }
    const alts = splitAlts(p.altNumbers)
    // "Turck BI4-M12" -> also try "BI4-M12" alone, since the plate rarely shows the maker next to it
    const altWords = alts.flatMap((a) => a.split(/\s+/).filter((w) => w.length >= 4 && /\d/.test(w) && w !== a))
    for (const field of [p.partNumber, p.mfrPartNumber, ...alts, ...altWords]) {
      const n = norm(field)
      if (n.length < 3) continue
      const l = loose(field)
      for (const k of keys) {
        const s = k.n === n ? 100 : k.l === l ? 85 : n.length >= 4 && k.n.includes(n) ? 60 : k.n.length >= 5 && n.includes(k.n) ? 45 : l.length >= 4 && k.l.includes(l) ? 40 : 0
        if (s > best.score) best = { score: s, via: k.c }
      }
    }
    if (best.score) results.push({ part: p, ...best })
  }
  return results.sort((a, b) => b.score - a.score).slice(0, 20)
}

/** OCR as lines of text (for reading a whole label), plus a rough quality score. */
export async function readLines(image: HTMLCanvasElement): Promise<{ lines: string[]; score: number }> {
  const w = await getOcrWorker()
  const { data } = await w.recognize(image, {}, { blocks: true })
  const lines: string[] = []
  let score = 0
  for (const b of data.blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        const words = l.words.filter((wd) => wd.confidence > 35 && /[A-Za-z0-9]/.test(wd.text))
        if (!words.length) continue
        lines.push(words.map((wd) => wd.text).join(' '))
        for (const wd of words) score += wd.text.replace(/[^A-Za-z0-9]/g, '').length * (wd.confidence / 100)
      }
  return { lines, score }
}

export interface BoxWord { text: string; conf: number; x0: number; y0: number; x1: number; y1: number }
/** OCR as lines of words with their positions (for reading a filled-in paper count sheet). */
export async function readBoxes(image: HTMLCanvasElement): Promise<BoxWord[][]> {
  const [w, { PSM }] = await Promise.all([getOcrWorker(), import('tesseract.js')])
  // Sparse-text mode (used for labels) drops a lone digit like "7"; a page of rows reads better as a column of lines.
  await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN })
  let data
  try {
    data = (await w.recognize(image, {}, { blocks: true })).data
  } finally {
    await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
  }
  const lines: BoxWord[][] = []
  for (const b of data.blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        const ws = l.words.filter((wd) => wd.text.trim()).map((wd) => ({ text: wd.text, conf: wd.confidence, ...wd.bbox }))
        if (ws.length) lines.push(ws)
      }
  return lines
}
