import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useMemo, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { compareParts } from '../lib/compare'
import { db } from '../lib/db'
import { back, enc, go } from '../lib/router'
import { searchParts } from '../lib/search'
import { cageName, useSettings } from '../lib/settings'

/** Two parts side by side, differences marked: can one stand in for the other? */
export function Compare({ a, b }: { a?: string; b?: string }) {
  const settings = useSettings()
  const pa = useLiveQuery(() => (a ? db.parts.get(a) : undefined), [a], null)
  const pb = useLiveQuery(() => (b ? db.parts.get(b) : undefined), [b], null)
  const [onlyDiff, setOnlyDiff] = useState(false)
  const result = useMemo(() => (pa && pb ? compareParts(pa, pb, (c) => cageName(settings, c)) : undefined), [pa, pb, settings])

  if (pa === null || (b && pb === null)) return <div className="screen" />
  if (!pa) return <div className="screen"><div className="empty"><p>Part not found.</p><button className="btn" onClick={() => go('/parts', true)}>Parts</button></div></div>
  if (!pb) return <PickOther a={pa.id} label={pa.partNumber || pa.description} />

  const rows = result!.rows.filter((r) => !onlyDiff || !r.same)
  const diffs = result!.rows.filter((r) => !r.same).length
  return (
    <div className="screen compare">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back(`/part/${pa.id}`)} aria-label="Back"><Icon name="back" /></button>
        <h1>Compare</h1>
        <button className="link" onClick={() => go(`/compare?a=${enc(pb.id)}&b=${enc(pa.id)}`, true)}>Swap</button>
      </header>
      <div className="cmp-heads">
        {[pa, pb].map((p) => (
          <button key={p.id} className="cmp-head" onClick={() => go(`/part/${p.id}`)}>
            <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
            <strong className="truncate">{p.partNumber || p.id}</strong>
            <span className="muted small cmp-desc">{p.description}</span>
          </button>
        ))}
      </div>
      {result!.verdict.length > 0 && <div className="cmp-verdict">{result!.verdict.map((v) => <p key={v}>{v}</p>)}</div>}
      <div className="cmp-bar">
        <span className="muted small">{diffs ? `${diffs} difference${diffs === 1 ? '' : 's'} marked` : 'No differences'}</span>
        <label className="check-line small"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Only differences</label>
      </div>
      <table className="cmp-table">
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className={r.same ? '' : 'diff'}>
              <th scope="row">{r.label}</th>
              <td>{r.a || <span className="muted">—</span>}</td>
              <td>{r.b || <span className="muted">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn wide" onClick={() => go(`/compare?a=${enc(pa.id)}`, true)}>Compare with another part</button>
    </div>
  )
}

function PickOther({ a, label }: { a: string; label: string }) {
  const parts = useLiveQuery(() => db.parts.toArray(), [])
  const [q, setQ] = useState('')
  const dq = useDeferredValue(q)
  const hits = useMemo(() => (parts && dq.trim() ? searchParts(parts, dq).filter((p) => p.id !== a).slice(0, 30) : []), [parts, dq, a])
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back(`/part/${a}`)} aria-label="Back"><Icon name="back" /></button>
        <h1>Compare with…</h1>
      </header>
      <p className="muted small">Pick the part to put beside {label}.</p>
      <div className="search">
        <Icon name="search" size={20} />
        <input type="search" autoFocus placeholder="Find the other part" aria-label="Find the other part" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} />
      </div>
      <ul className="list calm">
        {hits.map((p) => (
          <li key={p.id}><button className="row" onClick={() => go(`/compare?a=${enc(a)}&b=${enc(p.id)}`, true)}>
            <div className="row-main"><div className="row-title">{p.partNumber || p.id}</div><div className="row-sub">{p.description}</div></div>
            <Icon name="columns" />
          </button></li>
        ))}
      </ul>
      {dq.trim() && parts && hits.length === 0 && <div className="empty"><p>No part matches.</p><p className="muted small">Try the Part #, the maker’s # or one word of the description.</p></div>}
    </div>
  )
}
