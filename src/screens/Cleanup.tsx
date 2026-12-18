import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/Thumb'
import { byLocation, db, labelOutOfDate, locKey, natural, type Part, isActive } from '../lib/db'
import { back, go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { duplicateGroups } from '../lib/dupes'

const CHECKS: { key: string; label: string; test: (p: Part) => boolean; action?: { label: string; to: string } }[] = [
  { key: 'photo', label: 'No photo', test: (p) => !p.hasPhoto, action: { label: 'Start photo walk', to: '/photowalk' } },
  { key: 'loc', label: 'No location', test: (p) => !p.location.trim() },
  { key: 'pn', label: 'No part number', test: (p) => !p.partNumber.trim() },
  { key: 'desc', label: 'No description', test: (p) => !p.description.trim() },
  { key: 'label', label: 'No label printed', test: (p) => !p.labelAt, action: { label: 'Make labels', to: '/labels' } },
  { key: 'reprint', label: 'Label out of date (moved or renamed since printing)', test: (p) => labelOutOfDate(p), action: { label: 'Reprint these labels', to: '/labels?reprint=1' } },
  { key: 'zero', label: 'Quantity is 0', test: (p) => p.quantity === 0 },
]

export function Cleanup() {
  const settings = useSettings()
  const parts = useLiveQuery(() => db.parts.filter(isActive).toArray(), [])
  const [open, setOpen] = useState<string>()
  const dupes = parts ? duplicateGroups(parts).length : 0
  const uncategorized = parts ? parts.filter((p) => !p.category?.trim()).length : 0

  const sorted = (list: Part[]) => [...list].sort((a, b) => a.cage.localeCompare(b.cage) || byLocation(locKey(a), locKey(b)) || natural(a.partNumber, b.partNumber))

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Clean-up</h1>
      </header>

      <button className="row simple dupe-link" onClick={() => go('/dupes')}>
        <Icon name="copy" />
        <div className="row-main">
          <div className="row-title">Possible duplicates</div>
          <div className="row-sub">{dupes ? `${dupes} group${dupes === 1 ? '' : 's'} to review` : 'None found'}</div>
        </div>
        <Icon name="chevron" />
      </button>

      <button className="row simple dupe-link" onClick={() => go('/photocheck')}>
        <Icon name="camera" />
        <div className="row-main">
          <div className="row-title">Photo check</div>
          <div className="row-sub">Blurry, too dark or missing photos</div>
        </div>
        <Icon name="chevron" />
      </button>
      <button className="row simple dupe-link" onClick={() => go('/tidy/cat')}>
        <Icon name="tag" />
        <div className="row-main">
          <div className="row-title">Sort into categories</div>
          <div className="row-sub">{!parts ? 'Checking…' : uncategorized ? `${uncategorized.toLocaleString()} part${uncategorized === 1 ? '' : 's'} with no category` : 'Every part has a category'}</div>
        </div>
        <Icon name="chevron" />
      </button>
      <button className="row simple dupe-link" onClick={() => go('/tidy/desc')}>
        <Icon name="edit" />
        <div className="row-main">
          <div className="row-title">Standard descriptions</div>
          <div className="row-sub">NOUN, MODIFIER, size — ready for Maintenance Connection</div>
        </div>
        <Icon name="chevron" />
      </button>

      <ul className="list stack-top">
        {CHECKS.map((c) => {
          const hits = parts?.filter(c.test) ?? []
          const isOpen = open === c.key
          return (
            <li key={c.key} className="check-card">
              <button className="row simple" onClick={() => setOpen(isOpen ? undefined : c.key)} disabled={!hits.length}>
                <span className={`count-pill ${hits.length ? '' : 'zero'}`}>{hits.length ? hits.length.toLocaleString() : '✓'}</span>
                <div className="row-main"><div className="row-title">{c.label}</div></div>
                {hits.length > 0 && <span className={`chev ${isOpen ? 'up' : ''}`}><Icon name="chevron" /></span>}
              </button>
              {isOpen && (
                <div className="check-body">
                  {c.action && <button className="btn primary wide" onClick={() => go(c.action!.to)}>{c.action.label}</button>}
                  <ul className="mini-list">
                    {sorted(hits).slice(0, 150).map((p) => (
                      <li key={p.id}>
                        <button onClick={() => go(`/part/${p.id}`)}>
                          <span className="mono">{p.partNumber || p.description || p.id}</span>
                          <span className="muted small">{cageName(settings, p.cage)}{p.location ? ` · ${p.location}` : ''}</span>
                        </button>
                      </li>
                    ))}
                    {hits.length > 150 && <li className="muted small">…and {hits.length - 150} more</li>}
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
