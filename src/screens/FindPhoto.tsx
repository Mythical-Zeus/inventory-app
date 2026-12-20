import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, type Part } from '../lib/db'
import { findSimilar, indexPhotos, loadEmbedder, type Match } from '../lib/embed'
import { handOff } from '../lib/fillPhoto'
import { linkParts, unlink } from '../lib/machines'
import { back, go } from '../lib/router'
import { toast } from '../lib/toast'
import { cageName, useSettings } from '../lib/settings'

type State = 'loading' | 'indexing' | 'ready' | 'comparing' | 'results' | 'error'

/** How sure a match is, from the similarity score. */
const strength = (s: number) => (s >= 0.8 ? 'Strong match' : s >= 0.6 ? 'Possible' : 'Weak')

/** Find a part by its look: photograph it and see the parts whose photos are most alike. */
/** With `machine`: build that machine's spares list by photographing its parts one after another (a kit laid out on
 *  the bench): each photo shows the closest parts, and one tap adds the right one. */
export function FindPhoto({ machine }: { machine?: string } = {}) {
  const settings = useSettings()
  const [state, setState] = useState<State>('loading')
  const [progress, setProgress] = useState<[number, number]>([0, 0])
  const [preview, setPreview] = useState<string>()
  const [results, setResults] = useState<(Match & { part: Part })[]>([])
  const photoRef = useRef<Blob | undefined>(undefined)
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)
  const withPhotos = useLiveQuery(() => db.parts.filter((p) => p.hasPhoto).count(), [])
  const kit = useLiveQuery(async () => {
    if (!machine) return undefined
    const m = await db.machines.get(machine)
    return m && { name: m.name, linked: new Set((await db.partMachines.where('machineId').equals(machine).toArray()).map((l) => l.partId)) }
  }, [machine])
  const [added, setAdded] = useState(0)
  const addToKit = async (p: Part) => {
    if (!machine) return
    await linkParts(machine, [p.id])
    setAdded((n) => n + 1)
    toast(`${p.partNumber || 'Part'} added to ${kit?.name ?? 'the machine'}`, { label: 'Undo', run: () => { void unlink(p.id, machine); setAdded((n) => n - 1) } }, 6000)
    camRef.current?.click()
  }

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
        <button className="icon-btn" onClick={() => back(machine ? `/machine/${machine}` : '/scan')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1>{kit ? `Add to ${kit.name} by photo` : 'Find by photo'}</h1>
          <span>{kit ? `${added} added this time · photo each part in turn` : `Compares with your ${withPhotos ?? '…'} part photo${withPhotos === 1 ? '' : 's'}`}</span>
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
                <div className={kit ? 'kit-row' : undefined}>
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
                {kit && (kit.linked.has(r.partId)
                  ? <span className="kit-have small muted">On it</span>
                  : <button className="btn small primary kit-add" onClick={() => addToKit(r.part)} aria-label={`Add ${r.part.partNumber || r.part.description} to ${kit.name}`}>Add</button>)}
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small pad">Matches go by how the part looks, so similar-looking parts (two sizes of the same bearing) can rank close. Check the part # before you use it.</p>
          <button className="btn wide" onClick={() => { handOff(photoRef.current!); go(machine ? `/new?fill=1&machine=${encodeURIComponent(machine)}` : '/new?fill=1') }}>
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
          <p>{kit ? 'Lay the machine’s parts out, then photograph them one at a time, each filling most of the frame. Tap Add on the right match; the camera opens for the next.' : 'Photograph the part on its own, filling most of the frame.'}</p>
          <p className="muted small">Works best when your parts have photos. Clean-up → No photo → Photo walk adds them quickly.</p>
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
