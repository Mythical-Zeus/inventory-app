import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { db, isActive, locKey, natural, shelfKey, type Cage, type ShelfTag } from '../lib/db'
import { processPhoto } from '../lib/image'
import { BLOCKS_H, BLOCKS_W, checkThese, comparePhotos, type Verdict } from '../lib/shelfCompare'
import { go } from '../lib/router'
import { toast } from '../lib/toast'
import { Icon, useBlobUrl } from './Thumb'

const ago = (t: number) => {
  const d = Math.floor((Date.now() - t) / 86400000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? `${d} days ago` : new Date(t).toLocaleDateString()
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/** One reference photo of a shelf: what it should look like. `compact` (while counting) hides the add button until asked. */
export function ShelfPhoto({ cage, loc, compact }: { cage: Cage; loc: string; compact?: boolean }) {
  const key = shelfKey(cage, loc)
  const photo = useLiveQuery(() => db.shelfPhotos.get(key), [key], null)
  const thumbUrl = useBlobUrl(photo?.thumb)
  const fullUrl = useBlobUrl(photo?.full)
  const [full, setFull] = useState(false)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [check, setCheck] = useState<{ verdict: Verdict; score: number; since: number; key: string; blocks: boolean[]; dx: number; dy: number; before: Blob; after: Blob }>()
  const [where, setWhere] = useState(false)
  // Tagging: tap the photo, then pick which part sits there.
  const [tagging, setTagging] = useState(false)
  const [spot, setSpot] = useState<{ x: number; y: number }>()
  const here = useLiveQuery(async () => (await db.parts.where('cage').equals(cage).toArray())
    .filter((p) => isActive(p) && locKey(p) === (loc.trim() || locKey({ location: '' })))
    .sort((a, b) => natural(a.partNumber, b.partNumber)), [cage, loc])
  const pn = (id: string) => here?.find((p) => p.id === id)?.partNumber
  const setTags = async (tags: ShelfTag[], undo?: string) => {
    const before = (await db.shelfPhotos.get(key))?.tags
    await db.shelfPhotos.update(key, { tags })
    if (undo) toast(undo, { label: 'Undo', run: () => { void db.shelfPhotos.update(key, { tags: before }) } }, 6000)
  }
  const tapPhoto = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!tagging) return
    const r = e.currentTarget.getBoundingClientRect()
    setSpot({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) })
  }
  const tagPart = (partId: string) => {
    if (!spot || !photo) return
    // One tag per part: tagging it again moves it.
    void setTags([...(photo.tags ?? []).filter((t) => t.partId !== partId), { partId, ...spot }])
    setSpot(undefined)
  }
  const beforeUrl = useBlobUrl(where ? check?.before : undefined), afterUrl = useBlobUrl(where ? check?.after : undefined)

  const take = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      const old = await db.shelfPhotos.get(key)
      const { full, thumb } = await processPhoto(f)
      // With an older photo, say whether the shelf looks the same (a hint for counting, not a count).
      let dx = 0, dy = 0
      if (old) { try { const cmp = await comparePhotos(old.full, full); ({ dx, dy } = cmp); setCheck({ ...cmp, since: old.at, key, before: old.full, after: full }); setWhere(false) } catch { setCheck(undefined) } }
      await db.shelfPhotos.put({ key, cage, loc: loc.trim(), full, thumb, at: Date.now(), ...(old?.tags ? { tags: old.tags.map((t) => ({ ...t, x: clamp01(t.x + dx), y: clamp01(t.y + dy) })) } : {}) })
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
  // Tagged parts sitting where the photo changed (named whatever the overall verdict).
  const these = check?.key === key ? checkThese(photo.tags?.map((t) => ({ ...t, x: t.x - check.dx, y: t.y - check.dy })), check.blocks).filter((id) => pn(id)) : []
  const hint = check?.key === key && (
    <div className={`hint-bar shelf-check ${check.verdict}`} role="status">
      {check.verdict === 'same' && these.length ? <><strong>Mostly the same as on {when(check.since)}, but something changed where a tagged part sits.</strong></>
        : check.verdict === 'same' ? <><strong>Looks the same as on {when(check.since)}.</strong> If nothing was taken or put back, the <strong>looks right</strong> button below counts the parts not counted yet as on record.</>
        : check.verdict === 'some' ? <><strong>Some changes since {when(check.since)}.</strong> Count the parts that look different; the rest may match.</>
          : <><strong>Looks different from {when(check.since)}.</strong> Count every part on this shelf.</>}
      <span className="muted small block">A rough photo check ({Math.round(Math.max(0, check.score) * 100)}% alike): light and angle change it too. Stand where the last photo was taken.</span>
      {these.length > 0 && (
        <span className="check-these">Check these: {these.map((id, i) => <span key={id}>{i > 0 && ', '}<button className="link inline" onClick={() => go(`/part/${id}`)}>{pn(id)}</button></span>)}</span>
      )}
      {check.blocks.some(Boolean) && (check.verdict !== 'same' || these.length > 0) && <button className="link small" aria-expanded={where} onClick={() => setWhere(!where)}>{where ? 'Hide where' : 'Show where it changed'}</button>}
      {where && beforeUrl && afterUrl && (
        <div className="shelf-where" aria-label="Before and now, changes marked">
          <figure><img src={beforeUrl} alt="" /><figcaption>{when(check.since)}</figcaption></figure>
          <figure>
            <div className="shelf-where-pic">
              <img src={afterUrl} alt="" />
              {check.blocks.map((on, i) => on && <span key={i} className="shelf-where-box" style={{ left: `${(i % BLOCKS_W) * (100 / BLOCKS_W) + check.dx * 100}%`, top: `${Math.floor(i / BLOCKS_W) * (100 / BLOCKS_H) + check.dy * 100}%`, width: `${100 / BLOCKS_W}%`, height: `${100 / BLOCKS_H}%` }} />)}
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
          <div className={`shelf-tag-pic ${tagging ? 'tagging' : ''}`}>
            <img src={fullUrl} alt="" onClick={tapPhoto} />
            {photo.tags?.map((t) => pn(t.partId) && (
              <button key={t.partId} className="shelf-tag" style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }} aria-label={tagging ? `Remove tag ${pn(t.partId)}` : `Open ${pn(t.partId)}`}
                onClick={() => (tagging ? void setTags(photo.tags!.filter((x) => x.partId !== t.partId), `Tag ${pn(t.partId)} removed`) : (setFull(false), go(`/part/${t.partId}`)))}>{pn(t.partId)}</button>
            ))}
            {spot && <span className="shelf-tag spot" style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }} aria-hidden="true" />}
          </div>
          <button className="icon-btn on-dark gal-close" onClick={() => { setFull(false); setTagging(false); setSpot(undefined) }} aria-label="Close"><Icon name="x" /></button>
          {tagging && (
            <div className="shelf-tag-sheet" role="region" aria-label="Tag parts">
              {spot ? <>
                <strong>Which part is there?</strong>
                <div className="chips">
                  {here?.map((p) => <button key={p.id} className="chip" onClick={() => tagPart(p.id)}>{p.partNumber}</button>)}
                  <button className="chip" onClick={() => setSpot(undefined)}>Cancel</button>
                </div>
              </> : <span>Tap where a part sits. Tap a tag to remove it. When a later photo shows a change there, the app names the part.</span>}
              <button className="btn primary" onClick={() => { setTagging(false); setSpot(undefined) }}>Done</button>
            </div>
          )}
          {!tagging && <div className="shelf-photo-bar">
            {!!here?.length && <button className="btn" onClick={() => setTagging(true)}><Icon name="tag" size={18} /> Tag parts{photo.tags?.length ? ` (${photo.tags.length})` : ''}</button>}
            <button className="btn" onClick={() => { setFull(false); fileRef.current?.click() }} disabled={busy}><Icon name="camera" size={18} /> Retake</button>
            <button className="btn danger" onClick={remove}>Delete</button>
          </div>}
        </div>
      )}
    </>
  )
}
