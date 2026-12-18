import { appRoute } from './qr'

interface NdefRecord { recordType: string; data?: DataView | string; encoding?: string }
declare class NDEFReader {
  write(msg: { records: { recordType: string; data: string }[] }, opts?: { signal?: AbortSignal; overwrite?: boolean }): Promise<void>
  scan(opts?: { signal?: AbortSignal }): Promise<void>
  onreading: ((e: { message: { records: NdefRecord[] } }) => void) | null
}

export const nfcSupported = () => typeof window !== 'undefined' && 'NDEFReader' in window

/** Writes a link onto an NFC tag. Resolves once a tag has been tapped and written. */
export async function writeTag(url: string, signal: AbortSignal): Promise<void> {
  const r = new NDEFReader()
  await r.write({ records: [{ recordType: 'url', data: url }] }, { signal, overwrite: true })
}

/** While on the Scan screen: tapping one of our tags opens it. Returns a stop function. */
export async function watchNfc(onRoute: (path: string) => void): Promise<() => void> {
  if (!nfcSupported()) return () => {}
  const ctrl = new AbortController()
  try {
    const r = new NDEFReader()
    await r.scan({ signal: ctrl.signal })
    r.onreading = (e) => {
      for (const rec of e.message.records) {
        if (rec.recordType !== 'url' || !rec.data) continue
        const text = typeof rec.data === 'string' ? rec.data : new TextDecoder(rec.encoding || 'utf-8').decode(rec.data)
        const path = appRoute(text)
        if (path) { ctrl.abort(); onRoute(path); return }
      }
    }
  } catch { /* permission refused or NFC off */ }
  return () => ctrl.abort()
}
