import { useRef, useState } from 'react'
import { nfcSupported, writeTag } from '../lib/nfc'
import { toast } from '../lib/toast'
import { Icon } from './Thumb'

/** "Write NFC tag": puts this screen's link on a tag. Only shown where Chrome can write tags (Android). */
export function NfcButton({ url, what }: { url: string; what: string }) {
  const [state, setState] = useState<'idle' | 'waiting' | 'error'>('idle')
  const [err, setErr] = useState('')
  const ctrl = useRef<AbortController>(undefined)
  if (!nfcSupported()) return null

  const start = async () => {
    ctrl.current = new AbortController()
    setState('waiting')
    try {
      await writeTag(url, ctrl.current.signal)
      setState('idle')
      toast(`NFC tag written. Tapping it now opens ${what}.`)
    } catch (e) {
      if ((e as Error).name === 'AbortError') return setState('idle')
      setErr((e as Error).message || 'Could not write the tag.')
      setState('error')
    }
  }
  const cancel = () => { ctrl.current?.abort(); setState('idle') }

  return (
    <>
      <button className="btn" onClick={start}><Icon name="nfc" size={18} /> NFC tag</button>
      {state !== 'idle' && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Write NFC tag" onClick={(e) => e.target === e.currentTarget && cancel()}>
          <div className="sheet-card nfc-sheet">
            {state === 'waiting' ? (
              <>
                <div className="nfc-pulse"><Icon name="nfc" size={40} /></div>
                <h2>Hold a tag to the back of the phone</h2>
                <p className="muted">It will open {what} when tapped. NTAG213/215/216 stickers work; anything already on the tag is replaced.</p>
              </>
            ) : (
              <>
                <h2>Couldn’t write the tag</h2>
                <p className="muted">{err} Check NFC is on (Settings → Connections → NFC), then try again. Some tags are locked and can't be rewritten.</p>
                <button className="btn primary wide" onClick={start}>Try again</button>
              </>
            )}
            <button className="btn ghost wide" onClick={cancel}>Cancel</button>
          </div>
        </div>
      )}
    </>
  )
}
