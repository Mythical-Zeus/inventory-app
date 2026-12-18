import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, isActive, type Part } from '../lib/db'
import { checkPhotos, problems, type Problem, type Quality } from '../lib/photoCheck'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { RETAKE_KEY } from './PhotoWalk'

const OK_KEY = 'inv.photoOk'
const okSet = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(OK_KEY) ?? '[]')) } catch { return new Set() } }
const LABEL: Record<Problem, string> = { blurry: 'Blurry', dark: 'Too dark', bright: 'Washed out' }

/** Finds part photos worth retaking (blurry, dark, washed out) and parts with no photo. */
export function PhotoCheck() {
  const settings = useSettings()
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  const [q, setQ] = useState<Map<string, Quality>>()
  const [prog, setProg] = useState<[number, number]>()
  const [ok, setOk] = useState(okSet)
  const stopped = useRef(false)
  useEffect(() => () => { stopped.current = true }, [])

  const run = async () => {
    setProg([0, 0])
    const m = await checkPhotos((d, t) => setProg([d, t]), () => stopped.current)
    setQ(m); setProg(undefined)
  }
  // Key "id:sharpness" so a retaken photo is checked again even if it was marked fine.
  const okKey = (id: string) => `${id}:${q?.get(id)?.sharp.toFixed(0)}`
  const flagged = parts && q ? parts.filter((p) => p.hasPhoto && q.has(p.id) && problems(q.get(p.id)!).length && !ok.has(okKey(p.id))) : []
  const missing = parts?.filter((p) => !p.hasPhoto).length ?? 0
  const keep = (id: string) => { const s = new Set(ok); s.add(okKey(id)); localStorage.setItem(OK_KEY, JSON.stringify([...s])); setOk(s) }
  const retake = (list: Part[]) => { sessionStorage.setItem(RETAKE_KEY, JSON.stringify(list.map((p) => p.id))); go('/photowalk?retake=1') }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/cleanup')} aria-label="Back"><Icon name="back" /></button>
        <h1>Photo check</h1>
      </header>

      <button className="row simple dupe-link" onClick={() => go('/photowalk')}>
        <Icon name="camera" />
        <div className="row-main">
          <div className="row-title">No photo</div>
          <div className="row-sub">{missing ? `${missing.toLocaleString()} part${missing === 1 ? '' : 's'} · start a photo walk` : 'Every part has a photo'}</div>
        </div>
        <Icon name="chevron" />
      </button>

      {!q && !prog && (
        <div className="card">
          <p className="small">Looks at every part photo on the phone and lists ones that are blurry, too dark or washed out, so you can retake them. Nothing is uploaded.</p>
          <button className="btn primary wide" onClick={run} disabled={!parts?.some((p) => p.hasPhoto)}>Check photos</button>
        </div>
      )}
      {prog && (
        <div className="card" role="status">
          <p className="small">Checking photos{prog[1] ? ` · ${prog[0].toLocaleString()} of ${prog[1].toLocaleString()}` : '…'}</p>
          <div className="progress"><div style={{ width: `${prog[1] ? Math.round((prog[0] / prog[1]) * 100) : 3}%` }} /></div>
        </div>
      )}

      {q && (
        <>
          <h2 className="section-title">Worth retaking ({flagged.length})</h2>
          {flagged.length === 0 && <div className="empty"><Icon name="check" size={40} /><p>All {q.size.toLocaleString()} photos look fine.</p></div>}
          {flagged.length > 0 && <button className="btn primary wide" onClick={() => retake(flagged)}><Icon name="camera" size={20} /> Retake these, shelf by shelf</button>}
          <ul className="list stack-top">
            {flagged.map((p) => (
              <li key={p.id}>
                <div className="row">
                  <Thumb partId={p.id} hasPhoto />
                  <button className="row-main left" onClick={() => go(`/part/${p.id}`)}>
                    <div className="row-title">{p.partNumber || p.description}</div>
                    <div className="row-sub">{cageName(settings, p.cage)}{p.location ? ` · ${p.location}` : ''}</div>
                    <div className="row-meta">{problems(q.get(p.id)!).map((x) => <span key={x} className="tag warn-tag">{LABEL[x]}</span>)}</div>
                  </button>
                  <button className="btn small ghost" onClick={() => keep(p.id)}>Looks fine</button>
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small pad">Measured, not judged: a plain part on a plain background can read as blurry. Tap “Looks fine” to stop seeing one.</p>
        </>
      )}
    </div>
  )
}
