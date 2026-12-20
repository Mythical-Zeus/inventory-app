import { useEffect, useState } from 'react'
import { unlock } from '../lib/lock'
import { Icon } from './Thumb'

export function LockScreen() {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const tryUnlock = async () => {
    if (busy) return
    setBusy(true)
    const ok = await unlock()
    setBusy(false)
    setFailed(!ok)
  }
  useEffect(() => {
    const t = setTimeout(tryUnlock, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="lock-screen" role="dialog" aria-modal="true" aria-label="App locked">
      <div className="lock-icon"><Icon name="lock" size={44} /></div>
      <h1>Inventory is locked</h1>
      <p className="muted">{failed ? 'Not unlocked. Try again.' : 'Use your fingerprint or phone PIN.'}</p>
      <button className="btn primary wide" onClick={tryUnlock} disabled={busy}>Unlock</button>
    </div>
  )
}
