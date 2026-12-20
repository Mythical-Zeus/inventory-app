import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { db, shelfKey, type Cage } from '../lib/db'
import { processPhoto } from '../lib/image'
import { BLOCKS_H, BLOCKS_W, comparePhotos, type Verdict } from '../lib/shelfCompare'
import { toast } from '../lib/toast'
import { Icon, useBlobUrl } from './Thumb'

const ago = (t: number) => {
  const d = Math.floor((Date.now() - t) / 86400000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? `${d} days ago` : new Date(t).toLocaleDateString()
}

/** One reference photo of a shelf: what it should look like. `compact` (while counting) hides the add button until asked. */
export function ShelfPhoto({ cage, loc, compact }: { cage: Cage; loc: string; compact?: boolean }) {
  const key = shelfKey(cage, loc)
  const photo = useLiveQuery(() => db.shelfPhotos.get(key), [key], null)
  const thumbUrl = useBlobUrl(photo?.thumb)
  const fullUrl = useBlobUrl(photo?.full)
  const [full, setFull] = useState(false)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [check, setCheck] = useState<{ verdict: Verdict; score: number; since: number; key: string; blocks: boolean[]; before: Blob; after: Blob }>()
  const [where, setWhere] = useState(false)
  const beforeUrl = useBlobUrl(where ? check?.before : undefined), afterUrl = useBlobUrl(where ? check?.after : undefined)

  const take = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      const old = await db.shelfPhotos.get(key)
      const { full, thumb } = await processPhoto(f)
      // With an older photo, say whether the shelf looks the same (a hint for counting, not a count).
      if (old) { try { setCheck({ ...(await comparePhotos(old.full, full)), since: old.at, key, before: old.full, after: full }); setWhere(false) } catch { setCheck(undefined) } }
      await db.shelfPhotos.put({ key, cage, loc: loc.trim(), full, thumb, at: Date.now() })
      toast(old ? 'Shelf photo replaced' : 'Shelf photo saved', old ? { label: 'Undo', run: () => db.shelfPhotos.put(old) } : undefined, 7000)
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    const old = await db.shelfPhotos.get(key)
    await db.shelfPhotos.delete(key)
    setFull(false)
    if (old) toast('Shelf photo deleted', { label: 'Undo', run: () => db.shelfPhotos.put(old) }, 7000)
  }

  const input = <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden aria-label="Shelf photo file" onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
  if (photo === null) return null

  if (!photo) {
    if (compact) return <>{input}<button className="link shelf-photo-add small" onClick={() => fileRef.current?.click()} disabled={busy}><Icon name="camera" size={16} /> {busy ? 'Saving…' : 'Add a shelf photo'}</button></>
    return (
      <button className="shelf-photo empty" onClick={() => fileRef.current?.click()} disabled={busy}>
        <Icon name="camera" size={22} />
        <div><strong>{busy ? 'Saving…' : 'Take a shelf photo'}</strong><span className="muted small block">Shown when you count this shelf, so you know what it should look like</span></div>
        {input}
      </button>
    )
  }

  const when = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  // Only for this shelf: Next/Previous keep this screen and change the shelf.
  const hint = check?.key === key && (
    <div className={`hint-bar shelf-check ${check.verdict}`} role="status">
      {check.verdict === 'same' ? <><strong>Looks the same as on {when(check.since)}.</strong> If nothing was taken or put back, the <strong>looks right</strong> button below counts the parts not counted yet as on record.</>
        : check.verdict === 'some' ? <><strong>Some changes since {when(check.since)}.</strong> Count the parts that look different; the rest may match.</>
          : <><strong>Looks different from {when(check.since)}.</strong> Count every part on this shelf.</>}
      <span className="muted small block">A rough photo check ({Math.round(Math.max(0, check.score) * 100)}% alike): light and angle change it too. Stand where the last photo was taken.</span>
      {check.verdict !== 'same' && check.blocks.some(Boolean) && <button className="link small" aria-expanded={where} onClick={() => setWhere(!where)}>{where ? 'Hide where' : 'Show where it changed'}</button>}
      {where && beforeUrl && afterUrl && (
        <div className="shelf-where" aria-label="Before and now, changes marked">
          <figure><img src={beforeUrl} alt="" /><figcaption>{when(check.since)}</figcaption></figure>
          <figure>
            <div className="shelf-where-pic">
              <img src={afterUrl} alt="" />
              {check.blocks.map((on, i) => on && <span key={i} className="shelf-where-box" style={{ left: `${(i % BLOCKS_W) * (100 / BLOCKS_W)}%`, top: `${Math.floor(i / BLOCKS_W) * (100 / BLOCKS_H)}%`, width: `${100 / BLOCKS_W}%`, height: `${100 / BLOCKS_H}%` }} />)}
            </div>
            <figcaption>Now: {check.blocks.filter(Boolean).length} area{check.blocks.filter(Boolean).length === 1 ? '' : 's'} changed</figcaption>
          </figure>
        </div>
      )}
    </div>
  )

  return (
    <>
      {compact && <button className="link shelf-photo-add small shelf-check-btn" onClick={() => fileRef.current?.click()} disabled={busy}><Icon name="camera" size={16} /> {busy ? 'Comparing…' : 'Has it changed? Take a photo'}</button>}
      {hint}
      <button className={`shelf-photo ${compact ? 'compact' : ''}`} onClick={() => setFull(true)} aria-label="View shelf photo">
        {thumbUrl && <img src={compact ? thumbUrl : fullUrl ?? thumbUrl} alt="" />}
        <span className="shelf-photo-cap"><Icon name="camera" size={14} /> Shelf photo · {ago(photo.at)}</span>
      </button>
      {input}
      {full && fullUrl && (
        <div className="gal-full" role="dialog" aria-modal="true" aria-label="Shelf photo">
          <img src={fullUrl} alt="" />
          <button className="icon-btn on-dark gal-close" onClick={() => setFull(false)} aria-label="Close"><Icon name="x" /></button>
          <div className="shelf-photo-bar">
            <button className="btn" onClick={() => { setFull(false); fileRef.current?.click() }} disabled={busy}><Icon name="camera" size={18} /> Retake</button>
            <button className="btn danger" onClick={remove}>Delete</button>
          </div>
        </div>
      )}
    </>
  )
}
