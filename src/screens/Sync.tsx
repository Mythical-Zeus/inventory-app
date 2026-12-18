import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Thumb'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { differing, readPcLog, resolve, syncState, useSync, type Conflict, type PcChange } from '../lib/sync'
import { toast } from '../lib/toast'
import type { CsvPart } from '../lib/transfer'
import type { Cage } from '../lib/db'

const LABEL: Partial<Record<keyof CsvPart, string>> = {
  partNumber: 'Part #', description: 'Description', manufacturer: 'Manufacturer', mfrPartNumber: 'Mfr part #', cage: 'Cage', location: 'Location',
  quantity: 'Quantity', uom: 'Unit', notes: 'Notes', whereUsed: 'Where used', vendor: 'Vendor', vendorPn: 'Vendor part #', leadTime: 'Lead time',
  altNumbers: 'Alt part #s', critical: 'Critical', specUrl: 'Spec link', obsolete: 'Obsolete', category: 'Category',
}
const WHY: Record<Conflict['why'], string> = {
  both: 'Changed on this phone and on the PC since the last sync.',
  excel: 'Changed on the PC, and it looks like Excel rewrote a value (a date or 1.2E+11 in place of a number).',
  gone: 'Deleted on the PC. Many (or all) were deleted at once, or a part with the same Part # was added back, so the app is asking first.',
  added: 'Added on the PC while others were deleted (were IDs changed or cleared on the PC?). The app is asking first.',
}

