import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db, type Part, type PartDoc } from '../lib/db'
import { addPartDoc } from '../lib/partDocs'
import { toast } from '../lib/toast'
import { Icon } from './Thumb'

const MAX_S = 20
export const isAudio = (d: Pick<PartDoc, 'type'>) => d.type.startsWith('audio/')
const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
const pickType = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t)) ?? ''

/** Plays a voice note. One at a time across the app. */
let stopPlaying: (() => void) | undefined
export function playNote(d: PartDoc, onEnd?: () => void): () => void {
  stopPlaying?.() // the other note's button goes back to Play
  const url = URL.createObjectURL(d.blob)
  const a = new Audio(url)
  let ended = false
  const done = () => {
    if (ended) return
    ended = true
    URL.revokeObjectURL(url)
    if (stopPlaying === stop) stopPlaying = undefined
    onEnd?.()
  }
  const stop = () => { a.pause(); done() }
  stopPlaying = stop
  a.onended = done; a.onerror = done
  a.play().catch(done)
  return stop
}

/** The part's newest voice note, at the top of its page: one tap plays it ("the blue seal, not the black one"). */
export function VoiceNoteStrip({ part }: { part: Part }) {
  const notes = useLiveQuery(async () => (await db.partDocs.where('partId').equals(part.id).toArray()).filter(isAudio).sort((a, b) => b.createdAt - a.createdAt), [part.id])
  const [on, setOn] = useState(false)
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])
  if (!notes?.length) return null
  const n = notes[0]
  return (
    <button className="voice-note-strip" onClick={() => { if (on) { stop.current?.(); return } setOn(true); stop.current = playNote(n, () => setOn(false)) }} aria-label={on ? 'Stop voice note' : 'Play voice note'}>
      <Icon name={on ? 'x' : 'speaker'} size={18} />
      <span>{on ? 'Playing voice note…' : /^Voice note \d/.test(n.name) ? `Voice note · ${new Date(n.createdAt).toLocaleDateString()}` : `Voice note: ${n.name.replace(/\.[A-Za-z0-9]{1,5}$/, '')}`}{notes.length > 1 ? ` (+${notes.length - 1} more below)` : ''}</span>
    </button>
  )
}

/** Record a short spoken note about this part (up to 20 s). Kept with its datasheets, so backups carry it. */
export function VoiceNoteRecorder({ part }: { part: Part }) {
  const [rec, setRec] = useState<{ r: MediaRecorder; started: number }>()
  const [left, setLeft] = useState(MAX_S)
  useEffect(() => {
    if (!rec) return
    const t = setInterval(() => {
      const s = MAX_S - Math.floor((Date.now() - rec.started) / 1000)
      setLeft(s)
      if (s <= 0 && rec.r.state === 'recording') rec.r.stop()
    }, 250)
    return () => clearInterval(t)
  }, [rec])
  useEffect(() => () => { if (rec?.r.state === 'recording') rec.r.stop() }, [rec])
  // Asking for the microphone takes a moment: a second tap, or leaving the page, must not leave it recording.
  const asking = useRef(false)
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  if (!canRecord()) return null

  const start = async () => {
    if (asking.current) return
    asking.current = true
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { toast('The microphone isn’t allowed. Allow it in Chrome’s site settings.'); return } finally { asking.current = false }
    if (!here.current) { stream.getTracks().forEach((t) => t.stop()); return }
    const type = pickType()
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const chunks: Blob[] = []
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    r.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop())
      setRec(undefined); setLeft(MAX_S)
      const blob = new Blob(chunks, { type: r.mimeType || type || 'audio/webm' })
      if (blob.size < 1000) { toast('Nothing recorded'); return }
      const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm'
      const d = new Date()
      const name = `Voice note ${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.${ext}`.replace(/[/:]/g, '-')
      try { await addPartDoc(part.id, new File([blob], name, { type: blob.type.split(';')[0] })); toast('Voice note saved') } catch (e) { toast(`Couldn’t save the note: ${(e as Error).message}`) }
    }
    r.start()
    setRec({ r, started: Date.now() })
  }
  return rec
    ? <button className="btn wide voice-rec on" onClick={() => rec.r.stop()}><span className="voice-dot on" /> Recording… {left}s · tap to stop</button>
    : <button className="btn ghost wide voice-rec" onClick={start}><Icon name="mic" size={18} /> Record a voice note</button>
}
