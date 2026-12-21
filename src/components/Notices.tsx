import { useEffect, useState } from 'react'
import { go } from '../lib/router'
import { updateSettings, useSettings } from '../lib/settings'
import { hasLocalChanges, reconnect, useSync } from '../lib/sync'
import { toast } from '../lib/toast'
import { Icon } from './Thumb'

const DAY = 86_400_000

/** The banners that need a tap: Drive paused or in conflict, the backup reminder, and what's new after an update. */
export function Notices({ partCount, whatsNew = true }: { partCount: number | undefined; whatsNew?: boolean }) {
  const settings = useSettings()
  const sync = useSync()
  const [reconnecting, setReconnecting] = useState(false)

  // What's new since this phone last opened the app (once per update).
  const [notes, setNotes] = useState<{ v: string; items: string[] }[]>()
  useEffect(() => {
    if (partCount === undefined || notes) return
    // The notes grow every release: loaded on their own, after the first screen.
    let live = true
    void import('../lib/whatsnew').then(({ markSeen, unseenNotes }) => {
      if (!live) return
      const n = unseenNotes(__APP_VERSION__, partCount > 0)
      if (!n.length) markSeen(__APP_VERSION__)
      setNotes(n)
    })
    return () => { live = false }
  }, [partCount, notes])
  const closeNotes = () => { localStorage.setItem('inv.seenVersion', __APP_VERSION__); setNotes([]) }

  // Backup reminder until Drive sync takes over.
  const lastSafe = Math.max(settings.lastExportAt ?? 0, settings.lastBackupAt ?? 0)
  const days = lastSafe ? Math.floor((Date.now() - lastSafe) / DAY) : Infinity
  const nag = partCount !== undefined && partCount >= 10 && days >= 7 && (settings.backupNagUntil ?? 0) < Date.now()
  // Twice a year: check the backup password is remembered and the newest backup opens.
  useEffect(() => { if (settings.drillAt === undefined && settings.lastBackupAt) updateSettings({ drillAt: Date.now() }) }, [settings.drillAt, settings.lastBackupAt])
  const drill = !nag && partCount !== undefined && partCount >= 10 && !!settings.drillAt && Date.now() - settings.drillAt > 182 * DAY
  // Drive sync: a one-tap reconnect when the hour-long sign-in ran out with something to sync, or conflicts to settle.
  const driveNeedsTap = !!settings.driveOn && sync.status === 'signin' && (hasLocalChanges() || Date.now() - (settings.lastSyncAt ?? 0) > DAY)

  return (
    <>
      {driveNeedsTap && (
        <div className="banner drive-banner">
          <div>
            <strong>Drive sync paused</strong>
            <span>{hasLocalChanges() ? 'Changes waiting to go to Drive' : 'Google’s sign-in ran out'}</span>
          </div>
          <button className="btn small primary" disabled={reconnecting} onClick={async () => {
            setReconnecting(true)
            try { await reconnect() } catch (e) { toast((e as Error).message) } finally { setReconnecting(false) }
          }}>{reconnecting ? 'Connecting…' : 'Reconnect'}</button>
        </div>
      )}
      {settings.driveOn && sync.status === 'conflicts' && (
        <div className="banner drive-banner">
          <div>
            <strong>Drive sync needs you</strong>
            <span>{sync.conflicts?.length} part{sync.conflicts?.length === 1 ? '' : 's'} to check before syncing</span>
          </div>
          <button className="btn small primary" onClick={() => go('/sync')}>Review</button>
        </div>
      )}
      {nag && (
        <div className="banner">
          <div>
            <strong>{days === Infinity ? 'No backup yet' : `Last backup ${days} days ago`}</strong>
            <span>{partCount!.toLocaleString()} parts only on this phone</span>
          </div>
          <button className="btn small primary" onClick={() => go('/data')}>Back up</button>
          <button className="icon-btn small" aria-label="Remind me tomorrow" onClick={() => updateSettings({ backupNagUntil: Date.now() + DAY })}><Icon name="x" size={18} /></button>
        </div>
      )}
      {drill && (
        <div className="banner drill-banner">
          <div>
            <strong>Backup check-up</strong>
            <span>Twice a year: make sure a backup opens{settings.backupPass ? ' and the password is remembered' : ''}</span>
          </div>
          <button className="btn small primary" onClick={() => go('/drill')}>Start</button>
          <button className="icon-btn small" aria-label="Remind me next week" onClick={() => updateSettings({ drillAt: Date.now() - 175 * DAY })}><Icon name="x" size={18} /></button>
        </div>
      )}
      {whatsNew && !!notes?.length && (
        <div className="card whats-new" role="note" aria-label="What's new">
          <div className="whats-new-head"><strong>Updated to {__APP_VERSION__}: what’s new</strong><button className="icon-btn small" aria-label="Close what's new" onClick={closeNotes}><Icon name="x" size={18} /></button></div>
          <ul>{notes.flatMap((n) => n.items).slice(0, 10).map((t) => <li key={t}>{t}</li>)}</ul>
          <button className="btn small" onClick={closeNotes}>Got it</button>
        </div>
      )}
    </>
  )
}
