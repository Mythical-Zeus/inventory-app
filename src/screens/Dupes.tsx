import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, mergeParts, restoreSnapshot, type Part } from '../lib/db'
import { dismissGroup, duplicateGroups, photoGroups, type DupeGroup } from '../lib/dupes'
import { indexPhotos, lookAlikePairs, type LookAlike } from '../lib/embed'

/**
 * Two main photos this alike (whole and centre) are worth a look. Calibrated on test photos: near-identical shots
 * score 0.85+, different parts up to ~0.80. The looser setting finds more, with false alarms.
 */
const LOOK_ALIKE = 0.84
const LOOSE = 0.75
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'

export function Dupes() {
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [, bump] = useState(0)
  const groups = parts ? duplicateGroups(parts) : undefined
  const [pairs, setPairs] = useState<LookAlike[]>()
  const [phase, setPhase] = useState<{ what: string; done: number; total: number }>()
  const [err, setErr] = useState('')
  const stopped = useRef(false)
  useEffect(() => () => { stopped.current = true }, [])
  const withPhotos = parts?.filter((p) => p.hasPhoto).length ?? 0
  const photo = pairs && parts && groups ? photoGroups(pairs, parts, groups) : undefined

  const [loose, setLoose] = useState(false)
  const compare = async (min = LOOK_ALIKE) => {
    setErr('')
    try {
      setPhase({ what: 'Getting the photo engine (first time: about 19 MB)', done: 0, total: 0 })
      await indexPhotos((done, total) => setPhase({ what: 'Reading photos', done, total }), () => stopped.current)
      const found = await lookAlikePairs(min, (done, total) => setPhase({ what: 'Comparing', done, total }), () => stopped.current)
      setPairs(found)
    } catch {
      setErr('Couldn’t load the photo engine. Connect to Wi-Fi once and try again.')
    } finally {
      setPhase(undefined)
    }
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/cleanup')} aria-label="Back"><Icon name="back" /></button>
        <h1>Possible duplicates</h1>
      </header>
      <p className="muted small intro">Same part number, mfr number or cross-reference. The same part can rightly sit in two places. Only merge if it's really one stock that was entered twice.</p>
      {groups?.map((g) => <Group key={g.parts.map((p) => p.id).join()} g={g} onDismiss={() => bump((n) => n + 1)} />)}
      {groups && groups.length === 0 && <div className="empty"><p>No duplicates found by number.</p><p className="muted small">The same part entered under two numbers won’t show here: try <strong>Compare photos</strong>.</p></div>}

      <h2 className="section-title">Look alike in photos</h2>
      {!pairs && !phase && (
        <div className="card">
          <p className="small">Finds parts entered twice under different numbers by comparing their photos ({withPhotos.toLocaleString()} with a photo). Runs on the phone{withPhotos > 1500 ? '; with this many photos it can take a few minutes' : ''}.</p>
          <p className="muted small">Best at catching the same part photographed twice the same way. It can't tell sizes apart, so look-alikes are only a hint.</p>
          <button className="btn primary wide" onClick={() => compare()} disabled={withPhotos < 2}>Compare photos</button>
          {err && <p className="off-text small">{err}</p>}
        </div>
      )}
      {phase && (
        <div className="card" role="status">
          <p className="small">{phase.what}{phase.total ? ` · ${phase.done.toLocaleString()} of ${phase.total.toLocaleString()}` : '…'}</p>
          <div className="progress"><div style={{ width: `${phase.total ? Math.round((phase.done / phase.total) * 100) : 5}%` }} /></div>
        </div>
      )}
      {photo?.map((g) => <Group key={'p' + g.parts.map((p) => p.id).join()} g={g} onDismiss={() => bump((n) => n + 1)} />)}
      {photo && photo.length === 0 && <div className="empty"><p>No look-alike photos.</p><p className="muted small">Similar parts photographed the same way can still be different sizes: always check the numbers.</p></div>}
      {pairs && !phase && !loose && <button className="btn ghost wide" onClick={() => { setLoose(true); compare(LOOSE) }}>Show weaker matches (more false alarms)</button>}
    </div>
  )
}

function Group({ g, onDismiss }: { g: DupeGroup; onDismiss: () => void }) {
  const settings = useSettings()
  const [keep, setKeep] = useState(() => [...g.parts].sort((a, b) => fill(b) - fill(a) || a.createdAt - b.createdAt)[0].id)
  const [busy, setBusy] = useState(false)
  const total = g.parts.reduce((n, p) => n + p.quantity, 0)

  const merge = async () => {
    setBusy(true)
    const others = g.parts.map((p) => p.id).filter((id) => id !== keep)
    const snap = await mergeParts(keep, others)
    toast(`Merged ${g.parts.length} into one`, { label: 'Undo', run: () => restoreSnapshot(snap, [keep]) }, 8000)
  }

  return (
    <section className="card dupe-group">
      <div className="dupe-head">
        <strong className="mono">{g.reason}</strong>
        <span className="muted small">{g.parts.length} entries · total {total}</span>
      </div>
      <ul className="list">
        {g.parts.map((p) => (
          <li key={p.id}>
            <div className={`row dupe-row ${keep === p.id ? 'picked' : ''}`}>
              <button className="radio" onClick={() => setKeep(p.id)} aria-label="Keep this one" aria-pressed={keep === p.id}><span /></button>
              <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
              <button className="row-main left" onClick={() => go(`/part/${p.id}`)}>
                <div className="row-title">{p.partNumber || p.description}</div>
                <div className="row-sub">{p.description || p.manufacturer || '—'}</div>
                <div className="row-meta"><span className="tag">{cageName(settings, p.cage)}</span><span>{p.location || 'no location'}</span></div>
              </button>
              <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
            </div>
          </li>
        ))}
      </ul>
      {g.reason.startsWith('Photos') && <p className="off-text small">Look-alike parts can be different sizes. Check the labels before merging.</p>}
      <p className="muted small">Merging keeps the selected entry and its location, adds the quantities ({total}), fills in its blank fields from the others, and moves count history.</p>
      <div className="row-btns">
        <button className="btn ghost" onClick={() => { dismissGroup(g.parts.map((p) => p.id)); onDismiss() }}>Not duplicates</button>
        <button className="btn primary" onClick={merge} disabled={busy}>Merge</button>
      </div>
    </section>
  )
}

/** Default keeper: the entry with a location first, then the most filled-in one. */
function fill(p: Part): number {
  const f = [p.description, p.manufacturer, p.mfrPartNumber, p.vendor, p.whereUsed, p.notes, p.altNumbers].filter((x) => x && x.trim()).length
  return (p.location.trim() ? 100 : 0) + (p.hasPhoto ? 10 : 0) + f
}
