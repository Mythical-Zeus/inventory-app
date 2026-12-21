import { ping } from '../lib/feedback'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { heard, listen, speak, speechSupported, spokenPn, stopSpeaking, voiceSupported } from '../lib/voice'
import { toast } from '../lib/toast'
import { Icon, Thumb } from '../components/Thumb'
import { BoxSheet } from '../components/BoxSheet'
import { WeighSheet } from '../components/WeighSheet'
import { FoundSheet } from '../components/FoundSheet'
import { ShelfPhoto } from '../components/ShelfPhoto'
import { byLocation, db, locKey, NO_LOCATION, natural, recordCount, tidyNum, undoCount, type CountEntry, type Part, isActive } from '../lib/db'
import { back, enc, go } from '../lib/router'
import { cageName, needsRecount, useSettings } from '../lib/settings'
import { useWakeLock } from '../lib/useWakeLock'

export function CountLocation({ runId, loc }: { runId: string; loc: string }) {
  useWakeLock()
  const settings = useSettings()
  const [voice, setVoice] = useState(() => sessionStorage.getItem('inv.voice') === '1' && voiceSupported())
  const [vState, setVState] = useState<'listening' | 'stopped' | 'denied' | 'error'>('stopped')
  const [lastHeard, setLastHeard] = useState('')
  // Hands-free: the phone reads each part out, so eyes stay on the shelf.
  const [talk, setTalk] = useState(() => localStorage.getItem('inv.voiceSpeak') !== '0' && speechSupported())
  useEffect(() => { localStorage.setItem('inv.voiceSpeak', talk ? '1' : '0'); if (!talk) stopSpeaking() }, [talk])
  // Opened from a count card: Chrome won't speak until a tap, so a big Start comes first.
  const [card, setCard] = useState(() => sessionStorage.getItem('inv.voiceCard') === '1')
  const [skipped, setSkipped] = useState<string[]>([])
  const history = useRef<string[]>([])
  // Parts whose first count was off: the first number, waiting for a second count.
  const [recheck, setRecheck] = useState<Record<string, number>>({})
  const blind = settings.blindCount
  const [found, setFound] = useState(false)
  const [weighMode, setWeighMode] = useState(() => sessionStorage.getItem('inv.weigh') === '1')
  useEffect(() => { if (weighMode) sessionStorage.setItem('inv.weigh', '1'); else sessionStorage.removeItem('inv.weigh') }, [weighMode])
  const [boxPref, setBoxMode] = useState(() => sessionStorage.getItem('inv.boxes') === '1')
  // Glove mode has the box button on every row (rows wrap anyway), so no box mode there: the header has no room for it.
  const boxMode = boxPref && !settings.glove
  useEffect(() => { if (boxPref) sessionStorage.setItem('inv.boxes', '1'); else sessionStorage.removeItem('inv.boxes') }, [boxPref])

  const submit = async (part: Part, n: number): Promise<'saved' | 'recount'> => {
    const entry = live.current.data?.byPart?.get(part.id)
    const expected = entry ? entry.expected : part.quantity
    if (!entry && !(part.id in recheck) && needsRecount(settings, expected, n)) {
      setRecheck((r) => ({ ...r, [part.id]: n }))
      ping('warn')
      return 'recount'
    }
    setRecheck(({ [part.id]: _, ...r }) => r)
    await recordCount(runId, part, n)
    ping(n === expected ? 'ok' : 'warn')
    return 'saved'
  }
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
  const live = useRef({ current, data, submit: (async () => 'saved') as (p: Part, n: number) => Promise<'saved' | 'recount'>, blind: false, talk: false })
  live.current = { current, data, submit: (p, n) => submit(p, n), blind: settings.blindCount, talk }

  useEffect(() => {
    if (!voice) return
    sessionStorage.setItem('inv.voice', '1')
    if (card) return // the microphone waits for Start too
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
      if (h.kind === 'same' && live.current.blind) { setLastHeard('!Blind count: say the number'); return }
      const n = h.kind === 'same' ? (data.byPart.get(current.id)?.expected ?? current.quantity) : h.n
      live.current.submit(current, n).then((r) => {
        if (r === 'recount') { setLastHeard(`!Heard “${alts[0]}”: doesn't match. Count again.`); if (live.current.talk) speak('That’s off. Count again.'); return }
        history.current.push(current.id)
        setSkipped((s) => s.filter((x) => x !== current.id))
        navigator.vibrate?.(live.current.blind || n === current.quantity ? 30 : [30, 60, 30])
      })
    }, setVState)
    return () => { stop(); setVState('stopped') }
  }, [voice, runId, card])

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

  // Say the part to count next (what it is first: that's what you look for on the shelf), or that the shelf is done.
  const shelfDone = !!data?.run && !current
  const prompt = () => {
    if (!data?.run) return
    if (current) speak(`${current.description ? current.description.split(',').slice(0, 2).map((w) => w.trim()).join(', ') : ''}. ${spokenPn(current.partNumber)}`.replace(/^\. /, ''))
    else speak(data.nextLoc ? 'Shelf done. Say next.' : 'All counted.')
  }
  useEffect(() => {
    if (!voice || !talk || card) return
    prompt()
  }, [voice, talk, current?.id, shelfDone, card]) // eslint-disable-line react-hooks/exhaustive-deps
  // Left (or voice stopped) without tapping Start: the next voice count isn't from a card.
  useEffect(() => () => sessionStorage.removeItem('inv.voiceCard'), [])
  useEffect(() => { if (!voice) { sessionStorage.removeItem('inv.voiceCard'); setCard(false) } }, [voice])
  const startCard = () => { sessionStorage.removeItem('inv.voiceCard'); setCard(false) }
  useEffect(() => () => stopSpeaking(), [])
  useEffect(() => { if (!voice) stopSpeaking() }, [voice])

  if (!data) return <div className="screen" />
  if (!data.run) return <div className="screen"><div className="empty"><p>Count not found.</p></div></div>

  const { run, parts, byPart, nextLoc } = data
  const done = parts.filter((p) => byPart.has(p.id)).length
  const finished = !!run.finishedAt
  // Parts on this shelf not counted yet: "Rest looks right" counts them as on record in one tap.
  const left = parts.filter((p) => !byPart.has(p.id))

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back(`/count/${runId}`)} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack">
          <h1 className="truncate">{loc}</h1>
          <span className="truncate">{cageName(settings, run.cage)} · {done}/{parts.length}</span>
        </div>
        {!settings.glove && (
          <button className={`icon-btn ${boxMode ? 'mic-on' : ''}`} onClick={() => { setBoxMode(!boxMode); setWeighMode(false) }} aria-label={boxMode ? 'Stop counting by the box' : 'Count by the box or reel'} aria-pressed={boxMode}>
            <Icon name="box" />
          </button>
        )}
        <button className={`icon-btn ${weighMode ? 'mic-on' : ''}`} onClick={() => { setWeighMode(!weighMode); setBoxMode(false) }} aria-label={weighMode ? 'Stop counting by weight' : 'Count by weight'} aria-pressed={weighMode}>
          <Icon name="scale" />
        </button>
        {voiceSupported() && (
          <button className={`icon-btn ${voice ? 'mic-on' : ''}`} onClick={() => setVoice(!voice)} aria-label={voice ? 'Stop voice counting' : 'Count by voice'} aria-pressed={voice}>
            <Icon name="mic" />
          </button>
        )}
      </header>
      {parts.length > 0 && (
        <div className="progress shelf-progress" role="progressbar" aria-label="Counted on this shelf" aria-valuemin={0} aria-valuemax={parts.length} aria-valuenow={done}>
          <div style={{ width: `${(done / parts.length) * 100}%` }} />
        </div>
      )}

      {voice && card && (
        <button className="btn primary wide card-start" onClick={startCard}><Icon name="mic" size={22} /> Start counting {loc}</button>
      )}
      {voice && (
        <div className="voice-bar" role="status">
          <span className={`voice-dot ${vState === 'listening' ? 'on' : ''}`} />
          {speechSupported() && <button className={`icon-btn small ${talk ? 'mic-on' : ''}`} onClick={() => setTalk(!talk)} aria-pressed={talk} aria-label={talk ? 'Stop reading parts aloud' : 'Read parts aloud'}><Icon name="speaker" size={20} /></button>}
          <div className="voice-text">
            <strong>{current ? `Say the count for ${current.partNumber || 'this part'}` : nextLoc ? 'Shelf done. Say “next”.' : 'All counted. Say “next” to finish.'}</strong>
            <span className="muted small block">{lastHeard ? (lastHeard.startsWith('!') ? lastHeard.slice(1) : `Heard: “${lastHeard}”`) : '“same” = matches · “skip” · “undo” · “next” · “stop”'}</span>
          </div>
        </div>
      )}

      {boxMode && <div className="hint-bar">Box mode: tap <strong>Boxes</strong> on a part to count full boxes plus loose, or a reel by its size. Box sizes are kept for next time. Tap the box at the top to type counts again.</div>}
      {weighMode && <div className="hint-bar">Weigh mode: tap <strong>Weigh</strong> on a part. The weight of one piece is kept for next time. Tap the scale at the top to type counts again.</div>}

      {loc !== NO_LOCATION && <ShelfPhoto cage={run.cage} loc={loc} compact />}

      {finished && <div className="warn static">This count is finished. Changes here still update quantities.</div>}

      <ul className="list">
        {parts.map((p) => (
          <CountRow key={p.id} runId={runId} part={p} entry={byPart.get(p.id)} active={voice && current?.id === p.id} blind={blind} first={recheck[p.id]} onSubmit={submit} weighMode={weighMode} boxMode={boxMode} glove={settings.glove} />
        ))}
      </ul>

      {parts.length === 0 && <div className="empty"><p>No parts on this shelf in {cageName(settings, run.cage)}.</p><p className="muted small">Part sitting here anyway? Tap <strong>Found an unlisted part</strong> below to count it or add it.</p></div>}

      {!blind && !finished && left.length > 0 && (
        <button className="btn wide looks-right" onClick={async () => {
          const these = left
          for (const p of these) await recordCount(runId, p, p.quantity)
          toast(`${these.length} counted as on record`, { label: 'Undo', run: async () => { for (const p of these) await undoCount(runId, p.id) } }, 8000)
        }}>
          <Icon name="check" size={18} /> {left.length === parts.length ? 'Whole shelf looks right' : `Rest looks right (${left.length})`}
        </button>
      )}
      <button className="btn ghost wide" onClick={() => setFound(true)}>
        <Icon name="plus" size={18} /> Found an unlisted part
      </button>
      {found && <FoundSheet cage={run.cage} loc={loc} onClose={() => setFound(false)} />}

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

