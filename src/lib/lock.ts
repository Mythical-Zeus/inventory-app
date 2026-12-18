/**
 * Fingerprint lock using the phone's own screen lock (WebAuthn, platform authenticator).
 * It is a gate on the app's screens, not encryption: the data on the phone is not scrambled.
 */
import { useSyncExternalStore } from 'react'
import { updateSettings, getSettings } from './settings'

const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

export async function lockSupported(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

/** Registers the phone's fingerprint for this app. Returns false if cancelled. */
export async function enableLock(): Promise<boolean> {
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: 'Inventory', id: location.hostname },
        user: { id: random(16), name: 'inventory', displayName: 'Inventory app' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null
    if (!cred) return false
    updateSettings({ lockCred: b64(cred.rawId) })
    locked = false
    return true
  } catch {
    return false
  }
}

export function disableLock(): void {
  updateSettings({ lockCred: undefined })
  setLocked(false)
}

/** Asks for the fingerprint (or the phone's PIN). */
export async function unlock(): Promise<boolean> {
  const id = getSettings().lockCred
  if (!id) { setLocked(false); return true }
  try {
    const ok = await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: 'public-key', id: unb64(id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60000,
      },
    })
    if (ok) { setLocked(false); return true }
  } catch { /* cancelled or failed */ }
  return false
}

let locked = !!getSettings().lockCred
let hiddenAt = 0
const listeners = new Set<() => void>()
function setLocked(v: boolean) {
  if (locked === v) return
  locked = v
  listeners.forEach((l) => l())
}

document.addEventListener('visibilitychange', () => {
  const s = getSettings()
  if (!s.lockCred) return
  if (document.hidden) hiddenAt = Date.now()
  else if (hiddenAt && Date.now() - hiddenAt >= s.lockAfterMin * 60000) setLocked(true)
})

export function useLocked(): boolean {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => locked)
}
