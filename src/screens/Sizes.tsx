import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Icon, Thumb } from '../components/Thumb'
import { db, isActive, natural } from '../lib/db'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { decode, decodePart } from '../lib/sizes'

const EXAMPLES = ['6205-2RS', 'UCP205-16', 'A42', '3V500', '8M-1200-30', '6PK1200', '-214', '20x2']

/** Size lookup: what a bearing / belt / O-ring number means, and which stocked parts are the same size. */
export function Sizes({ q }: { q?: string }) {
  const settings = useSettings()
  const [text, setText] = useState(q ?? '')
  const d = useMemo(() => decode(text), [text])
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  const same = useMemo(() => {
    if (!d || !parts) return []
    return parts
      .map((p) => ({ p, s: decodePart(p) }))
      .filter((x) => x.s?.key === d.key)
      .sort((a, b) => natural(a.p.partNumber, b.p.partNumber))
  }, [d, parts])

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Size lookup</h1>
      </header>

      <div className="search">
        <Icon name="search" size={20} />
        <input
          type="search"
          placeholder="Bearing, belt or O-ring number"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          autoFocus={!q}
        />
      </div>

      {!text.trim() && (
        <div className="card">
          <p className="muted small">Type a number to see its size and what it means. Try:</p>
          <div className="lookup-btns">
            {EXAMPLES.map((e) => <button key={e} className="chip" onClick={() => setText(e)}>{e}</button>)}
          </div>
        </div>
      )}

      {text.trim() && !d && <div className="empty"><p>Not a bearing, belt or O-ring number I know.</p><p className="muted small">Bearings: 6205-2RS, 22210, NU205, UCP205-16. Belts: A42, 3V500, 4L360, SPB1600, 8M-1200-30, 240L100, 6PK1200. O-rings: -214, V75-214, 20x2.</p></div>}

      {d && (
        <>
          <section className="card size-card">
            <div className="size-kind">{d.kind === 'bearing' ? 'Bearing' : d.kind === 'belt' ? 'Belt' : 'O-ring'}</div>
            <h2 className="size-title mono">{d.code}</h2>
            <p className="muted">{d.title}</p>
            <div className="fields">
              {d.facts.map(([k, v], i) => (
                <div key={i} className="field-row"><span className="muted">{k}</span><span>{v}</span></div>
              ))}
            </div>
          </section>

          <h2 className="section-title">In stock, same size ({same.length})</h2>
          {same.length === 0 && <p className="muted small pad">None of your parts decode to this size.</p>}
          <ul className="list">
            {same.map(({ p, s }) => (
              <li key={p.id}>
                <button className="row" onClick={() => go(`/part/${p.id}`)}>
                  <Thumb partId={p.id} hasPhoto={p.hasPhoto} />
                  <div className="row-main">
                    <div className="row-title">{p.partNumber || <span className="muted">No part #</span>}</div>
                    <div className="row-sub">{[p.manufacturer, s!.code].filter(Boolean).join(' · ')}</div>
                    <div className="row-meta">
                      <span className="tag">{cageName(settings, p.cage)}</span>
                      {p.location && <span>{p.location}</span>}
                      {s!.facts.filter(([k]) => k === 'Suffix' || k === 'Material').map(([, v]) => <span key={v} className="size-note">{v.split(':')[0]}</span>)}
                    </div>
                  </div>
                  <div className="row-qty"><strong>{p.quantity}</strong><span>{p.uom}</span></div>
                </button>
              </li>
            ))}
          </ul>
          {same.length > 1 && <p className="muted small pad">Same size doesn't always mean interchangeable: check seals, clearance (C3), cage and material before swapping.</p>}
        </>
      )}
    </div>
  )
}
