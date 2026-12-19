import { useEffect, useRef, useState } from 'react'
import { listen, voiceSupported } from '../lib/voice'
import { toast } from '../lib/toast'
import { Icon } from './Thumb'

/** "left hand thread order two" → "Left hand thread order two". */
export const tidySpoken = (s: string) => { const t = s.trim().replace(/\s+/g, ' '); return t ? t[0].toUpperCase() + t.slice(1) : '' }

/** Adds a spoken line to a note: on a new line, never doubling blank lines. */
export const addLine = (note: string, line: string) => [note.replace(/\s+$/, ''), line].filter(Boolean).join('\n')

/** Mic button: each phrase you say is handed over as text until you tap it again. */
export function DictateButton({ onText, label = 'Dictate a note' }: { onText: (text: string) => void; label?: string }) {
  const [on, setOn] = useState(false)
  const stop = useRef<() => void>(undefined)
  const cb = useRef(onText)
  cb.current = onText
  useEffect(() => () => stop.current?.(), [])
  if (!voiceSupported()) return null
  const toggle = () => {
    if (on) { stop.current?.(); stop.current = undefined; setOn(false); return }
    stop.current = listen((alts) => { const t = tidySpoken(alts[0] ?? ''); if (t) cb.current(t) }, (s) => {
      if (s === 'denied') toast('Microphone blocked. Allow it for this site in Chrome’s settings.')
      if (s !== 'listening') setOn(false)
    })
    setOn(true)
  }
  return (
    <button type="button" className={`dictate-btn ${on ? 'on' : ''}`} onClick={toggle} aria-label={on ? 'Stop dictating' : label} aria-pressed={on}>
      <Icon name="mic" size={18} /> {on ? 'Listening… tap to stop' : 'Dictate'}
    </button>
  )
}
