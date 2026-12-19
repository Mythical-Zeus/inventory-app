/**
 * Bluetooth / USB barcode scanners act as keyboards: a burst of very fast keys, then Enter.
 * A burst typed while no text box has focus opens our label's part/shelf/machine, or searches Parts.
 */
import { useEffect } from 'react'
import { appRoute } from './qr'
import { go } from './router'

const FAST_MS = 60
const MIN_LEN = 3

export const SCAN_EVENT = 'inv-scan-search'

export function handleScan(code: string): void {
  const text = code.trim()
  if (!text) return
  const r = appRoute(text)
  if (r) { go(r); return }
  sessionStorage.setItem('inv.q', text)
  sessionStorage.setItem('inv.q.open', '1')
  window.dispatchEvent(new CustomEvent(SCAN_EVENT, { detail: text }))
  if (!/^#?\/parts$/.test(location.hash)) go('/parts')
}

function typing(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  return tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes((el as HTMLInputElement).type)) || (el as HTMLElement).isContentEditable
}

export function useScannerInput(on: boolean): void {
  useEffect(() => {
    if (!on) return
    let buf = ''
    let last = 0
    let slow = false
    const onKey = (e: KeyboardEvent) => {
      if (typing(document.activeElement) || e.ctrlKey || e.altKey || e.metaKey) { buf = ''; return }
      const now = e.timeStamp || performance.now()
      if (now - last > FAST_MS * 4) { buf = ''; slow = false }
      else if (buf && now - last > FAST_MS) slow = true
      last = now
      if (e.key === 'Enter') {
        if (buf.length >= MIN_LEN && !slow) { e.preventDefault(); handleScan(buf) }
        buf = ''
        slow = false
      } else if (e.key.length === 1) {
        buf += e.key
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [on])
}
