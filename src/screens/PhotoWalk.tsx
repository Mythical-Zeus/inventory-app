import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Thumb'
import { byLocation, CAGES, db, locKey, natural, setPhoto, type Cage, type Part, isActive } from '../lib/db'
import { processPhoto } from '../lib/image'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

/** Walks shelf by shelf through parts without a photo: one tap opens the camera, then on to the next. */
export function PhotoWalk() {
  const settings = useSettings()
  const [cage, setCage] = useState<Cage | 'all'>('all')
  const [list, setList] = useState<Part[] | undefined>()
  const [i, setI] = useState(0)
  const [added, setAdded] = useState(0)
  const [busy, setBusy] = useState(false)
  const [pass, setPass] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)

  // Snapshot the list once per cage choice so it doesn't shift as photos are added.
  useEffect(() => {
    let live = true
    db.parts.filter((p) => isActive(p) && !p.hasPhoto && (cage === 'all' || p.cage === cage)).toArray().then((ps) => {
      if (!live) return
      ps.sort((a, b) => a.cage.localeCompare(b.cage) || byLocation(locKey(a), locKey(b)) || natural(a.partNumber, b.partNumber))
      setList(ps); setI(0)
    })
    return () => { live = false }
  }, [cage, pass])

  const part = list?.[i]
  const next = list?.[i + 1]

  const onFile = async (f?: File) => {
    if (!f || !part) return
    setBusy(true)
    try {
      const { full, thumb } = await processPhoto(f)
      await setPhoto(part.id, full, thumb)
      setAdded((n) => n + 1)
      setI((n) => n + 1)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="screen walk">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/cleanup')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1>Photo walk</h1>
          <span>{list ? (list.length ? `${Math.min(i + 1, list.length)} of ${list.length.toLocaleString()} · ${added} added` : 'No parts missing a photo') : '…'}</span>
        </div>
      </header>

      <div className="chips">
        <button className={`chip ${cage === 'all' ? 'on' : ''}`} onClick={() => setCage('all')}>All cages</button>
        {CAGES.map((c) => <button key={c} className={`chip ${cage === c ? 'on' : ''}`} onClick={() => setCage(c)}>{cageName(settings, c)}</button>)}
      </div>

      {list && list.length > 0 && <div className="progress walk-progress"><div style={{ width: `${Math.round((Math.min(i, list.length) / list.length) * 100)}%` }} /></div>}

      {list && part && (
        <>
          <section className="card walk-card">
            <div className="walk-loc"><Icon name="pin" size={20} /> {cageName(settings, part.cage)} · {locKey(part)}</div>
            <div className="walk-pn">{part.partNumber || <span className="muted">No part #</span>}</div>
            <div className="walk-desc">{part.description || '—'}</div>
            {(part.manufacturer || part.mfrPartNumber) && <div className="muted">{[part.manufacturer, part.mfrPartNumber].filter(Boolean).join(' · ')}</div>}
            <button className="link-btn" onClick={() => go(`/part/${part.id}`)}>Open part</button>
          </section>

          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button className="btn primary wide walk-shoot" disabled={busy} onClick={() => fileRef.current?.click()}>
            <Icon name="camera" size={24} /> {busy ? 'Saving…' : 'Take photo'}
          </button>
          <div className="row-btns">
            <button className="btn" disabled={i === 0 || busy} onClick={() => setI(i - 1)}><Icon name="back" size={18} /> Previous</button>
            <button className="btn" disabled={busy} onClick={() => setI(i + 1)}>Skip <Icon name="chevron" size={18} /></button>
          </div>
          {next && <p className="muted small walk-next">Next: {next.partNumber || 'No part #'} · {locKey(next)}{locKey(next) !== locKey(part) ? ' (next shelf)' : ''}</p>}
        </>
      )}

      {list && !part && (
        <div className="empty">
          <Icon name="check" size={44} />
          <p>{list.length ? `Walk finished. ${added} photo${added === 1 ? '' : 's'} added${list.length - added ? `, ${list.length - added} skipped` : ''}.` : 'Every part here has a photo.'}</p>
          {list.length > 0 && <button className="btn" onClick={() => (added < list.length ? setPass(pass + 1) : back('/cleanup'))}>{added < list.length ? 'Go through skipped ones' : 'Done'}</button>}
        </div>
      )}
    </div>
  )
}
