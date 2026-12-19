import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/Thumb'
import { addPhoto, db, type Part } from '../lib/db'
import { fillFromPhoto } from '../lib/fillPhoto'
import { processPhoto } from '../lib/image'
import { matchPhoto } from '../lib/inbox'
import { back } from '../lib/router'
import { searchParts } from '../lib/search'
import { toast } from '../lib/toast'

interface Item { key: number; file: File; url: string; state: 'reading' | 'done' | 'failed'; options: Part[]; via?: string; pick?: string; skip?: boolean }

const name = (p: Part) => p.partNumber || p.mfrPartNumber || p.id

function Picker({ parts, onPick }: { parts: Part[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('')
  const hits = useMemo(() => (q.trim() ? searchParts(parts, q).slice(0, 6) : []), [parts, q])
  return (
    <div className="inbox-pick">
      <input type="search" placeholder="Find the part" aria-label="Find the part for this photo" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} />
      {hits.map((p) => (
        <button key={p.id} className="chip" onClick={() => onPick(p.id)}>{name(p)}<span className="muted"> {p.description}</span></button>
      ))}
    </div>
  )
}

/** Many photos at once: read each label, guess the part, then attach them all in one go. */
export function Inbox() {
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<number>()
  const seq = useRef(0)
  const partsRef = useRef<Part[]>([])
  partsRef.current = parts ?? []
  const itemsRef = useRef<Item[]>([])
  itemsRef.current = items
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url)), [])

  const patch = (key: number, x: Partial<Item>) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...x } : i)))

  async function addFiles(files: File[]) {
    const fresh: Item[] = files.map((file) => ({ key: ++seq.current, file, url: URL.createObjectURL(file), state: 'reading', options: [] }))
    setItems((all) => [...all, ...fresh])
    for (const it of fresh) {
      try {
        const r = await fillFromPhoto(it.file)
        const m = matchPhoto(partsRef.current, r)
        patch(it.key, { state: 'done', options: m.options, via: m.via, pick: m.best?.id })
      } catch {
        patch(it.key, { state: 'failed' })
      }
    }
  }

  const ready = items.filter((i) => i.pick && !i.skip)
  const reading = items.filter((i) => i.state === 'reading').length
  const byId = useMemo(() => new Map((parts ?? []).map((p) => [p.id, p])), [parts])

  async function attach() {
    setBusy(true)
    let n = 0
    for (const it of ready) {
      try {
        const { full, thumb } = await processPhoto(it.file)
        await addPhoto(it.pick!, full, thumb)
        URL.revokeObjectURL(it.url)
        n++
        setItems((all) => all.filter((i) => i.key !== it.key))
      } catch { /* left in the list to try again */ }
    }
    setBusy(false)
    toast(n === ready.length ? `${n} photo${n === 1 ? '' : 's'} attached` : `${n} of ${ready.length} attached; the rest are still here`)
  }

  return (
    <div className="screen inbox-screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Photo inbox</h1>
      </header>
      <p className="muted small">Pick a batch of label photos from your gallery. Each one is read on the phone and matched to a part; check the guesses, then attach them all.</p>
      <label className="btn wide primary">
        <Icon name="camera" size={18} /> Choose photos
        <input type="file" accept="image/*" multiple hidden aria-label="Choose photos" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void addFiles(f) }} />
      </label>
      {reading > 0 && <p className="muted small inbox-progress">Reading {items.length - reading + 1} of {items.length}…</p>}
      <ul className="list inbox-list">
        {items.map((it) => {
          const p = it.pick ? byId.get(it.pick) : undefined
          return (
            <li key={it.key} className={`inbox-item${it.skip ? ' skipped' : ''}`}>
              <img className="thumb thumb-sm" src={it.url} alt="" />
              <div className="row-main">
                {it.state === 'reading' ? <div className="row-sub">Reading label…</div>
                  : p ? <><div className="row-title truncate">{name(p)}</div><div className="row-sub truncate">{p.description}{it.via && it.pick === it.options[0]?.id ? ` · matched ${it.via}` : ''}</div></>
                    : <div className="row-sub">{it.state === 'failed' ? 'Couldn’t read this photo.' : 'No sure match.'} Pick the part.</div>}
                {it.state !== 'reading' && !it.skip && (
                  <div className="inbox-opts">
                    {it.options.filter((o) => o.id !== it.pick).slice(0, 3).map((o) => <button key={o.id} className="chip" onClick={() => patch(it.key, { pick: o.id })}>{name(o)}</button>)}
                    <button className="chip" onClick={() => setOpen(open === it.key ? undefined : it.key)}>{p ? 'Other part…' : 'Find part…'}</button>
                  </div>
                )}
                {open === it.key && parts && <Picker parts={parts} onPick={(id) => { patch(it.key, { pick: id }); setOpen(undefined) }} />}
              </div>
              <button className="btn small ghost" onClick={() => patch(it.key, { skip: !it.skip })}>{it.skip ? 'Undo' : 'Skip'}</button>
            </li>
          )
        })}
      </ul>
      {items.length > 0 && (
        <button className="btn wide primary inbox-attach" disabled={busy || reading > 0 || !ready.length} onClick={attach}>
          {busy ? 'Attaching…' : `Attach ${ready.length} photo${ready.length === 1 ? '' : 's'}`}
        </button>
      )}
      {items.length === 0 && <div className="empty"><Icon name="camera" size={40} /><p>No photos yet.</p><p className="muted small">Take label photos with the camera app as you walk the shelves, then choose them all here at once.</p></div>}
    </div>
  )
}
