import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Icon } from '../components/Thumb'
import { CAGES, db, requestPersistentStorage, type Cage } from '../lib/db'
import { back, go } from '../lib/router'
import { updateSettings, useSettings } from '../lib/settings'

function mb(n: number) {
  return (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + ' MB'
}

export function Settings() {
  const s = useSettings()
  const counts = useLiveQuery(async () => ({ parts: await db.parts.count(), photos: await db.photos.count() }), [])
  const [storage, setStorage] = useState<{ persisted: boolean; usage?: number; quota?: number }>()

  useEffect(() => {
    ;(async () => {
      const persisted = (await navigator.storage?.persisted?.()) ?? false
      const est = await navigator.storage?.estimate?.()
      setStorage({ persisted, usage: est?.usage, quota: est?.quota })
    })()
  }, [counts])

  const setCageName = (c: Cage, v: string) => updateSettings({ cageNames: { ...s.cageNames, [c]: v } })

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Back"><Icon name="back" /></button>
        <h1>Settings</h1>
      </header>

      <h2 className="section-title">Your data</h2>
      <button className="row simple" onClick={() => go('/data')}>
        <Icon name="file" />
        <div className="row-main">
          <div className="row-title">Import & export</div>
          <div className="row-sub">CSV export: {s.lastExportAt ? new Date(s.lastExportAt).toLocaleDateString() : 'never'} · Backup: {s.lastBackupAt ? new Date(s.lastBackupAt).toLocaleDateString() : 'never'}</div>
        </div>
        <Icon name="chevron" />
      </button>

      <h2 className="section-title">Appearance</h2>
      <div className="card">
        <div className="seg">
          <button className={s.theme === 'dark' ? 'on' : ''} onClick={() => updateSettings({ theme: 'dark' })}>Dark</button>
          <button className={s.theme === 'light' ? 'on' : ''} onClick={() => updateSettings({ theme: 'light' })}>Light</button>
        </div>
      </div>

      <h2 className="section-title">Cage names</h2>
      <div className="card form">
        {CAGES.map((c) => (
          <label key={c}>Cage {c}
            <input value={s.cageNames[c]} onChange={(e) => setCageName(c, e.target.value)} placeholder={`Cage ${c}`} />
          </label>
        ))}
      </div>

      <h2 className="section-title">Storage on this phone</h2>
      <div className="card fields">
        <div className="field-row"><span className="muted">Parts</span><span>{counts?.parts.toLocaleString() ?? '…'}</span></div>
        <div className="field-row"><span className="muted">Photos</span><span>{counts?.photos.toLocaleString() ?? '…'}</span></div>
        {storage?.usage !== undefined && (
          <div className="field-row"><span className="muted">Space used</span><span>{mb(storage.usage)}{storage.quota ? ` of ${mb(storage.quota)}` : ''}</span></div>
        )}
        <div className="field-row">
          <span className="muted">Protected from clearing</span>
          {storage?.persisted ? (
            <span className="ok">Yes</span>
          ) : (
            <button className="btn small" onClick={async () => {
              const ok = await requestPersistentStorage()
              setStorage((st) => (st ? { ...st, persisted: ok } : st))
              if (!ok) alert('Chrome declined. Install the app to your home screen, then try again.')
            }}>Protect</button>
          )}
        </div>
      </div>
      <p className="footnote">Version {__APP_VERSION__}</p>
    </div>
  )
}
