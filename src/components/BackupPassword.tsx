import { useState } from 'react'
import { updateSettings, useSettings } from '../lib/settings'
import { toast } from '../lib/toast'

/** Asks for the password of a locked backup. */
export function PasswordSheet({ wrong, onPassword, onClose }: { wrong?: boolean; onPassword: (pw: string) => void; onClose: () => void }) {
  const [pw, setPw] = useState('')
  return (
    <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Backup password" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet-card" onSubmit={(e) => { e.preventDefault(); if (pw) onPassword(pw) }}>
        <h2>Locked backup</h2>
        <p className="muted small">This backup was locked with a password. Type it to open the backup.</p>
        <input className="input wide-input" type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" autoFocus />
        {wrong && <p className="off-text small">That password doesn’t open this backup.</p>}
        <div className="row-btns pw-btns">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!pw}>Open</button>
        </div>
      </form>
    </div>
  )
}

/** Settings row: lock backup files with a password, change it or take it off. */
export function BackupPasswordRow() {
  const s = useSettings()
  const [editing, setEditing] = useState(false)
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const short = a.length > 0 && a.length < 8
  const ok = a.length >= 8 && a === b
  const save = () => {
    if (!ok) return
    updateSettings({ backupPass: a })
    setEditing(false); setA(''); setB('')
    toast('Backups will be locked with this password')
  }
  return (
    <div className="backup-pass">
      <div className="toggle-row inline">
        <div>
          <strong>Lock backups with a password</strong>
          <span className="muted small block">{s.backupPass ? 'On: new backups (here and in Drive) need the password to open' : 'Off: anyone with a backup file can open it'}</span>
        </div>
      </div>
      {!editing && (
        <div className="row-btns">
          <button className="btn ghost" onClick={() => setEditing(true)}>{s.backupPass ? 'Change password' : 'Set a password'}</button>
          {s.backupPass && <button className="btn ghost" onClick={() => { updateSettings({ backupPass: undefined }); toast('Backups are no longer locked (older locked ones still need the password)') }}>Turn off</button>}
        </div>
      )}
      {editing && (
        <form className="stack pass-form" onSubmit={(e) => { e.preventDefault(); save() }}>
          <input className="input" type="password" autoComplete="new-password" placeholder="Password (8 or more letters)" value={a} onChange={(e) => setA(e.target.value)} aria-label="New backup password" autoFocus />
          <input className="input" type="password" autoComplete="new-password" placeholder="Type it again" value={b} onChange={(e) => setB(e.target.value)} aria-label="New backup password again" />
          {short && <p className="off-text small">Use at least 8 letters or numbers.</p>}
          {!short && b && a !== b && <p className="off-text small">The two don’t match.</p>}
          <p className="warn static small">Write it down somewhere safe. Without it, a locked backup can’t be opened by anyone, including you on a new phone.</p>
          <div className="row-btns">
            <button type="button" className="btn" onClick={() => { setEditing(false); setA(''); setB('') }}>Cancel</button>
            <button type="submit" className="btn primary" disabled={!ok}>Save</button>
          </div>
        </form>
      )}
    </div>
  )
}
