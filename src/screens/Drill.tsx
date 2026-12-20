import { useState } from 'react'
import { BackupCheckButton } from '../components/BackupCheck'
import { Icon } from '../components/Thumb'
import { back, go } from '../lib/router'
import { updateSettings, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'

/** Backup check-up: is the backup password still remembered, and does the newest backup open? Changes nothing. */
export function Drill() {
  const s = useSettings()
  const [pw, setPw] = useState('')
  const [pwOk, setPwOk] = useState<boolean>()
  const done = () => { updateSettings({ drillAt: Date.now() }); toast('Check-up done. Next one in six months.'); back('/') }
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/')} aria-label="Back"><Icon name="back" /></button>
        <h1>Backup check-up</h1>
      </header>
      <p className="muted small pad">A backup only helps if it opens on the day it’s needed. Two minutes, twice a year. Nothing on this phone changes.</p>
      {s.backupPass && (
        <div className="card stack drill-step">
          <strong>1. Type your backup password from memory</strong>
          <form className="pass-form" onSubmit={(e) => { e.preventDefault(); setPwOk(pw === s.backupPass) }}>
            <input className="input" type="password" autoComplete="off" value={pw} onChange={(e) => { setPw(e.target.value); setPwOk(undefined) }} aria-label="Backup password from memory" />
            <button type="submit" className="btn" disabled={!pw}>Check</button>
          </form>
          {pwOk === true && <div className="ok-text"><Icon name="check" size={16} /> That’s it. Locked backups will open on a new phone.</div>}
          {pwOk === false && <div className="off-text">Not the password saved on this phone. Find where you wrote it down. If it’s lost, set a new one in Import &amp; export and make a new backup: older backups still need the old password.</div>}
        </div>
      )}
      <div className="card stack drill-step">
        <strong>{s.backupPass ? '2.' : '1.'} Open your newest backup</strong>
        <span className="muted small">Pick the newest backup file (Downloads or the “Inventory App” Drive folder). Every part and photo in it is read.{s.lastBackupAt ? ` The last one made on this phone was ${new Date(s.lastBackupAt).toLocaleDateString()}.` : ''}</span>
        <BackupCheckButton />
        <button className="link" onClick={() => go('/data')}>Make a new backup first</button>
      </div>
      <div className="row-btns pad">
        <button className="btn" onClick={() => { updateSettings({ drillAt: Date.now() - 175 * 86_400_000 }); back('/') }}>Next week</button>
        <button className="btn primary" onClick={done}>Done</button>
      </div>
    </div>
  )
}
