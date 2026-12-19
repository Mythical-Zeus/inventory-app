import { ping } from '../lib/feedback'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db } from '../lib/db'
import { candidates, getOcrWorker, matchParts, readText } from '../lib/ocr'
import { prep } from '../lib/image'
import { handOff } from '../lib/fillPhoto'
import { watchForQr } from '../lib/qr'
import { watchNfc } from '../lib/nfc'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

type Phase = 'starting' | 'live' | 'reading' | 'done' | 'nocamera'

/** Region of the frame inside the on-screen guide box (fractions of width/height). */
const BOX = { x: 0.06, y: 0.3, w: 0.88, h: 0.32 }

export function Scan() {
  const settings = useSettings()
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream>(undefined)
  const [phase, setPhase] = useState<Phase>('starting')
  const [engine, setEngine] = useState<'loading' | 'ready' | 'error'>('loading')
  const [cands, setCands] = useState<string[]>([])
  const [shot, setShot] = useState<string>()
  const [torch, setTorch] = useState(false)
  const parts = useLiveQuery(() => db.parts.toArray(), [])

  useEffect(() => {
    getOcrWorker().then(() => setEngine('ready'), () => setEngine('error'))
    let stopped = false
    let stopQr = () => {}
    let stopNfc = () => {}
    watchNfc((path) => go(path, true)).then((f) => (stopped ? f() : (stopNfc = f)))
    ;(async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        })
        if (stopped) return stream.getTracks().forEach((t) => t.stop())
        streamRef.current = stream
        const v = videoRef.current!
        v.srcObject = stream
        await v.play()
        setPhase('live')
        // This app's own QR labels open instantly, no button needed.
        stopQr = await watchForQr(v, (path) => { ping(); go(path, true) })
      } catch {
        setPhase('nocamera')
      }
    })()
    return () => {
      stopped = true
      stopQr()
      stopNfc()
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const canTorch = () => {
    const track = streamRef.current?.getVideoTracks()[0]
    return !!(track && 'torch' in (track.getCapabilities?.() ?? {}))
  }
  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).catch(() => {})
    setTorch(!torch)
  }

  const rawRef = useRef<Blob | undefined>(undefined)

  const analyse = async (canvas: HTMLCanvasElement, preview?: string) => {
    if (preview) setShot(preview)
    setPhase('reading')
    try {
      const words = await readText(canvas)
      setCands(candidates(words.filter((w) => w.confidence > 30)))
    } catch {
      setCands([])
    }
    setPhase('done')
  }

  const capture = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    // The video fills the screen (object-fit: cover), so map the on-screen guide box back to camera pixels.
    const cw = v.clientWidth, ch = v.clientHeight
    const scale = Math.max(cw / v.videoWidth, ch / v.videoHeight)
    const ox = (cw - v.videoWidth * scale) / 2, oy = (ch - v.videoHeight * scale) / 2
    const sx = Math.max(0, (BOX.x * cw - ox) / scale), sy = Math.max(0, (BOX.y * ch - oy) / scale)
    const sw = Math.min(v.videoWidth - sx, (BOX.w * cw) / scale), sh = Math.min(v.videoHeight - sy, (BOX.h * ch) / scale)
    const canvas = prep(sw, sh, (g) => g.drawImage(v, sx, sy, sw, sh, 0, 0, sw, sh))
    // Keep a colour copy of a wider area, in case this becomes a new part (photo + label reading).
    const raw = document.createElement('canvas')
    raw.width = v.videoWidth; raw.height = v.videoHeight
    raw.getContext('2d')!.drawImage(v, 0, 0)
    raw.toBlob((b) => (rawRef.current = b ?? undefined), 'image/jpeg', 0.9)
    v.pause() // freeze what was read
    analyse(canvas)
  }

  const fromFile = async (file?: File) => {
    if (!file) return
    rawRef.current = file
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
    analyse(prep(bmp.width * scale, bmp.height * scale, (g) => g.drawImage(bmp, 0, 0, bmp.width * scale, bmp.height * scale)), URL.createObjectURL(file))
  }

  const again = () => {
    if (shot) URL.revokeObjectURL(shot)
    setShot(undefined)
    setCands([])
    videoRef.current?.play().catch(() => {})
    setPhase(streamRef.current ? 'live' : 'nocamera')
  }

  const matches = parts && phase === 'done' ? matchParts(parts, cands) : []
  const found = matches.length > 0
  useEffect(() => { if (found) ping() }, [found])
  const searchFor = (t: string) => {
    sessionStorage.setItem('inv.q', t)
    go('/parts', true)
  }

  return (
    <div className="scan">
      <video ref={videoRef} playsInline muted className={shot ? 'hidden' : ''} />
      {shot && <img src={shot} className="scan-shot" alt="" />}
      {!shot && phase === 'live' && (
        <div className="guide" style={{ left: `${BOX.x * 100}%`, top: `${BOX.y * 100}%`, width: `${BOX.w * 100}%`, height: `${BOX.h * 100}%` }}>
          <span>Fit the part number in the box · QR labels open by themselves</span>
        </div>
      )}

      <header className="scan-top">
        <button className="icon-btn on-dark" onClick={() => back('/')} aria-label="Close"><Icon name="x" /></button>
        <span className="scan-status">{engine === 'loading' ? 'Loading reader…' : engine === 'error' ? 'Reader unavailable offline. Connect once to download it.' : ''}</span>
        {phase === 'live' && canTorch() && (
          <button className={`icon-btn on-dark ${torch ? 'lit' : ''}`} onClick={toggleTorch} aria-label="Flashlight"><Icon name="bolt" /></button>
        )}
      </header>

      {phase === 'nocamera' && !shot && (
        <div className="scan-panel">
          <p>Camera not available here. Take a photo instead.</p>
          <button className="btn primary wide" onClick={() => fileRef.current?.click()}><Icon name="camera" size={18} /> Take photo</button>
          <button className="btn wide" onClick={() => go('/findphoto', true)}>No label? Find by photo</button>
        </div>
      )}

      {phase === 'live' && (
        <div className="scan-bottom">
          <button className="shutter" onClick={capture} disabled={engine !== 'ready'} aria-label="Read text"><span /></button>
          <button className="find-link" onClick={() => go('/findphoto', true)}><Icon name="camera" size={16} /> No label? Find by photo</button>
        </div>
      )}

      {phase === 'reading' && <div className="scan-panel"><div className="spinner" /><p>Reading text…</p></div>}

      {phase === 'done' && (
        <div className="scan-panel results">
          {matches.length > 0 ? (
            <>
              <h3>{matches.length === 1 ? 'Found it' : `${matches.length} possible matches`}</h3>
              <ul className="list">
                {matches.slice(0, 6).map(({ part, via, score }) => (
                  <li key={part.id}>
                    <button className="row" onClick={() => go(`/part/${part.id}`, true)}>
                      <Thumb partId={part.id} hasPhoto={part.hasPhoto} />
                      <div className="row-main">
                        <div className="row-title">{part.partNumber}</div>
                        <div className="row-sub">{part.description}</div>
                        <div className="row-meta"><span className="tag">{cageName(settings, part.cage)}</span><span>{part.location}</span>{score < 85 && <span>· read “{via}”</span>}</div>
                      </div>
                      <div className="row-qty"><strong>{part.quantity}</strong><span>{part.uom}</span></div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <h3>{cands.length ? 'No matching part. Tap what it read to search:' : 'Couldn’t read any text. Try closer, steadier, or with the flashlight.'}</h3>
          )}
          {cands.length > 0 && (
            <>
              {matches.length > 0 && <p className="muted small">Or search for something it read:</p>}
              <div className="word-chips">
                {cands.map((c) => <button key={c} className="chip" onClick={() => searchFor(c)}>{c}</button>)}
              </div>
            </>
          )}
          {matches.length === 0 && rawRef.current && (
            <button className="btn primary wide" onClick={() => { handOff(rawRef.current!); go('/new?fill=1') }}>
              <Icon name="plus" size={18} /> Add as new part from this photo
            </button>
          )}
          <button className="btn wide" onClick={again}><Icon name="camera" size={18} /> Try again</button>
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
