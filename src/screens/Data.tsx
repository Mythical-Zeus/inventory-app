import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Thumb'
import { backupFile, inspectBackup, NeedPassword, openBackupFile, restoreBackup } from '../lib/backup'
import { BackupPasswordRow, PasswordSheet } from '../components/BackupPassword'
import { BackupCheckButton } from '../components/BackupCheck'
import { listPhoneCopies, openPhoneCopy, savePhoneCopy, type PhoneCopy } from '../lib/phoneCopy'
import { CAGES, db, type Cage } from '../lib/db'
import { applyMcImport, bigCountsSince, type BigCount, changedItems, compareOnHand, type OnHandCheck, exportMc, exportMcPhotos, markRetired, mcIssues, noteSent, planMcImport, readSheet, retireText, toRetire, undoMcImport, planStockroomImport, applyStockroomImport, undoStockroomImport, type StkPlan, type McPlan, type McPrefer, type RetireRow } from '../lib/mc'
import { toast } from '../lib/toast'
import { backupToDrive, connect, copyToDrive, disconnect, hasLocalChanges, reconnect, syncNow, useSync } from '../lib/sync'
import { shareOrDownload, stamp } from '../lib/files'
import { back, go } from '../lib/router'
import { cageName, updateSettings, useSettings } from '../lib/settings'
import { applyImport, COLUMNS, exportCsvBlob, parsePartsCsv, planImport, type ImportPlan, type ParsedCsv } from '../lib/transfer'