function CountRow({ runId, part, entry, active, blind, first, onSubmit, weighMode, boxMode, glove }: {
  runId: string; part: Part; entry?: CountEntry; active?: boolean; blind: boolean; first?: number; weighMode: boolean; boxMode: boolean; glove: boolean
  onSubmit: (p: Part, n: number) => Promise<'saved' | 'recount'>
}) {
  const [value, setValue] = useState('')
  const [editing, setEditing] = useState(false)
  const [weigh, setWeigh] = useState(false)
  const [boxes, setBoxes] = useState(false)
  const expected = entry ? entry.expected : part.quantity

  const commit = async () => {
    if (value.trim() === '' && (blind || first !== undefined)) return
    const v = value.trim() === '' ? expected : Number(value)
    if (!Number.isFinite(v) || v < 0) return
    const r = await onSubmit(part, v)
    setValue('')
    if (r === 'saved') setEditing(false)
  }

  const counted = entry && !editing
  const diff = entry ? tidyNum(entry.counted - entry.expected) : 0

  return (
    <li id={'cr-' + part.id} className={`count-row ${counted ? (diff === 0 ? 'match' : 'off') : first !== undefined ? 'recheck' : ''} ${active ? 'voice-active' : ''}`}>
      <button className="count-info" onClick={() => go(`/part/${part.id}`)}>
        <Thumb partId={part.id} hasPhoto={part.hasPhoto} />
        <div className="row-main">
          <div className="row-title">{part.partNumber || <span className="muted">No part #</span>}</div>
          <div className="row-sub row-desc">{part.description || part.manufacturer || '—'}</div>
          <div className="row-meta">
            {counted ? (
              diff === 0 ? <span className="ok">✓ Matches {entry.expected} {part.uom}</span>
                : <span className="off-text">Was {entry.expected} → now {entry.counted} ({diff > 0 ? '+' : ''}{diff})</span>
            ) : first !== undefined ? (
              <span className="off-text recount-msg">
                {blind ? `You counted ${first}. That doesn't match the record. Count again.` : `You counted ${first}, expected ${expected}. Count again.`}
              </span>
            ) : blind ? (
              <span className="muted">Not counted yet</span>
            ) : (
              <span>Expected <strong className="exp">{expected}</strong> {part.uom}</span>
            )}
          </div>
        </div>
      </button>

      {counted ? (
        <div className="count-actions">
          <strong className="count-num">{entry.counted}</strong>
          <button className="icon-btn small" aria-label={`Recount ${part.partNumber || part.description}`} onClick={() => { setEditing(true); setValue(String(entry.counted)) }}><Icon name="edit" size={18} /></button>
          <button className="icon-btn small" aria-label={`Undo count of ${part.partNumber || part.description}`} onClick={() => undoCount(runId, part.id)}><Icon name="undo" size={18} /></button>
        </div>
      ) : boxMode ? (
        <div className="count-entry">
          <button type="button" className="weigh-wide" aria-label={`Count ${part.partNumber || 'this part'} by the box or reel`} onClick={() => setBoxes(true)}>
            <Icon name="box" size={22} /> Boxes
          </button>
        </div>
      ) : weighMode ? (
        <div className="count-entry">
          <button type="button" className="weigh-wide" aria-label={`Count ${part.partNumber} by weight`} onClick={() => setWeigh(true)}>
            <Icon name="scale" size={22} /> Weigh
          </button>
        </div>
      ) : (
        <form className="count-entry" onSubmit={(e) => { e.preventDefault(); commit() }}>
          {!!(part.packSize || part.reel || glove) && <button type="button" className="box-btn" onClick={() => setBoxes(true)} aria-label={`Count ${part.partNumber || 'this part'} by the box or from a photo`}><Icon name="box" size={22} /></button>}
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            placeholder={blind || first !== undefined ? 'Qty' : String(expected)}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={`Counted quantity for ${part.partNumber || part.description}`}
            enterKeyHint="done"
          />
          <button type="submit" className="confirm" disabled={!value && (blind || first !== undefined)} aria-label={`${value ? 'Save count' : blind ? 'Enter a count' : `Confirm ${expected}`} for ${part.partNumber || part.description}`}>
            <Icon name="check" size={26} />
          </button>
        </form>
      )}
      {boxes && <BoxSheet part={part} onClose={() => setBoxes(false)} onCount={async (n) => { setBoxes(false); const r = await onSubmit(part, n); if (r === 'saved') setEditing(false) }} />}
      {weigh && <WeighSheet part={part} onClose={() => setWeigh(false)} onCount={async (n) => { setWeigh(false); const r = await onSubmit(part, n); if (r === 'saved') setEditing(false) }} />}
    </li>
  )
}
