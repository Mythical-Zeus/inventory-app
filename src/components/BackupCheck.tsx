import { useRef, useState } from 'react'
import { checkBackup, NeedPassword, openBackupFile, type BackupCheck } from '../lib/backup'
import { getSettings } from '../lib/settings'
import { PasswordSheet } from './BackupPassword'
import { Icon } from './Thumb'

function age(at: number): string {
  const d = Math.floor((Date.now() - at) / 86_400_000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}

/** Opens a backup .zip and reads every file in it, changing nothing on the phone. */
export function BackupCheckButton({ disabled }: { disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string>()
  const [res, setRes] = useState<BackupCheck & { file: string }>()
  const [err, setErr] = useState<string>()

  const [askPw, setAskPw] = useState<{ file: File; wrong: boolean }>()
  async function pick(f?: File, password?: string) {
    if (!f) return
    setRes(undefined); setErr(undefined); setAskPw(undefined); setBusy('Opening…')
    try {
      const zip = await openBackupFile(f, getSettings(), password)
      const r = await checkBackup(zip, (d, t) => setBusy(`Checking ${d.toLocaleString()} of ${t.toLocaleString()} files…`))
      setRes({ ...r, file: f.name })
    } catch (e) {
      if (e instanceof NeedPassword) setAskPw({ file: f, wrong: e.wrong })
      else setErr(e instanceof Error ? e.message : 'Could not read that file.')
    }
    setBusy(undefined)
  }

  return (
    <>
      <button className="btn ghost wide" onClick={() => input.current?.click()} disabled={disabled || !!busy}>
        <Icon name="check" size={18} /> {busy ?? 'Check a backup…'}
      </button>
      <input ref={input} type="file" accept="application/zip,.zip,.locked,application/octet-stream" hidden aria-label="Backup to check" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
      {askPw && <PasswordSheet wrong={askPw.wrong} onPassword={(pw) => void pick(askPw.file, pw)} onClose={() => setAskPw(undefined)} />}
      {err && <div className="warn static backup-check bad">{err}</div>}
      {res && (
        <div className={`backup-check ${res.problems.length ? 'bad' : 'good'}`} role="status">
          <strong>{res.problems.length ? 'This backup has problems' : 'This backup is good'}</strong>
          <div className="muted small truncate">{res.file} · made {age(res.createdAt)} ({new Date(res.createdAt).toLocaleDateString()})</div>
          {res.problems.length > 0 && <ul className="backup-problems">{res.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <table className="backup-rows">
            <thead><tr><th></th><th>Backup</th><th>This phone</th></tr></thead>
            <tbody>{res.rows.map((r) => <tr key={r.what} className={r.backup < r.phone ? 'fewer' : ''}><td>{r.what}</td><td>{r.backup.toLocaleString()}</td><td>{r.phone.toLocaleString()}</td></tr>)}</tbody>
          </table>
          {res.rows.some((r) => r.backup < r.phone) && <p className="muted small">The phone has more than the backup in places: make a new backup so nothing recent is lost.</p>}
        </div>
      )}
    </>
  )
}
