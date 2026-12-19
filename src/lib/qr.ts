/** If a scanned code is one of this app's labels (part, shelf, machine), the in-app path to open. */
export function appRoute(text: string): string | undefined {
  const m = /#(\/(?:part|shelf|machine)\/[^\s]+)$/.exec(text.trim())
  return m ? m[1] : undefined
}

declare class BarcodeDetector {
  constructor(o?: { formats: string[] })
  static getSupportedFormats(): Promise<string[]>
  detect(src: ImageBitmapSource): Promise<{ format: string; rawValue: string }[]>
}

/** Watches a live video for this app's QR labels (Android Chrome's built-in reader). Returns a stop function.
 *  Stops at the first label, unless keepGoing (scan streak: the caller skips repeats). */
export async function watchForQr(video: HTMLVideoElement, onRoute: (path: string) => void, keepGoing = false): Promise<() => void> {
  if (typeof BarcodeDetector === 'undefined') return () => {}
  let formats: string[] = []
  try { formats = await BarcodeDetector.getSupportedFormats() } catch { /* not supported */ }
  if (!formats.includes('qr_code')) return () => {}
  const det = new BarcodeDetector({ formats: ['qr_code'] })
  let stop = false
  let busy = false
  const timer = setInterval(async () => {
    if (stop || busy || video.paused || !video.videoWidth) return
    busy = true
    try {
      for (const c of await det.detect(video)) {
        const r = appRoute(c.rawValue)
        if (r && !stop) { if (!keepGoing) stop = true; onRoute(r); break }
      }
    } catch { /* frame not ready */ }
    busy = false
  }, 300)
  return () => { stop = true; clearInterval(timer) }
}

const BOX_FORMATS = ['qr_code', 'code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'codabar', 'data_matrix']

/** Like watchForQr, but hands over every code it reads (this app's labels and makers' box barcodes) as raw text. */
export async function watchForCodes(video: HTMLVideoElement, onCode: (raw: string) => void, keepGoing = false): Promise<() => void> {
  if (typeof BarcodeDetector === 'undefined') return () => {}
  let formats: string[] = []
  try { formats = await BarcodeDetector.getSupportedFormats() } catch { /* not supported */ }
  const use = BOX_FORMATS.filter((f) => formats.includes(f))
  if (!use.length) return () => {}
  const det = new BarcodeDetector({ formats: use })
  let stop = false
  let busy = false
  const timer = setInterval(async () => {
    if (stop || busy || video.paused || !video.videoWidth) return
    busy = true
    try {
      for (const c of await det.detect(video)) {
        if (!c.rawValue || stop) continue
        if (!keepGoing) stop = true
        onCode(c.rawValue)
        break
      }
    } catch { /* frame not ready */ }
    busy = false
  }, 300)
  return () => { stop = true; clearInterval(timer) }
}
