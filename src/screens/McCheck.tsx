import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/Thumb'
import { db, natural } from '../lib/db'
import { mcIssues } from '../lib/mc'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'

/** Before exporting to Maintenance Connection: items MC would reject or get wrong. */
export function McCheck() {
  const settings = useSettings()
  const issues = useLiveQuery(async () => mcIssues(await db.parts.toArray(), settings), [settings])
  const [open, setOpen] = useState<string>()
  const total = issues?.reduce((n, i) => n + i.groups.length, 0) ?? 0
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/data')} aria-label="Back"><Icon name="back" /></button>
        <div className="title-stack"><h1>Ready for MC?</h1><span>{issues ? (total ? `${total.toLocaleString()} thing${total === 1 ? '' : 's'} to look at` : 'All clear') : 'Checking…'}</span></div>
      </header>
      {issues && total === 0 && <div className="empty"><Icon name="check" size={40} /><p>Nothing MC would reject.</p><button className="btn" onClick={() => go('/data')}>Import &amp; export</button></div>}
      <ul className="list stack-top">
        {issues?.map((i) => {
          const isOpen = open === i.key
          return (
            <li key={i.key} className="check-card">
              <button className="row simple" onClick={() => setOpen(isOpen ? undefined : i.key)} disabled={!i.groups.length}>
                <span className={`count-pill ${i.groups.length ? '' : 'zero'}`}>{i.groups.length ? i.groups.length.toLocaleString() : '✓'}</span>
                <div className="row-main"><div className="row-title">{i.title}</div>{i.groups.length > 0 && <div className="row-sub">{i.why}</div>}</div>
                {i.groups.length > 0 && <span className={`chev ${isOpen ? 'up' : ''}`}><Icon name="chevron" /></span>}
              </button>
              {isOpen && (
                <div className="check-body">
                  <ul className="mini-list">
                    {[...i.groups].sort((a, b) => natural(a[0].partNumber, b[0].partNumber)).slice(0, 150).map((g) => g.length === 1 ? (
                      <li key={g[0].id}>
                        <button onClick={() => go(`/part/${g[0].id}`)}>
                          <span className="mono">{g[0].partNumber || g[0].description || g[0].id}</span>
                          <span className="muted small">{cageName(settings, g[0].cage)}{g[0].location ? ` · ${g[0].location}` : ''}</span>
                        </button>
                      </li>
                    ) : (
                      <li key={g[0].id} className="mc-group">
                        <strong className="mono">{g[0].partNumber}</strong>
                        {g.map((p) => (
                          <button key={p.id} onClick={() => go(`/part/${p.id}`)}>
                            <span>{i.key === 'unit' ? p.uom : i.key === 'bins' ? p.location || '(no shelf)' : p.description || '(blank)'}</span>
                            <span className="muted small">{cageName(settings, p.cage)}{p.location ? ` · ${p.location}` : ''}</span>
                          </button>
                        ))}
                      </li>
                    ))}
                    {i.groups.length > 150 && <li className="muted small">…and {i.groups.length - 150} more</li>}
                  </ul>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