const when = (t?: number) => (t ? new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Never')

type Restore = Awaited<ReturnType<typeof inspectBackup>>

export function Data() {
  const s = useSettings()
  const counts = useLiveQuery(async () => ({ parts: await db.parts.count(), photos: await db.photos.count(), machines: await db.machines.count() }), [])
  const csvInput = useRef<HTMLInputElement>(null)
  const zipInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string>()
  const [msg, setMsg] = useState<string>()
  const [plan, setPlan] = useState<{ plan: ImportPlan; parsed: ParsedCsv; file: string }>()
  const [deleteMissing, setDeleteMissing] = useState(false)
  const [restore, setRestore] = useState<Restore & { file: string }>()
  const [copies, setCopies] = useState<PhoneCopy[]>()
  const [showCopies, setShowCopies] = useState(false)
  const loadCopies = () => listPhoneCopies().then(setCopies).catch(() => setCopies([]))
  const mcInput = useRef<HTMLInputElement>(null)
  const ohInput = useRef<HTMLInputElement>(null)
  const [oh, setOh] = useState<OnHandCheck & { file: string }>()
  const mcChanged = useLiveQuery(async () => (s.lastMcExportAt ? changedItems(await db.parts.toArray(), s.lastMcExportAt) : undefined), [s.lastMcExportAt])
  const mcIssueCount = useLiveQuery(async () => mcIssues(await db.parts.toArray(), s).reduce((n, i) => n + i.groups.length, 0), [s])
  const [mc, setMc] = useState<{ rows: string[][]; file: string; cage: Cage; prefer: McPrefer; plan: McPlan }>()
  const [sentVer, setSentVer] = useState(0)
  useEffect(() => {
    const on = () => setSentVer((v) => v + 1)
    window.addEventListener('inv-mc-sent', on)
    return () => window.removeEventListener('inv-mc-sent', on)
  }, [])
  const retire = useLiveQuery(async () => toRetire(await db.parts.toArray(), s), [s, sentVer])
  const [showRetire, setShowRetire] = useState<RetireRow[]>()
  const sync = useSync()
  const driveDo = (label: string, fn: () => Promise<void>) => run(label, async () => { await fn() })
  const stkInput = useRef<HTMLInputElement>(null)
  const [stk, setStk] = useState<{ rows: string[][]; file: string; prefer: McPrefer; plan: StkPlan }>()

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label)
    setMsg(undefined)
    try {
      await fn()
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setBusy(undefined)
    }
  }

  const exportCsv = () => run('Exporting…', async () => {
    const blob = await exportCsvBlob(s)
    const r = await shareOrDownload(blob, `parts_${stamp()}.csv`, 'Parts CSV')
    if (r !== 'cancelled') {
      updateSettings({ lastExportAt: Date.now() })
      setMsg(r === 'shared' ? 'CSV shared.' : 'CSV saved to Downloads.')
    }
  })

  // Big count differences since the last MC file are shown first, so a miscount doesn't go to MC unseen.
  const [review, setReview] = useState<{ onlyChanges: boolean; rows: BigCount[] }>()
  const startMcExport = async (onlyChanges: boolean) => {
    const rows = await bigCountsSince(s.lastMcExportAt ?? 0, s)
    if (rows.length) setReview({ onlyChanges, rows })
    else exportForMc(onlyChanges)
  }
  const exportForMc = (onlyChanges: boolean) => run('Building Maintenance Connection file…', async () => {
    const builtAt = Date.now() // anything changed after this goes in the next changes-only file
    const r = await exportMc(s, onlyChanges ? s.lastMcExportAt : undefined)
    if (!r.items) throw new Error(onlyChanges ? 'Nothing has changed since the last MC file.' : 'No parts with a Part # to export. Maintenance Connection needs a Part # (ItemID) for each item.')
    const name = `MC_Inventory_${onlyChanges ? 'changes_' : ''}${stamp()}.xlsx`
    const res = await shareOrDownload(r.blob, name, 'Maintenance Connection inventory')
    if (res === 'cancelled') return
    setBusy('Copying to Drive…')
    const copy = await copyToDrive('MC exports', name, r.blob, 10)
    updateSettings({ lastMcExportAt: builtAt })
    noteSent(r.sent)
    const left = [r.noPartNumber && `${r.noPartNumber} without a Part #`, r.obsolete && `${r.obsolete} obsolete`].filter(Boolean).join(' and ')
    setMsg(`${r.items.toLocaleString()} items, ${r.rows.toLocaleString()} stockroom rows ${res === 'shared' ? 'shared' : 'saved to Downloads'}.${left ? ` Left out: ${left}.` : ''}${copy}`)
  })

  const mcPhotos = () => run('Packing photos…', async () => {
    const r = await exportMcPhotos()
    if (!r.photos) throw new Error('No photos yet on parts with a Part #.')
    const res = await shareOrDownload(r.blob, `MC_Photos_${stamp()}.zip`, 'Photos for Maintenance Connection')
    if (res !== 'cancelled') setMsg(`${r.photos.toLocaleString()} photo${r.photos === 1 ? '' : 's'} ${res === 'shared' ? 'shared' : 'saved to Downloads'}. Each is named like the Photo column in the MC file.`)
  })

  const pickOnHand = (file?: File) => file && run('Comparing…', async () => {
    const rows = await readSheet(file, 'InventoryStockrooms')
    if (!rows) throw new Error('This workbook has no "InventoryStockrooms" tab.')
    setOh({ ...(await compareOnHand(rows, s)), file: file.name })
  })

  const pickMc = (file?: File) => file && run('Reading workbook…', async () => {
    const rows = await readSheet(file, 'Inventory')
    if (!rows) throw new Error('This workbook has no "Inventory" tab.')
    const cage: Cage = s.lastCage === 'all' ? '1' : s.lastCage
    setMc({ rows, file: file.name, cage, prefer: 'phone', plan: await planMcImport(rows, cage) })
  })
  const mcReplan = (cage: Cage, prefer: McPrefer) => mc && run('', async () => setMc({ ...mc, cage, prefer, plan: await planMcImport(mc.rows, cage, prefer) }))
  const doMcImport = () => mc && run('Importing…', async () => {
    const done = mc.plan
    await applyMcImport(done)
    setMc(undefined)
    toast(`Imported ${done.add.length + done.update.length} from MC`, { label: 'Undo', run: async () => { await undoMcImport(done); setMsg('MC import undone.') } }, 10000)
    setMsg(`Imported: ${mc.plan.add.length} new part${mc.plan.add.length === 1 ? '' : 's'} in ${cageName(s, mc.cage)}${mc.plan.update.length ? `, ${mc.plan.update.length} ${mc.prefer === 'mc' ? 'updated' : 'filled in'}` : ''}.${mc.plan.add.length ? ' New parts have no shelf yet: More → Put away places them.' : ''}`)
  })

  const pickStk = (file?: File) => file && run('Reading workbook…', async () => {
    const rows = await readSheet(file, 'InventoryStockrooms')
    if (!rows) throw new Error('This workbook has no "InventoryStockrooms" tab.')
    if (!rows.slice(1).some((r) => r.some(Boolean))) throw new Error('The InventoryStockrooms tab is empty.')
    setStk({ rows, file: file.name, prefer: 'phone', plan: await planStockroomImport(rows, s) })
  })
  const stkReplan = (prefer: McPrefer) => stk && run('', async () => setStk({ ...stk, prefer, plan: await planStockroomImport(stk.rows, s, prefer) }))
  const doStkImport = () => stk && run('Importing…', async () => {
    const done = stk.plan
    await applyStockroomImport(done)
    setStk(undefined)
    const bins = done.set.filter((c) => c.bin).length
    const qtys = done.set.filter((c) => c.qty).length
    toast(`Imported shelves and on-hand from MC`, { label: 'Undo', run: async () => { await undoStockroomImport(done); setMsg('MC shelves & on-hand import undone.') } }, 10000)
    setMsg(`From MC: ${bins} shel${bins === 1 ? 'f' : 'ves'} set, ${qtys} on-hand set${done.add.length ? `, ${done.add.length} added to another cage` : ''}.`)
  })

  const pickCsv = (file?: File) => file && run('Reading file…', async () => {
    const parsed = parsePartsCsv(await file.text(), s)
    if (parsed.missingColumns.length) throw new Error(`This file is missing the column${parsed.missingColumns.length > 1 ? 's' : ''}: ${parsed.missingColumns.join(', ')}.\n\nExpected columns: ${COLUMNS.join(', ')}`)
    setDeleteMissing(false)
    setPlan({ plan: await planImport(parsed), parsed, file: file.name })
  })

  const doImport = () => plan && run('Importing…', async () => {
    await applyImport(plan.plan, deleteMissing)
    const p = plan.plan
    setMsg(`Imported: ${p.add.length} new, ${p.update.length} updated${deleteMissing && p.notInFile.length ? `, ${p.notInFile.length} deleted` : ''}.`)
    setPlan(undefined)
  })

  const backup = () => run('Making backup…', async () => {
    const f = await backupFile(s, (d, t) => setBusy(`Adding photos ${d}/${t}…`))
    const r = await shareOrDownload(f.blob, f.name, 'Parts backup')
    if (r !== 'cancelled') {
      updateSettings({ lastBackupAt: Date.now() })
      setMsg(`${f.locked ? 'Locked backup' : 'Backup'} ${r === 'shared' ? 'shared' : 'saved to Downloads'} (${(f.blob.size / 1024 / 1024).toFixed(1)} MB).`)
    }
  })

  const [askPw, setAskPw] = useState<{ file: File; wrong: boolean }>()
  const pickZip = (file?: File, password?: string) => file && run('Reading backup…', async () => {
    setAskPw(undefined)
    let zip: Blob
    try { zip = await openBackupFile(file, s, password) } catch (e) {
      if (e instanceof NeedPassword) { setAskPw({ file, wrong: e.wrong }); return }
      throw e
    }
    setRestore({ ...(await inspectBackup(zip)), file: file.name })
  })

  const doRestore = () => restore && run('Restoring…', async () => {
    // A copy of things as they are now, kept on the phone, so this restore can be undone.
    await savePhoneCopy('Before restore').catch(() => {})
    await restoreBackup(restore.entries, restore.manifest, (d, t) => setBusy(`Restoring photos ${d}/${t}…`))
    setMsg(restore.manifest.noPhotos ? `Restored ${restore.info.parts} parts from the phone copy. Photos on the phone were kept.` : `Restored ${restore.info.parts} parts and ${restore.info.photos} photos.`)
    setRestore(undefined)
    loadCopies()
  })

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/settings')} aria-label="Back"><Icon name="back" /></button>
        <h1>Import & export</h1>
      </header>

      {msg && <div className="note ok-note">{msg}</div>}
      {busy && <div className="note">{busy}</div>}

      <h2 className="section-title">Google Drive sync</h2>
      <div className="card stack drive-card">
        {!s.driveOn ? (
          <>
            <p className="muted small">Keeps the master CSV in your Google Drive (folder “Inventory App”) and in step with this phone, both ways, on its own whenever there's signal. The app can only see the files it makes, nothing else in your Drive. Photos stay on the phone (use the full backup for those).</p>
            <button className="btn primary wide" onClick={() => driveDo('Connecting to Google Drive…', connect)} disabled={!!busy}>Connect Google Drive</button>
          </>
        ) : (
          <>
            <div className="drive-status">
              <span className={`dot-st ${sync.status === 'idle' ? 'ok' : sync.status === 'error' ? 'err' : 'warn'}`} />
              <div className="row-main">
                <div className="row-title">{{ off: 'Off', idle: hasLocalChanges() ? 'Changes waiting to sync' : 'In sync', syncing: 'Syncing…', signin: 'Sign-in ran out: tap Reconnect', conflicts: `${sync.conflicts?.length ?? 0} part${sync.conflicts?.length === 1 ? ' needs' : 's need'} you to pick`, error: 'Last sync didn’t finish' }[sync.status]}</div>
                <div className="row-sub">{s.driveEmail ? `${s.driveEmail} · ` : ''}Last sync: {when(s.lastSyncAt)}</div>
              </div>
            </div>
            {sync.status === 'error' && sync.message && <p className="err-text small drive-error">{sync.message}</p>}
            {sync.status === 'conflicts' ? (
              <button className="btn primary wide" onClick={() => go('/sync')}>Review {sync.conflicts?.length} part{sync.conflicts?.length === 1 ? '' : 's'}</button>
            ) : sync.status === 'signin' ? (
              <button className="btn primary wide" onClick={() => driveDo('Reconnecting…', reconnect)} disabled={!!busy}>Reconnect Google Drive</button>
            ) : (
              <button className="btn wide" onClick={() => driveDo('Syncing with Drive…', syncNow)} disabled={!!busy || sync.status === 'syncing'}>Sync now</button>
            )}
            {s.driveFileId && <button className="btn ghost wide from-pc-link" onClick={() => go('/sync')}>What came from the PC</button>}
            <div className="toggle-row inline drive-backup">
              <div>
                <strong>Weekly backup to Drive</strong>
                <span className="muted small block">{s.driveBackupAt ? `Last: ${when(s.driveBackupAt)}` : 'With photos, on Wi-Fi'} · keeps the newest 4</span>
              </div>
              <button className={`switch ${s.driveBackup ? 'on' : ''}`} role="switch" aria-checked={!!s.driveBackup} aria-label="Weekly backup to Drive" onClick={() => updateSettings({ driveBackup: !s.driveBackup })}><span /></button>
            </div>
            <button className="btn ghost wide backup-drive-now" disabled={!!busy} onClick={() => driveDo('Making backup…', async () => setMsg(await backupToDrive((d, t) => setBusy(`Adding photos ${d}/${t}…`))))}>Back up to Drive now</button>
            {s.driveFileId && <a className="btn ghost wide" href={`https://drive.google.com/file/d/${s.driveFileId}/view`} target="_blank" rel="noreferrer">Open the CSV in Drive</a>}
            <details className="detail-list">
              <summary>Editing the CSV on a PC</summary>
              <ol className="small drive-help">
                <li>In Drive, open <strong>Inventory App</strong>, right-click <strong>parts_master.csv</strong> → Download. Edit it in Excel and save it as CSV.</li>
                <li>Back in Drive, right-click the same file → <strong>File information → Manage versions → Upload new version</strong>, and pick your edited file. (Uploading it as a new file, or opening it in Google Sheets, makes a copy the app can't see.)</li>
                <li>Leave the <strong>ID</strong> column alone. New rows can have a blank ID. Deleting a row deletes that part on the phone.</li>
                <li>The phone picks it up within a few minutes. If a part was changed on both sides, it asks which to keep.</li>
              </ol>
            </details>
            <button className="link center" onClick={() => { if (confirm('Stop syncing with Google Drive? The CSV stays in your Drive, and the phone keeps all its parts.')) disconnect() }}>Stop syncing</button>
          </>
        )}
      </div>

      <h2 className="section-title">Spreadsheet (CSV)</h2>
      <div className="card stack">
        <p className="muted small">Columns: {COLUMNS.join(', ')}. Keep the ID column as it is when editing on a PC; leave it blank for new parts.</p>
        <button className="btn primary wide" onClick={exportCsv} disabled={!!busy || !counts?.parts}>
          <Icon name="upload" size={18} /> Export CSV ({counts?.parts.toLocaleString() ?? 0} parts)
        </button>
        <button className="btn wide" onClick={() => csvInput.current?.click()} disabled={!!busy}>
          <Icon name="download" size={18} /> Import CSV…
        </button>
        <div className="muted small center">Last export: {when(s.lastExportAt)}</div>
        <input ref={csvInput} type="file" accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel" hidden onChange={(e) => { pickCsv(e.target.files?.[0]); e.target.value = '' }} />
      </div>

      <h2 className="section-title">Maintenance Connection</h2>
      <div className="card stack">
        <p className="muted small">The MC import template's <strong>Inventory</strong> and <strong>InventoryStockrooms</strong> tabs, as an Excel file. ItemID = Part #, ManufacturerID = Vendor (else Manufacturer), one stockroom row per cage. Set each cage's StockRoomID in Settings.</p>
        <button className="row simple mc-check-link" onClick={() => go('/mccheck')}>
          <Icon name={mcIssueCount ? 'alert' : 'check'} />
          <div className="row-main"><div className="row-title">Ready for MC?</div><div className="row-sub">{mcIssueCount === undefined ? 'Checking…' : mcIssueCount ? `${mcIssueCount.toLocaleString()} thing${mcIssueCount === 1 ? '' : 's'} to look at first` : 'Nothing MC would reject'}</div></div>
          <Icon name="chevron" />
        </button>
        {!!retire?.length && (
          <button className="row simple mc-retire-link" onClick={() => setShowRetire(retire)}>
            <Icon name="alert" />
            <div className="row-main"><div className="row-title">Retire in MC ({retire.length.toLocaleString()})</div><div className="row-sub">Sent to MC before, gone from this phone since</div></div>
            <Icon name="chevron" />
          </button>
        )}
        <button className="btn wide" onClick={() => startMcExport(false)} disabled={!!busy || !counts?.parts}>
          <Icon name="upload" size={18} /> Export MC file (.xlsx)
        </button>
        {s.lastMcExportAt && (
          <button className="btn ghost wide" onClick={() => startMcExport(true)} disabled={!!busy || !mcChanged}>
            {mcChanged ? `Only changes (${mcChanged.toLocaleString()} item${mcChanged === 1 ? '' : 's'})` : 'No changes since last MC file'}
          </button>
        )}
        <button className="btn ghost wide" onClick={mcPhotos} disabled={!!busy || !counts?.photos}>
          <Icon name="camera" size={18} /> Photos for MC (.zip)
        </button>
        {s.lastMcExportAt && <div className="muted small center">Last MC file: {when(s.lastMcExportAt)}</div>}
        <button className="btn ghost wide" onClick={() => mcInput.current?.click()} disabled={!!busy}>
          Import MC Inventory tab…
        </button>
        <button className="btn ghost wide" onClick={() => stkInput.current?.click()} disabled={!!busy || !counts?.parts}>
          Import MC shelves &amp; on-hand…
        </button>
        <button className="btn ghost wide" onClick={() => ohInput.current?.click()} disabled={!!busy || !counts?.parts}>
          Compare with MC on-hand…
        </button>
        <input ref={stkInput} aria-label="MC Stockrooms file" type="file" accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12" hidden onChange={(e) => { pickStk(e.target.files?.[0]); e.target.value = '' }} />
        <input ref={ohInput} aria-label="MC on-hand file" type="file" accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12" hidden onChange={(e) => { pickOnHand(e.target.files?.[0]); e.target.value = '' }} />
        <input ref={mcInput} aria-label="MC Inventory file" type="file" accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12" hidden onChange={(e) => { pickMc(e.target.files?.[0]); e.target.value = '' }} />
      </div>

      <h2 className="section-title">Full backup with photos</h2>
      <div className="card stack">
        <p className="muted small">Everything on this phone in one .zip: parts, photos, count history and settings. Use it to move to a new phone or recover after Chrome data is cleared.</p>
        <button className="btn wide" onClick={backup} disabled={!!busy || (!counts?.parts && !counts?.machines)}>
          <Icon name="upload" size={18} /> Make backup ({(counts?.photos ?? 0).toLocaleString()} photo{counts?.photos === 1 ? "" : "s"})
        </button>
        <button className="btn ghost wide" onClick={() => zipInput.current?.click()} disabled={!!busy}>
          Restore from backup…
        </button>
        <BackupCheckButton disabled={!!busy} />
        <button className="link center" onClick={() => go('/drill')}>Backup check-up (password and newest backup)…</button>
        <button className="link center" onClick={async () => { const { recoveryPdf } = await import('../lib/recovery'); await shareOrDownload(await recoveryPdf(s), `recovery-page-${stamp()}.pdf`, 'Recovery page') }}>Print a recovery page (if this phone is lost)…</button>
        <div className="muted small center">Last backup: {when(s.lastBackupAt)}</div>
        <input ref={zipInput} type="file" accept=".zip,.locked,application/zip,application/octet-stream" hidden onChange={(e) => { pickZip(e.target.files?.[0]); e.target.value = '' }} />
        <BackupPasswordRow />
      </div>
      {askPw && <PasswordSheet wrong={askPw.wrong} onPassword={(pw) => pickZip(askPw.file, pw)} onClose={() => setAskPw(undefined)} />}

      <h2 className="section-title">Copies on this phone</h2>
      <div className="card stack phone-copies">
        <p className="muted small">Once a day the app keeps a copy of the parts list (no photos) on the phone; the newest 7 are kept. Bring one back with no signal, for example after a bad import. Clearing Chrome’s data removes these too, so keep making full backups.</p>
        {!showCopies ? (
          <button className="btn ghost wide" onClick={() => { setShowCopies(true); loadCopies() }}>Show copies</button>
        ) : (
          <>
            {copies?.length === 0 && <p className="muted small">No copies yet. The first is made a little after the app opens.</p>}
            <ul className="list copy-list">
              {copies?.map((c) => (
                <li key={c.id} className="copy-row">
                  <div className="row-main">
                    <div className="row-title">{when(c.at)}</div>
                    <div className="row-sub">{c.parts.toLocaleString()} parts · {(c.size / 1024).toFixed(0)} KB{c.reason !== 'Daily' ? ` · ${c.reason}` : ''}</div>
                  </div>
                  <button className="btn small" disabled={!!busy} onClick={() => run('Opening copy…', async () => setRestore({ ...(await openPhoneCopy(c.id!)), file: `Phone copy, ${when(c.at)}` }))}>Restore…</button>
                </li>
              ))}
            </ul>
            <button className="btn ghost wide" disabled={!!busy || !counts?.parts} onClick={() => run('Saving a copy…', async () => { await savePhoneCopy('Saved by hand'); await loadCopies(); setMsg('Copy saved on this phone.') })}>Save a copy now</button>
          </>
        )}
      </div>

      {plan && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Import preview">
          <div className="sheet-card scroll">
            <h2>Import preview</h2>
            <p className="muted small truncate">{plan.file}</p>
            <div className="stats four">
              <div className="stat ok-bg"><strong>{plan.plan.add.length}</strong><span>New</span></div>
              <div className="stat off-bg"><strong>{plan.plan.update.length}</strong><span>Changed</span></div>
              <div className="stat"><strong>{plan.plan.unchanged}</strong><span>Same</span></div>
              <div className={`stat ${plan.plan.errors.length ? 'err-bg' : ''}`}><strong>{plan.plan.errors.length}</strong><span>Skipped</span></div>
            </div>

            {plan.plan.update.length > 0 && (
              <details className="detail-list">
                <summary>What changes ({plan.plan.update.length})</summary>
                <ul>
                  {plan.plan.update.slice(0, 50).map(({ before, after }) => (
                    <li key={before.id}>
                      <strong>{before.partNumber || before.description}</strong>
                      <span className="muted">{describeChange(before, after, s)}</span>
                    </li>
                  ))}
                  {plan.plan.update.length > 50 && <li className="muted">…and {plan.plan.update.length - 50} more</li>}
                </ul>
              </details>
            )}

            {plan.plan.excel.length > 0 && (
              <div className="warn static excel-warn">
                <strong>{plan.plan.excel.length} value{plan.plan.excel.length === 1 ? '' : 's'} look{plan.plan.excel.length === 1 ? 's' : ''} changed by Excel</strong>
                <span className="small block">Excel turns some part numbers into dates (1-8 → 8-Jan), drops leading zeros (0042 → 42) and shortens long numbers (1.23E+11). Check these before importing; to keep them safe in Excel, format those columns as Text.</span>
                <ul className="mini-list">{plan.plan.excel.slice(0, 30).map((w, i) => <li key={i}><span><strong>Row {w.line}</strong> · {w.field}: <span className="mono">{w.value}</span>{w.was ? <> (was <span className="mono">{w.was}</span>)</> : null}</span></li>)}</ul>
              </div>
            )}
            {plan.plan.errors.length > 0 && (
              <details className="detail-list" open>
                <summary className="err-text">Rows that will be skipped ({plan.plan.errors.length})</summary>
                <ul>
                  {plan.plan.errors.slice(0, 50).map((e) => <li key={e.line}><strong>Row {e.line}</strong><span className="muted">{e.message}</span></li>)}
                </ul>
              </details>
            )}

            {plan.plan.notInFile.length > 0 && (
              <label className="check-line">
                <input type="checkbox" checked={deleteMissing} onChange={(e) => setDeleteMissing(e.target.checked)} />
                <span>
                  Also <strong>delete {plan.plan.notInFile.length}</strong> part{plan.plan.notInFile.length === 1 ? '' : 's'} on this phone that {plan.plan.notInFile.length === 1 ? 'is' : 'are'} not in the file
                  <span className="muted small block">Leave unticked to keep them. Deleted parts stay in Trash for 30 days.</span>
                </span>
              </label>
            )}

            <button className="btn primary wide" onClick={doImport} disabled={!!busy || (plan.plan.add.length + plan.plan.update.length === 0 && !(deleteMissing && plan.plan.notInFile.length))}>
              {plan.plan.add.length + plan.plan.update.length === 0 && !deleteMissing ? 'Nothing to import' : 'Import'}
            </button>
            <button className="link center" onClick={() => setPlan(undefined)}>Cancel</button>
          </div>
        </div>
      )}

      {mc && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Maintenance Connection import">
          <div className="sheet-card scroll">
            <h2>Import from Maintenance Connection</h2>
            <p className="muted small truncate">{mc.file} · Inventory tab</p>
            <div className="stats four">
              <div className="stat ok-bg"><strong>{mc.plan.add.length}</strong><span>New</span></div>
              <div className="stat off-bg"><strong>{mc.plan.update.length}</strong><span>{mc.prefer === 'mc' ? 'Updated' : 'Filled in'}</span></div>
              <div className="stat"><strong>{mc.plan.same}</strong><span>Same</span></div>
              <div className={`stat ${mc.plan.skipped.length ? 'err-bg' : ''}`}><strong>{mc.plan.skipped.length}</strong><span>Skipped</span></div>
            </div>
            {mc.plan.add.length > 0 && (
              <div className="stack">
                <span className="label">Put new parts in</span>
                <div className="seg mc-cage">
                  {CAGES.map((c) => <button key={c} className={mc.cage === c ? 'on' : ''} onClick={() => mcReplan(c, mc.prefer)}>{cageName(s, c)}</button>)}
                </div>
                <p className="muted small">They arrive with quantity 0 and no shelf, ready to place and count.</p>
              </div>
            )}
            {mc.plan.update.length + mc.plan.same > 0 && (
              <div className="stack">
                <span className="label">Parts already on this phone ({(mc.plan.update.length + mc.plan.same).toLocaleString()})</span>
                <div className="seg mc-prefer">
                  <button className={mc.prefer === 'phone' ? 'on' : ''} onClick={() => mcReplan(mc.cage, 'phone')}>Keep mine</button>
                  <button className={mc.prefer === 'mc' ? 'on' : ''} onClick={() => mcReplan(mc.cage, 'mc')}>Use MC’s</button>
                </div>
                <p className="muted small">{mc.prefer === 'mc' ? 'MC’s description, model and manufacturer replace yours where MC has one. Quantity, shelf, photos and notes stay.' : 'Only empty fields get filled; your values stay.'}</p>
              </div>
            )}
            {mc.plan.skipped.length > 0 && (
              <details className="detail-list" open>
                <summary className="err-text">Rows that will be skipped ({mc.plan.skipped.length})</summary>
                <ul>{mc.plan.skipped.slice(0, 50).map((e) => <li key={e.line}><strong>Row {e.line}</strong><span className="muted">{e.why}</span></li>)}</ul>
              </details>
            )}
            <button className="btn primary wide" onClick={doMcImport} disabled={!!busy || mc.plan.add.length + mc.plan.update.length === 0}>
              {mc.plan.add.length + mc.plan.update.length === 0 ? 'Nothing to import' : 'Import'}
            </button>
            <button className="link center" onClick={() => setMc(undefined)}>Cancel</button>
          </div>
        </div>
      )}

      {stk && (() => {
        const bins = stk.plan.set.filter((c) => c.bin).length
        const qtys = stk.plan.set.filter((c) => c.qty).length
        const n = stk.plan.set.length + stk.plan.add.length
        return (
          <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="MC shelves and on-hand import">
            <div className="sheet-card scroll">
              <h2>Shelves &amp; on-hand from MC</h2>
              <p className="muted small truncate">{stk.file} · InventoryStockrooms tab</p>
              <div className="stats four">
                <div className="stat off-bg"><strong>{bins}</strong><span>Shelves</span></div>
                <div className="stat off-bg"><strong>{qtys}</strong><span>On-hand</span></div>
                <div className="stat ok-bg"><strong>{stk.plan.add.length}</strong><span>New in cage</span></div>
                <div className={`stat ${stk.plan.skipped.length ? 'err-bg' : ''}`}><strong>{stk.plan.skipped.length}</strong><span>Skipped</span></div>
              </div>
              <div className="seg mc-prefer">
                <button className={stk.prefer === 'phone' ? 'on' : ''} onClick={() => stkReplan('phone')}>Keep mine</button>
                <button className={stk.prefer === 'mc' ? 'on' : ''} onClick={() => stkReplan('mc')}>Use MC’s</button>
              </div>
              <p className="muted small">{stk.prefer === 'mc' ? 'MC’s Bin and OnHand replace the phone’s wherever MC has them.' : 'Only parts with no shelf get MC’s Bin, and only never-counted parts at 0 get MC’s OnHand.'} Stockrooms match cages by the IDs in Settings. {stk.plan.same ? `${stk.plan.same} already match.` : ''}</p>
              {stk.plan.add.length > 0 && <p className="muted small">“New in cage”: MC stocks a Part # in a cage where the phone doesn’t have it yet; a copy is made there.</p>}
              {stk.plan.skipped.length > 0 && (
                <details className="detail-list" open>
                  <summary className="err-text">Rows that will be skipped ({stk.plan.skipped.length})</summary>
                  <ul>{stk.plan.skipped.slice(0, 50).map((e) => <li key={e.line}><strong>Row {e.line}</strong><span className="muted">{e.why}</span></li>)}</ul>
                </details>
              )}
              <button className="btn primary wide" onClick={doStkImport} disabled={!!busy || n === 0}>{n === 0 ? 'Nothing to change' : 'Import'}</button>
              <button className="link center" onClick={() => setStk(undefined)}>Cancel</button>
            </div>
          </div>
        )
      })()}

      {review && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Check big count differences">
          <div className="sheet-card scroll">
            <h2>Check before MC</h2>
            <p className="muted small">{review.rows.length} part{review.rows.length === 1 ? '' : 's'} counted since the last MC file {review.rows.length === 1 ? 'is' : 'are'} off by more than {s.recountOver < 0 ? 10 : s.recountOver}%. These numbers will go to MC as on-hand. Tap one to look at it.</p>
            <ul className="list big-counts">
              {review.rows.map((r) => (
                <li key={r.part.id}>
                  <button className="row simple" onClick={() => { setReview(undefined); go('/part/' + r.part.id) }}>
                    <div className="row-main">
                      <div className="row-title mono">{r.part.partNumber || r.part.description}</div>
                      <div className="row-sub">{cageName(s, r.part.cage)}{r.part.location ? ` · ${r.part.location}` : ''} · was {r.expected}, counted {r.counted}</div>
                    </div>
                    <span className={`count-diff ${r.counted < r.expected ? 'err-text' : 'ok-text'}`}>{r.counted > r.expected ? '+' : ''}{+(r.counted - r.expected).toFixed(3)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button className="btn primary wide" onClick={() => { const o = review.onlyChanges; setReview(undefined); exportForMc(o) }}>They’re right: export</button>
            <button className="link center" onClick={() => setReview(undefined)}>Cancel</button>
          </div>
        </div>
      )}

      {showRetire && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Retire in MC">
          <div className="sheet-card scroll">
            <h2>Retire in Maintenance Connection</h2>
            <p className="muted small">MC has these from an earlier file or import, but this phone no longer does. In MC, set the item inactive, or remove its stockroom row. Then tap Done so they stop showing here.</p>
            <ul className="mini-list retire-list">
              {showRetire.slice(0, 300).map((r) => (
                <li key={`${r.itemId}|${r.room ?? ''}`}><span className="mono">{r.itemId}</span><span className="muted small">{r.why}</span></li>
              ))}
              {showRetire.length > 300 && <li className="muted small">…and {showRetire.length - 300} more (all are in the copied list)</li>}
            </ul>
            <button className="btn wide" onClick={async () => { try { await navigator.clipboard.writeText(retireText(showRetire)); toast('List copied') } catch { toast("Couldn't copy on this device") } }}>Copy list</button>
            <button className="btn primary wide" onClick={() => {
              const done = showRetire
              markRetired(done)
              setShowRetire(undefined)
              toast(`${done.length} marked as retired in MC`)
            }}>Done — retired in MC</button>
            <button className="link center" onClick={() => setShowRetire(undefined)}>Not yet</button>
          </div>
        </div>
      )}

      {oh && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="MC on-hand check">
          <div className="sheet-card scroll">
            <h2>MC on-hand vs this phone</h2>
            <p className="muted small truncate">{oh.file} · InventoryStockrooms tab</p>
            <div className="stats four">
              <div className={`stat ${oh.differ.length ? 'off-bg' : ''}`}><strong>{oh.differ.length}</strong><span>Differ</span></div>
              <div className="stat ok-bg"><strong>{oh.same}</strong><span>Match</span></div>
              <div className="stat"><strong>{oh.onlyMc.length}</strong><span>Only MC</span></div>
              <div className="stat"><strong>{oh.onlyApp.length}</strong><span>Only here</span></div>
            </div>
            {([['differ', 'Different on-hand', oh.differ], ['onlyMc', 'In MC, not on this phone', oh.onlyMc], ['onlyApp', 'On this phone, not in MC', oh.onlyApp]] as const).map(([k, title, list]) => list.length > 0 && (
              <details key={k} className="detail-list oh-list" open={k === 'differ'}>
                <summary>{title} ({list.length})</summary>
                <ul>
                  {list.slice(0, 200).map((r) => (
                    <li key={`${r.itemId}|${r.room}`}>
                      <button className="oh-row" onClick={() => { if (r.partId) { setOh(undefined); go(`/part/${r.partId}`) } }} disabled={!r.partId}>
                        <span><strong className="mono">{r.itemId}</strong> <span className="muted small">{r.room}</span></span>
                        <span className="oh-nums">{k === 'differ' ? <>MC {r.mc} · here <strong>{r.app}</strong></> : k === 'onlyMc' ? `MC ${r.mc}` : `here ${r.app}`}</span>
                      </button>
                    </li>
                  ))}
                  {list.length > 200 && <li className="muted">…and {list.length - 200} more</li>}
                </ul>
              </details>
            ))}
            <p className="muted small">Nothing is changed. Stockrooms match by the IDs in Settings → Maintenance Connection.</p>
            <button className="btn wide" onClick={() => setOh(undefined)}>Done</button>
          </div>
        </div>
      )}

      {restore && (
        <div className="sheet-modal" role="dialog" aria-modal="true" aria-label="Restore backup">
          <div className="sheet-card">
            <h2>Restore backup?</h2>
            <p className="muted small truncate">{restore.file}</p>
            <p>{restore.manifest.noPhotos ? 'Copy' : 'Backup'} from <strong>{when(restore.info.createdAt)}</strong> with <strong>{restore.info.parts.toLocaleString()}</strong> parts{restore.manifest.noPhotos ? '' : <> and <strong>{restore.info.photos.toLocaleString()}</strong> photos</>}.</p>
            {restore.manifest.noPhotos
              ? <div className="warn static">This <strong>replaces the parts list</strong> on this phone ({counts?.parts.toLocaleString()} parts now) with this copy. Photos on the phone are kept. A copy of how things are now is saved first, so you can come back to it.</div>
              : <div className="warn static">This <strong>replaces everything</strong> on this phone ({counts?.parts.toLocaleString()} parts now). A copy of the parts list (no photos) is kept on the phone first; make a full backup if you want the photos too.</div>}
            <button className="btn danger wide" onClick={doRestore} disabled={!!busy}>Replace and restore</button>
            <button className="link center" onClick={() => setRestore(undefined)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}

function describeChange(before: import('../lib/db').Part, after: import('../lib/transfer').CsvPart, s: ReturnType<typeof useSettings>): string {
  const out: string[] = []
  const label: Record<string, string> = { partNumber: 'Part #', description: 'Description', manufacturer: 'Mfr', mfrPartNumber: 'Mfr #', cage: 'Cage', location: 'Location', quantity: 'Qty', uom: 'Unit', notes: 'Notes' }
  for (const k of Object.keys(label) as (keyof typeof label)[]) {
    const a = (before as unknown as Record<string, unknown>)[k]
    const b = (after as unknown as Record<string, unknown>)[k]
    if (a !== b) {
      const fmt = (v: unknown) => (k === 'cage' ? cageName(s, v as '1') : String(v) || '—')
      out.push(k === 'description' || k === 'notes' ? `${label[k]} edited` : `${label[k]} ${fmt(a)} → ${fmt(b)}`)
    }
  }
  return out.join(' · ')
}
