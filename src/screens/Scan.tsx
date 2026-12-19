import { ping } from '../lib/feedback'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, type Part } from '../lib/db'
import { loadStreak, readLabelPath, saveStreak, shelfCheck, type Shelf, type StreakHit } from '../lib/streak'
import { candidates, getOcrWorker, matchParts, readText } from '../lib/ocr'
import { prep } from '../lib/image'
import { handOff } from '../lib/fillPhoto'
import { appRoute, watchForCodes } from '../lib/qr'
import { linkBarcode, noteSeen, partForCode } from '../lib/barcodes'
import { searchParts } from '../lib/search'
import { toast } from '../lib/toast'
import { watchNfc } from '../lib/nfc'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

type Phase = 'starting' | 'live' | 'reading' | 'done' | 'nocamera'

/** Region of the frame inside the on-screen guide box (fractions of width/height). */
const BOX = { x: 0.06, y: 0.3, w: 0.88, h: 0.32 }

export function Scan({ streak = false, link }: { streak?: boolean; link?: string }) {
  const settings = useSettings()
  // Scan streak: label after label without leaving the camera; each part found is added to the list.
  const [hits, setHits] = useState<StreakHit[]>(() => (streak ? loadStreak().hits : []))
  const [shelf, setShelf] = useState<Shelf | undefined>(() => (streak ? loadStreak().shelf : undefined))
  const [summary, setSummary] = useState(false)
  const [flash, setFlash] = useState<string>()
  const lastQr = useRef({ path: '', at: 0 })
  useEffect(() => { if (streak) saveStreak({ hits, shelf }) }, [streak, hits, shelf])
  const hitsRef = useRef(hits)
  hitsRef.current = hits
  const addHit = (p: Part) => {
    ping()
    const had = hitsRef.current.some((x) => x.id === p.id)
    if (!had) setHits((h) => [{ id: p.id, at: Date.now() }, ...h])
    noteSeen([p.id])
    setFlash(`${had ? 'Already in the list' : 'Added'} · ${p.partNumber || p.description}`)
  }
  const onCodeRef = useRef<(raw: string) => void>(() => {})
  const [unknown, setUnknown] = useState<string>()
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
        // This app's own QR labels open instantly, no button needed; makers' box barcodes too, once linked.
        stopQr = await watchForCodes(v, (raw) => onCodeRef.current(raw), true)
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
  useEffect(() => { if (found && !streak) ping() }, [found, streak])
  // Streak: one clear match is added straight away and the camera goes on.
  const sure = found && (matches.length === 1 || (matches[0].score >= 85 && matches[1].score < matches[0].score))
  useEffect(() => {
    if (!streak || phase !== 'done' || !sure) return
    addHit(matches[0].part)
    again()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak, phase, sure])
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(undefined), 2200); return () => clearTimeout(t) }, [flash])
  onCodeRef.current = (raw: string) => {
    const now = Date.now()
    if (raw === lastQr.current.path && now - lastQr.current.at < 3000) return // the same code still in view
    lastQr.current = { path: raw, at: now }
    const path = appRoute(raw)
    // Linking a box barcode from a part page.
    if (link) {
      if (path) { setFlash('That’s one of this app’s labels. Scan the barcode on the maker’s box'); return }
      ping()
      linkBarcode(link, raw).then((why) => { toast(why ?? `Box barcode ${raw} linked`); if (!why) go(`/part/${link}`, true) })
      return
    }
    if (!path) return onBoxCode(raw)
    if (!streak) {
      ping()
      const id = readLabelPath(path).partId
      if (id) noteSeen([id])
      go(path, true)
      return
    }
    if (summary) return
    const r = readLabelPath(path)
    if (r.shelf) { ping(); setShelf(r.shelf); setFlash(`Shelf ${cageName(settings, r.shelf.cage)} · ${r.shelf.loc || 'no location'}`); return }
    const p = r.partId ? parts?.find((x) => x.id === r.partId) : undefined
    if (p) addHit(p)
    else setFlash('That label’s part isn’t on this phone')
  }
  /** A maker's barcode: opens (or adds) its linked part; one not linked yet can be linked here. */
  const onBoxCode = (raw: string) => {
    const p = parts ? partForCode(parts, raw) : undefined
    if (streak) {
      if (summary) return
      if (p) addHit(p)
      else setFlash(`Box barcode ${raw} isn’t linked to a part`)
      return
    }
    if (p) { ping(); noteSeen([p.id]); go(`/part/${p.id}`, true); return }
    if (unknown || phase !== 'live') return
    ping('warn')
    videoRef.current?.pause()
    setUnknown(raw)
  }
  const byId = useMemo(() => new Map((parts ?? []).map((p) => [p.id, p])), [parts])
  const scanned = hits.map((h) => byId.get(h.id)).filter((p): p is Part => !!p)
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
          <span>{streak ? 'Label after label · QR labels add themselves, or tap the button to read a part number' : 'Fit the part number in the box · QR labels open by themselves'}</span>
        </div>
      )}

      <header className="scan-top">
        <button className="icon-btn on-dark" onClick={() => back('/')} aria-label="Close"><Icon name="x" /></button>
        <span className="scan-status">{engine === 'loading' ? 'Loading reader…' : engine === 'error' ? 'Reader unavailable offline. Connect once to download it.' : streak ? `Scan streak · ${scanned.length}` : ''}</span>
        {!streak && <button className="btn small streak-btn" onClick={() => go('/scan?streak=1', true)}>Streak</button>}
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

      {flash && <div className="streak-flash" role="status">{flash}</div>}

      {streak && phase === 'live' && !summary && (
        <div className="streak-tray">
          {scanned.slice(0, 2).map((p) => <div key={p.id} className="streak-last truncate"><strong>{p.partNumber || p.id}</strong> <span>{[p.location, `${p.quantity} ${p.uom}`].filter(Boolean).join(' · ')}</span></div>)}
          <button className="btn small primary" onClick={() => setSummary(true)} disabled={!scanned.length && !shelf}>Done{scanned.length ? ` (${scanned.length})` : ''}</button>
        </div>
      )}

      {streak && summary && <StreakSummary scanned={scanned} all={parts ?? []} shelf={shelf} onKeep={() => setSummary(false)} onClear={() => { setHits([]); setShelf(undefined); setSummary(false) }} />}

      {unknown && <LinkCode code={unknown} parts={parts ?? []} onDone={() => { setUnknown(undefined); videoRef.current?.play().catch(() => {}) }} />}

      {link && phase === 'live' && <div className="streak-flash link-hint" role="status">Point at the barcode on the maker’s box or bag</div>}

      {phase === 'live' && !summary && !unknown && (
        <div className="scan-bottom">
          <button className="shutter" onClick={capture} disabled={engine !== 'ready'} aria-label="Read text"><span /></button>
          <button className="find-link" onClick={() => go('/findphoto', true)}><Icon name="camera" size={16} /> No label? Find by photo</button>
        </div>
      )}

      {phase === 'reading' && <div className="scan-panel"><div className="spinner" /><p>Reading text…</p></div>}

      {phase === 'done' && streak && !sure && (
        <div className="scan-panel results">
          <h3>{found ? 'Which one?' : cands.length ? 'No matching part.' : 'Couldn’t read any text.'}</h3>
          {found && (
            <ul className="list">
              {matches.slice(0, 5).map(({ part }) => (
                <li key={part.id}><button className="row" onClick={() => { addHit(part); again() }}>
                  <div className="row-main"><div className="row-title">{part.partNumber}</div><div className="row-sub">{part.description}</div></div>
                  <span className="btn small">Add</span>
                </button></li>
              ))}
            </ul>
          )}
          <button className="btn wide" onClick={again}><Icon name="camera" size={18} /> {found ? 'None of these' : 'Try again'}</button>
        </div>
      )}

      {phase === 'done' && !streak && (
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

/** End of a streak: what was scanned, and (on one shelf) what's on that shelf but wasn't scanned. */
function StreakSummary({ scanned, all, shelf, onKeep, onClear }: { scanned: Part[]; all: Part[]; shelf?: Shelf; onKeep: () => void; onClear: () => void }) {
  const settings = useSettings()
  const check = useMemo(() => shelfCheck(scanned, all, shelf), [scanned, all, shelf])
  const where = check.shelf && `${cageName(settings, check.shelf.cage)} · ${check.shelf.loc || 'no location'}`
  const row = (p: Part, sub?: string) => (
    <li key={p.id}><button className="row" onClick={() => go(`/part/${p.id}`)}>
      <div className="row-main"><div className="row-title">{p.partNumber || p.id}</div><div className="row-sub">{sub ?? [p.description, p.location].filter(Boolean).join(' · ')}</div></div>
      <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
    </button></li>
  )
  return (
    <div className="scan-panel results streak-summary">
      <h3>Scanned {scanned.length} part{scanned.length === 1 ? '' : 's'}{where ? ` · ${where}` : ''}</h3>
      {check.shelf && (
        <>
          <h4 className={check.missing.length ? 'warn-text' : 'ok-text'}>{check.missing.length ? `On this shelf, not scanned: ${check.missing.length}` : 'Everything on this shelf was scanned'}</h4>
          {check.missing.length > 0 && <ul className="list streak-missing">{check.missing.slice(0, 30).map((p) => row(p))}</ul>}
          {check.elsewhere.length > 0 && (
            <>
              <h4 className="warn-text">Scanned here, but listed on another shelf: {check.elsewhere.length}</h4>
              <ul className="list streak-elsewhere">{check.elsewhere.map((p) => row(p, `Listed at ${cageName(settings, p.cage)} · ${p.location || 'no location'}`))}</ul>
            </>
          )}
        </>
      )}
      <h4>Scanned</h4>
      <ul className="list streak-scanned">{scanned.map((p) => row(p))}</ul>
      <div className="row-btns">
        <button className="btn" onClick={onClear}>Clear list</button>
        <button className="btn primary" onClick={onKeep}>Keep scanning</button>
      </div>
    </div>
  )
}

/** A box barcode no part has yet: pick the part it belongs to. */
function LinkCode({ code, parts, onDone }: { code: string; parts: Part[]; onDone: () => void }) {
  const [q, setQ] = useState('')
  const hits = useMemo(() => (q.trim() ? searchParts(parts, q).slice(0, 8) : []), [parts, q])
  return (
    <div className="scan-panel results link-code">
      <h3>Box barcode <span className="mono">{code}</span> isn’t linked yet</h3>
      <p className="muted small">Find the part it belongs to. Next time, scanning this box opens the part.</p>
      <div className="search">
        <Icon name="search" size={20} />
        <input type="search" placeholder="Find the part" aria-label="Find the part for this barcode" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} />
      </div>
      <ul className="list">
        {hits.map((p) => (
          <li key={p.id}><button className="row" onClick={async () => { await linkBarcode(p.id, code); toast(`Linked to ${p.partNumber || p.description}`); go(`/part/${p.id}`, true) }}>
            <div className="row-main"><div className="row-title">{p.partNumber || p.id}</div><div className="row-sub">{p.description}</div></div>
            <span className="btn small">Link</span>
          </button></li>
        ))}
      </ul>
      <button className="btn wide" onClick={onDone}>Not now</button>
    </div>
  )
}
