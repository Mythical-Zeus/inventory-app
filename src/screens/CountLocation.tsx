import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { heard, listen, voiceSupported } from '../lib/voice'
import { toast } from '../lib/toast'
import { Icon, Thumb } from '../components/Thumb'
import { byLocation, db, locKey, natural, NO_LOCATION, recordCount, undoCount, type CountEntry, type Part, isActive } from '../lib/db'
import { back, enc, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

export function CountLocation({ runId, loc }: { runId: string; loc: string }) {
  const settings = useSettings()
  const [voice, setVoice] = useState(() => sessionStorage.getItem('inv.voice') === '1' && voiceSupported())
  const [vState, setVState] = useState<'listening' | 'stopped' | 'denied' | 'error'>('stopped')
  const [lastHeard, setLastHeard] = useState('')
  const [skipped, setSkipped] = useState<string[]>([])
  const history = useRef<string[]>([])
  const data = useLiveQuery(async () => {
    const run = await db.runs.get(runId)
    if (!run) return { run: undefined }
    const [cageParts, counts] = await Promise.all([
      db.parts.where('cage').equals(run.cage).filter(isActive).toArray(),
      db.counts.where('runId').equals(runId).toArray(),
    ])
    const parts = cageParts.filter((p) => locKey(p) === loc).sort((a, b) => natural(a.partNumber, b.partNumber))
    const byPart = new Map(counts.map((c) => [c.partId, c]))
    const countedIds = new Set(byPart.keys())
    const locs = [...new Set(cageParts.map(locKey))].sort(byLocation)
    const after = locs.slice(locs.indexOf(loc) + 1)
    const nextLoc = after.find((l) => cageParts.some((p) => locKey(p) === l && !countedIds.has(p.id)))
    return { run, parts, byPart, nextLoc }
  }, [runId, loc])

  const parts0 = data?.run ? data.parts : undefined
  const current = parts0?.find((p) => !data!.byPart!.has(p.id) && !skipped.includes(p.id))
    ?? parts0?.find((p) => !data!.byPart!.has(p.id))
  const live = useRef({ current, data })
  live.current = { current, data }

  useEffect(() => {
    if (!voice) return
    sessionStorage.setItem('inv.voice', '1')
    const stop = listen((alts) => {
      const h = heard(alts)
      setLastHeard(alts[0] ?? '')
      const { current, data } = live.current
      if (!h || !data?.run) return
      if (h.kind === 'stop') { setVoice(false); return }
      if (h.kind === 'next') {
        if (data.nextLoc) go(`/count/${runId}/loc/${enc(data.nextLoc)}`, true)
        else { setVoice(false); go(`/count/${runId}`, true) }
        return
      }
      if (h.kind === 'undo') {
        const last = history.current.pop()
        if (last) { undoCount(runId, last); setSkipped((s) => s.filter((x) => x !== last)) }
        return
      }
      if (!current) return
      if (h.kind === 'skip') { setSkipped((s) => [...s.filter((x) => x !== current.id), current.id]); return }
      const n = h.kind === 'same' ? (data.byPart.get(current.id)?.expected ?? current.quantity) : h.n
      history.current.push(current.id)
      setSkipped((s) => s.filter((x) => x !== current.id))
      recordCount(runId, current, n)
      navigator.vibrate?.(n === current.quantity ? 30 : [30, 60, 30])
    }, setVState)
    return () => { stop(); setVState('stopped') }
  }, [voice, runId])

  useEffect(() => {
    if (!voice) sessionStorage.removeItem('inv.voice')
  }, [voice])

  useEffect(() => {
    if (voice && vState === 'denied') { toast('Microphone blocked. Allow it for this app in Chrome site settings.'); setVoice(false) }
    if (voice && vState === 'error') { toast('Voice stopped. Chrome needs a connection for speech on some phones.'); setVoice(false) }
  }, [vState, voice])

  useEffect(() => {
    if (voice && current) document.getElementById('cr-' + current.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [voice, current?.id])

  if (!data) return <div className="screen" />
  if (!data.run) return <div className="screen"><div className="empty"><p>Count not found.</p></div></div>

  const { run, parts, byPart, nextLoc } = data
  const done = parts.filter((p) => byPart.has(p.id)).length
  const finished = !!run.finishedAt

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back(`/count/${runId}`)} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1 className="truncate">{loc}</h1>
          <span>{cageName(settings, run.cage)} · {done} of {parts.length} counted</span>
        </div>
        {voiceSupported() && (
          <button className={`icon-btn ${voice ? 'mic-on' : ''}`} onClick={() => setVoice(!voice)} aria-label={voice ? 'Stop voice counting' : 'Count by voice'} aria-pressed={voice}>
            <Icon name="mic" />
          </button>
        )}
      </header>

      {voice && (
        <div className="voice-bar" role="status">
          <span className={`voice-dot ${vState === 'listening' ? 'on' : ''}`} />
          <div className="voice-text">
            <strong>{current ? `Say the count for ${current.partNumber || 'this part'}` : nextLoc ? 'Shelf done. Say “next”.' : 'All counted. Say “next” to finish.'}</strong>
            <span className="muted small block">{lastHeard ? `Heard: “${lastHeard}”` : '“same” = matches · “skip” · “undo” · “next” · “stop”'}</span>
          </div>
        </div>
      )}

      {finished && <div className="warn static">This count is finished. Changes here still update quantities.</div>}

      <ul className="list">
        {parts.map((p) => (
          <CountRow key={p.id} runId={runId} part={p} entry={byPart.get(p.id)} active={voice && current?.id === p.id} />
        ))}
      </ul>

      {parts.length === 0 && <div className="empty"><p>No parts here.</p></div>}

      <button
        className="btn ghost wide"
        onClick={() => go(`/new?cage=${run.cage}&loc=${enc(loc === NO_LOCATION ? '' : loc)}`)}
      >
        <Icon name="plus" size={18} /> Found a part not listed here
      </button>

      <div className="sticky-foot">
        {nextLoc ? (
          <button className="btn primary wide" onClick={() => go(`/count/${runId}/loc/${enc(nextLoc)}`, true)}>
            Next: {nextLoc} <Icon name="chevron" size={18} />
          </button>
        ) : (
          <button className="btn primary wide" onClick={() => go(`/count/${runId}`, true)}>Back to locations</button>
        )}
      </div>
    </div>
  )
}

function CountRow({ runId, part, entry, active }: { runId: string; part: Part; entry?: CountEntry; active?: boolean }) {
  const [value, setValue] = useState('')
  const [editing, setEditing] = useState(false)
  const expected = entry ? entry.expected : part.quantity

  const commit = async () => {
    const v = value.trim() === '' ? expected : Number(value)
    if (!Number.isFinite(v) || v < 0) return
    await recordCount(runId, part, v)
    setValue('')
    setEditing(false)
  }

  const counted = entry && !editing
  const diff = entry ? entry.counted - entry.expected : 0

  return (
    <li id={'cr-' + part.id} className={`count-row ${counted ? (diff === 0 ? 'match' : 'off') : ''} ${active ? 'voice-active' : ''}`}>
      <button className="count-info" onClick={() => go(`/part/${part.id}`)}>
        <Thumb partId={part.id} hasPhoto={part.hasPhoto} />
        <div className="row-main">
          <div className="row-title">{part.partNumber || <span className="muted">No part #</span>}</div>
          <div className="row-sub">{part.description || part.manufacturer || '—'}</div>
          <div className="row-meta">
            {counted ? (
              diff === 0 ? <span className="ok">✓ Matches {entry.expected} {part.uom}</span>
                : <span className="off-text">Was {entry.expected} → now {entry.counted} ({diff > 0 ? '+' : ''}{diff})</span>
            ) : (
              <span>Expected <strong className="exp">{expected}</strong> {part.uom}</span>
            )}
          </div>
        </div>
      </button>

      {counted ? (
        <div className="count-actions">
          <strong className="count-num">{entry.counted}</strong>
          <button className="icon-btn small" aria-label="Recount" onClick={() => { setEditing(true); setValue(String(entry.counted)) }}><Icon name="edit" size={18} /></button>
          <button className="icon-btn small" aria-label="Undo count" onClick={() => undoCount(runId, part.id)}><Icon name="undo" size={18} /></button>
        </div>
      ) : (
        <form className="count-entry" onSubmit={(e) => { e.preventDefault(); commit() }}>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            placeholder={String(expected)}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={`Counted quantity for ${part.partNumber}`}
            enterKeyHint="done"
          />
          <button type="submit" className="confirm" aria-label={value ? 'Save count' : `Confirm ${expected}`}>
            <Icon name="check" size={26} />
          </button>
        </form>
      )}
    </li>
  )
}