/** Parts changed in both places: both versions side by side, the user picks one of each. */
export function Sync() {
  const s = useSettings()
  const sync = useSync()
  const conflicts = useMemo(() => sync.conflicts ?? [], [sync.conflicts])
  const [pick, setPick] = useState<Record<string, 'phone' | 'drive'>>({})
  const [busy, setBusy] = useState(false)
  const show = (c: CsvPart | undefined, f: keyof CsvPart) => {
    if (!c) return ''
    const v = c[f]
    if (typeof v === 'boolean') return v ? 'Yes' : 'No'
    if (f === 'cage') return cageName(s, v as Cage)
    return String(v ?? '') || '—'
  }
  const all = (side: 'phone' | 'drive') => setPick(Object.fromEntries(conflicts.map((c) => [c.id, side])))
  const chosen = conflicts.filter((c) => pick[c.id]).length
  const apply = async () => {
    setBusy(true)
    try { await resolve(pick) } finally { setBusy(false) }
    // Something changed while picking (a new edit, or a newer CSV from the PC): the list is fresh, pick again.
    if (syncState().status === 'conflicts') { setPick({}); toast('Something changed while you were picking. Check the list again.'); return }
    go('/data', true)
  }

  if (sync.status !== 'conflicts' || !conflicts.length) return <FromPc />
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/data')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack"><h1>Pick which to keep</h1><span>{conflicts.length} part{conflicts.length === 1 ? '' : 's'} · phone or Drive</span></div>
      </header>
      <p className="muted small pad">Nothing syncs until you choose. The version you keep goes to both this phone and Drive.</p>
      <div className="row-btns pad">
        <button className="btn small" onClick={() => all('phone')}>All: this phone</button>
        <button className="btn small" onClick={() => all('drive')}>All: Drive (PC)</button>
      </div>
      <ul className="list stack-top conflict-list">
        {conflicts.map((c) => {
          const ref = c.phone ?? c.drive ?? c.base
          const fields = c.phone && c.drive ? differing(c.phone, c.drive) : []
          return (
            <li key={c.id} className="card conflict">
              <div className="conflict-head"><strong className="mono">{ref?.partNumber || ref?.description || c.id}</strong><span className="muted small">{ref?.partNumber ? ref.description : ''}</span></div>
              <p className="muted small">{WHY[c.why]}</p>
              <div className="conflict-grid">
                <span />
                <strong className="small">This phone</strong>
                <strong className="small">Drive (PC)</strong>
                {fields.length ? fields.map((f) => (
                  <div key={f} className="conflict-row">
                    <span className="muted small">{LABEL[f]}</span>
                    <span className={pick[c.id] === 'phone' ? 'kept' : ''}>{show(c.phone, f)}</span>
                    <span className={pick[c.id] === 'drive' ? 'kept' : ''}>{show(c.drive, f)}</span>
                  </div>
                )) : (
                  <div className="conflict-row">
                    <span className="muted small">Part</span>
                    <span className={pick[c.id] === 'phone' ? 'kept' : ''}>{c.phone ? 'Has it' : <em>{c.base ? 'Deleted' : 'Doesn’t have it'}</em>}</span>
                    <span className={pick[c.id] === 'drive' ? 'kept' : ''}>{c.drive ? 'Has it' : <em>{c.base ? 'Deleted' : 'Doesn’t have it'}</em>}</span>
                  </div>
                )}
              </div>
              <div className="seg conflict-pick">
                <button className={pick[c.id] === 'phone' ? 'on' : ''} onClick={() => setPick({ ...pick, [c.id]: 'phone' })}>Keep phone’s</button>
                <button className={pick[c.id] === 'drive' ? 'on' : ''} onClick={() => setPick({ ...pick, [c.id]: 'drive' })}>Keep Drive’s</button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="pad">
        <button className="btn primary wide" onClick={apply} disabled={busy || chosen < conflicts.length}>
          {busy ? 'Syncing…' : chosen < conflicts.length ? `Pick ${conflicts.length - chosen} more` : 'Apply and sync'}
        </button>
      </div>
    </div>
  )
}

const when = (t: number) => {
  const d = new Date(t), today = new Date()
  const day = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === new Date(today.getTime() - 864e5).toDateString() ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  return `${day} ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
}

/** No picks waiting: what recent syncs brought from the PC onto this phone. */
function FromPc() {
  const sync = useSync()
  const [log, setLog] = useState<PcChange[]>()
  useEffect(() => { readPcLog().then(setLog) }, [sync])
  const Row = ({ p, note, gone }: { p: { id: string; pn: string; desc: string }; note: string; gone?: boolean }) => (
    <li>
      <button className="row simple" disabled={gone} onClick={() => go('/part/' + p.id)}>
        <div className="row-main">
          <div className="row-title mono">{p.pn || p.desc || p.id}</div>
          <div className="row-sub">{p.pn ? p.desc + ' · ' : ''}{note}</div>
        </div>
        {!gone && <Icon name="chevron" />}
      </button>
    </li>
  )
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/data')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack"><h1>From the PC</h1><span>What Drive sync changed on this phone</span></div>
      </header>
      <p className="muted small pad">Nothing waiting for you to pick. Below: {log && log.length > 1 ? `the last ${log.length} syncs` : 'the last sync'} that brought changes from the CSV on Drive.</p>
      {log && !log.length && <div className="empty"><Icon name="check" size={40} /><p>No changes from the PC yet.</p><button className="btn" onClick={() => go('/data')}>Import &amp; export</button></div>}
      {log?.map((c) => (
        <section key={c.at} className="from-pc">
          <h2 className="section-title pad">{when(c.at)} · {[c.added.length && `${c.added.length} added`, c.changed.length && `${c.changed.length} changed`, c.removed.length && `${c.removed.length} removed`].filter(Boolean).join(', ')}</h2>
          <ul className="list">
            {c.added.map((p) => <Row key={'a' + p.id} p={p} note="Added" />)}
            {c.changed.map((p) => <Row key={'c' + p.id} p={p} note={p.fields.map((f) => LABEL[f] ?? f).join(', ')} />)}
            {c.removed.map((p) => <Row key={'r' + p.id} p={p} note="Removed" gone />)}
          </ul>
        </section>
      ))}
    </div>
  )
}
