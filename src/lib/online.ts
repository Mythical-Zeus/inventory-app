import { useSyncExternalStore } from 'react'

const sub = (l: () => void) => {
  window.addEventListener('online', l)
  window.addEventListener('offline', l)
  return () => { window.removeEventListener('online', l); window.removeEventListener('offline', l) }
}

/** False when the phone has no connection (Drive sync waits until it's back). */
export const useOnline = () => useSyncExternalStore(sub, () => navigator.onLine)
