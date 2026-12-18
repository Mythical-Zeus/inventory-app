import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { Icon } from '../components/Thumb'
import { inspectBackup, makeBackup, restoreBackup } from '../lib/backup'
import { db } from '../lib/db'
import { shareOrDownload, stamp } from '../lib/files'
import { back } from '../lib/router'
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
    const blob = await makeBackup(s, (d, t) => setBusy(`Adding photos ${d}/${t}…`))
    const r = await shareOrDownload(blob, `parts-backup_${stamp()}.zip`, 'Parts backup')
    if (r !== 'cancelled') {
      updateSettings({ lastBackupAt: Date.now() })
      setMsg(`Backup ${r === 'shared' ? 'shared' : 'saved to Downloads'} (${(blob.size / 1024 / 1024).toFixed(1)} MB).`)
    }
  })

  const pickZip = (file?: File) => file && run('Reading backup…', async () => {
    setRestore({ ...(await inspectBackup(file)), file: file.name })
  })

  const doRestore = () => restore && run('Restoring…', async () => {
    await restoreBackup(restore.entries, restore.manifest, (d, t) => setBusy(`Restoring photos ${d}/${t}…`))
    setMsg(`Restored ${restore.info.parts} parts and ${restore.info.photos} photos.`)
    setRestore(undefined)
  })

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/settings')} aria-label="Back"><Icon name="back" /></button>
        <h1>Import & export</h1>
      </header>

      {msg && <div className="note ok-note">{msg}</div>}
      {busy && <div className="note">{busy}</div>}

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

      <h2 className="section-title">Full backup with photos</h2>
      <div className="card stack">
        <p className="muted small">Everything on this phone in one .zip: parts, photos, count history and settings. Use it to move to a new phone or recover after Chrome data is cleared.</p>
        <button className="btn wide" onClick={backup} disabled={!!busy || (!counts?.parts && !counts?.machines)}>
          <Icon name="upload" size={18} /> Make backup ({(counts?.photos ?? 0).toLocaleString()} photo{counts?.photos === 1 ? "" : "s"})
        </button>
        <button className="btn ghost wide" onClick={() => zipInput.current?.click()} disabled={!!busy}>
          Restore from backup…
        </button>
        <div className="muted small center">Last backup: {when(s.lastBackupAt)}</div>
        <input ref={zipInput} type="file" accept=".zip,application/zip" hidden onChange={(e) => { pickZip(e.target.files?.[0]); e.target.value = '' }} />
      </div>

      {plan && (
        <div className="sheet-modal" role="dialog" aria-label="Import preview">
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
                  <span className="muted small block">Leave unticked to keep them.</span>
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

      {restore && (
        <div className="sheet-modal" role="dialog" aria-label="Restore backup">
          <div className="sheet-card">
            <h2>Restore backup?</h2>
            <p className="muted small truncate">{restore.file}</p>
            <p>Backup from <strong>{when(restore.info.createdAt)}</strong> with <strong>{restore.info.parts.toLocaleString()}</strong> parts and <strong>{restore.info.photos.toLocaleString()}</strong> photos.</p>
            <div className="warn static">This <strong>replaces everything</strong> on this phone ({counts?.parts.toLocaleString()} parts now). It can't be undone — make a backup first if unsure.</div>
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
