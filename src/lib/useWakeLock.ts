import { useEffect } from 'react'

type Sentinel = { released: boolean; release(): Promise<void> }
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> }

/** Keeps the screen on while this screen is open (counting a shelf with the phone in one hand).
 * Android lets go when the app goes to the background; it is asked for again when it comes back. */
export function useWakeLock(on = true): void {
  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock
    if (!on || !wl) return
    let lock: Sentinel | undefined
    let gone = false
    const get = () => {
      if (gone || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      wl.request('screen').then((l) => { if (gone) l.release().catch(() => {}); else lock = l }).catch(() => {})
    }
    get()
    document.addEventListener('visibilitychange', get)
    return () => { gone = true; document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}) }
  }, [on])
}
