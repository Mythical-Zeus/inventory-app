import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useMemo, useState } from 'react'
import { db, locKey, NO_LOCATION, withReason, type Cage, type Part } from '../lib/db'
import { enc, go } from '../lib/router'
import { searchParts } from '../lib/search'
import { cageName, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'
import { Icon, Thumb } from './Thumb'

/** "Found on the wrong shelf": a part that belongs somewhere else turned up here. Move it here, or log it to put back. */
export function FoundSheet({ cage, loc, onClose }: { cage: Cage; loc: string; onClose: () => void }) {
  const settings = useSettings()
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query)
  const [pick, setPick] = useState<Part>()
  const here = (p: Part) => p.cage === cage && locKey(p) === loc
  const shown = useMemo(() => (!parts || !q.trim() ? [] : searchParts(parts.filter((p) => !here(p)), q).slice(0, 40)), [parts, q])
  const where = (c: string, l: string) => `${cageName(settings, c as Cage)} · ${l === NO_LOCATION || !l.trim() ? 'no location' : l}`
  const hereText = where(cage, loc)

  const moveHere = async (p: Part) => {
    const before = { cage: p.cage, location: p.location, obsolete: p.obsolete }
    await withReason('Found on shelf', () => db.parts.update(p.id, { cage, location: loc === NO_LOCATION ? '' : loc, obsolete: false, updatedAt: Date.now() }))
    toast(`Moved here. Count it in the list.`, { label: 'Undo', run: () => withReason('Undone', () => db.parts.update(p.id, { ...before, updatedAt: Date.now() })).then(() => {}) }, 7000)
    onClose()
  }
  const putBack = async (p: Part) => {
    const now = Date.now()
    const name = p.partNumber || p.description || p.id
    const id = await db.todos.add({ text: `Put back ${name}: found in ${hereText}, belongs in ${where(p.cage, locKey(p))}`, done: false, partId: p.id, createdAt: now })
    const hid = await db.history.add({ partId: p.id, at: now, reason: 'Found on wrong shelf', changes: [{ field: 'Found at', from: '', to: hereText }] })
    toast('Added to To-do: put it back', { label: 'Undo', run: async () => { await db.todos.delete(id); await db.history.delete(hid) } }, 7000)
    onClose()
  }

  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Found a part here" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card picker">
        <h2>Found on {loc === NO_LOCATION ? 'this shelf' : loc}</h2>
        {!pick ? (
          <>
            <p className="muted small">Search for the part. If it's not in the app, add it.</p>
            <div className="search">
              <Icon name="search" size={20} />
              <input type="search" placeholder="Part #, description, maker…" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" spellCheck={false} autoFocus />
            </div>
            <ul className="list picker-list">
              {shown.map((p) => (
                <li key={p.id}>
                  <button className="row pick" onClick={() => setPick(p)}>
                    <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
                    <div className="row-main">
                      <div className="row-title">{p.partNumber || p.description}</div>
                      <div className="row-sub">{p.description || p.manufacturer || '—'}</div>
                      <div className="row-meta"><span>Belongs in {where(p.cage, locKey(p))}</span>{p.obsolete && <span className="tag">Obsolete</span>}</div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {q.trim() && parts && shown.length === 0 && <p className="muted">No match.</p>}
            <div className="row-btns picker-foot">
              <button className="btn" onClick={onClose}>Cancel</button>
              <button className="btn" onClick={() => go(`/new?cage=${cage}&loc=${enc(loc === NO_LOCATION ? '' : loc)}`)}><Icon name="plus" size={18} /> Not in the app</button>
            </div>
          </>
        ) : (
          <>
            <div className="found-part">
              <Thumb partId={pick.id} hasPhoto={pick.hasPhoto} />
              <div>
                <strong>{pick.partNumber || pick.description}</strong>
                <span className="muted small block">{pick.description}</span>
              </div>
            </div>
            <p>Belongs in <strong>{where(pick.cage, locKey(pick))}</strong>. Found in <strong>{hereText}</strong>.</p>
            <div className="found-actions">
              <button className="btn primary wide" onClick={() => moveHere(pick)}>It lives here now: move it</button>
              {locKey(pick) !== NO_LOCATION && <button className="btn wide" onClick={() => putBack(pick)}>Put it back later (adds a to-do)</button>}
              <button className="btn ghost wide" onClick={() => setPick(undefined)}>Pick a different part</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
