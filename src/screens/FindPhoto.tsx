import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, type Part } from '../lib/db'
import { findSimilar, indexPhotos, loadEmbedder, type Match } from '../lib/embed'
import { handOff } from '../lib/fillPhoto'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

type State = 'loading' | 'indexing' | 'ready' | 'comparing' | 'results' | 'error'

/** How sure a match is, from the similarity score. */
const strength = (s: number) => (s >= 0.8 ? 'Strong match' : s >= 0.6 ? 'Possible' : 'Weak')

/** Find a part by its look: photograph it and see the parts whose photos are most alike. */
export function FindPhoto() {
  const settings = useSettings()
  const [state, setState] = useState<State>('loading')
  const [progress, setProgress] = useState<[number, number]>([0, 0])
  const [preview, setPreview] = useState<string>()
  const [results, setResults] = useState<(Match & { part: Part })[]>([])
  const photoRef = useRef<Blob | undefined>(undefined)
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)
  const withPhotos = useLiveQuery(() => db.parts.filter((p) => p.hasPhoto).count(), [])

  useEffect(() => {
    let stop = false
    ;(async () => {
      try {
        await loadEmbedder()
        if (stop) return
        setState('indexing')
        await indexPhotos((d, t) => setProgress([d, t]), () => stop)
        if (!stop) setState((s) => (s === 'indexing' ? 'ready' : s))
      } catch {
        if (!stop) setState('error')
      }
    })()
    return () => { stop = true }
  }, [])

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const onPhoto = async (f: File | undefined) => {
    if (!f) return
    photoRef.current = f
    setPreview(URL.createObjectURL(f))
    setState('comparing')
    try {
      const ms = await findSimilar(f, 10)
      const parts = await db.parts.bulkGet(ms.map((m) => m.partId))
      setResults(ms.flatMap((m, i) => (parts[i] ? [{ ...m, part: parts[i]! }] : [])))
      setState('results')
    } catch {
      setState('error')
    }
  }

  const busy = state === 'loading' || state === 'indexing' || state === 'comparing'
  const shown = results.filter((r, i) => i < 3 || r.score >= 0.5)

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/scan')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1>Find by photo</h1>
          <span>Compares with your {withPhotos ?? '…'} part photo{withPhotos === 1 ? '' : 's'}</span>
        </div>
      </header>

      {state === 'loading' && <div className="card status-card"><div className="spinner" /><p>Loading the photo matcher…<span className="muted small block">The first time, this downloads about 19 MB. After that it works offline.</span></p></div>}
      {state === 'indexing' && (
        <div className="card status-card">
          <div className="spinner" />
          <p>Getting your photos ready… {progress[1] ? `${progress[0]} of ${progress[1]}` : ''}<span className="muted small block">Only new or changed photos, so it's quick after the first time.</span></p>
        </div>
      )}
      {state === 'error' && <div className="warn static">The photo matcher couldn't load. Connect to the internet once so it can download, then try again.</div>}

      {preview && (
        <div className="find-shot">
          <img src={preview} alt="Your photo" />
          {state === 'comparing' && <div className="find-busy"><div className="spinner" /> Comparing…</div>}
        </div>
      )}

      {state === 'results' && (
        <>
          <h2 className="section-title">{shown.length ? 'Closest looking parts' : 'No parts with photos to compare'}</h2>
          <ul className="list">
            {shown.map((r) => (
              <li key={r.partId}>
                <button className="row" onClick={() => go(`/part/${r.partId}`)}>
                  <Thumb partId={r.partId} hasPhoto={r.part.hasPhoto} />
                  <div className="row-main">
                    <div className="row-title">{r.part.partNumber || <span className="muted">No part #</span>}</div>
                    <div className="row-sub">{r.part.description || r.part.manufacturer || '—'}</div>
                    <div className="row-meta">
                      <span className={`match-tag ${strength(r.score) === 'Strong match' ? 'strong' : strength(r.score) === 'Possible' ? 'maybe' : ''}`}>{strength(r.score)}</span>
                      <span className="tag">{cageName(settings, r.part.cage)}</span>
                      {r.part.location && <span>{r.part.location}</span>}
                    </div>
                  </div>
                  <div className="row-qty"><strong>{r.part.quantity}</strong><span>{r.part.uom}</span></div>
                </button>
              </li>
            ))}
          </ul>
          <p className="muted small pad">Matches go by how the part looks, so similar-looking parts (two sizes of the same bearing) can rank close. Check the part # before you use it.</p>
          <button className="btn wide" onClick={() => { handOff(photoRef.current!); go('/new?fill=1') }}>
            <Icon name="plus" size={18} /> Not here: add as a new part with this photo
          </button>
        </>
      )}

      {!busy && state !== 'error' && (
        <div className="sticky-foot row-btns">
          <button className="btn" onClick={() => galRef.current?.click()}><Icon name="file" size={18} /> From gallery</button>
          <button className="btn primary" onClick={() => camRef.current?.click()}><Icon name="camera" size={18} /> {state === 'results' ? 'Try another photo' : 'Take photo'}</button>
        </div>
      )}
      {state === 'ready' && !preview && (
        <div className="empty">
          <Icon name="camera" size={44} />
          <p>Photograph the part on its own, filling most of the frame.</p>
          <p className="muted small">Works best when your parts have photos. Clean-up → No photo → Photo walk adds them quickly.</p>
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
