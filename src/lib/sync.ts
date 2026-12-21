/**
 * Two-way sync of the parts CSV with Google Drive, matched by the ID column.
 * Each sync compares three versions of every part: the last one synced (the base), the phone now and Drive now.
 *   changed only on the phone → goes to Drive · changed only on Drive → comes to the phone
 *   changed in both (or deleted in one, edited in the other) → a conflict: the user picks.
 * Safety: a Drive file with unreadable rows stops the sync; values Excel likely mangled and mass deletions
 * from the PC become conflicts too, so nothing like that lands without being seen.
 */
import { useSyncExternalStore } from 'react'
import { db, LOCAL_CHANGE, PART_CHANGED_EVENT, withReason, type Part } from './db'
import { createMaster, fileMeta, findMaster, keepNewest, NeedSignIn, readFile, saveToDrive, signedIn, signIn, whoAmI, writeFile } from './drive'
import { backupFile } from './backup'
import { setPartMachinesByNames } from './machines'
import { getSettings, updateSettings, type Settings } from './settings'
import { trashPart, untrashPart, type Trashed } from './trash'
import { changedOnly, csvFieldsOf, EXCEL_DATE, EXCEL_SCI, FIELDS, parsePartsCsv, partsToCsv, sameCsvFields, type CsvPart } from './transfer'
import { machineNames } from './db'
import { parseCsv, toCsv } from './csv'
import { toast } from './toast'

export interface Conflict { id: string; why: 'both' | 'excel' | 'gone' | 'added'; base?: CsvPart; phone?: CsvPart; drive?: CsvPart }
export interface SyncPlan {
  add: CsvPart[]
  update: { before: Part; after: CsvPart }[]
  remove: string[]
  conflicts: Conflict[]
  /** The user's own columns in the Drive file, and each row's values in them (by ID). The PC owns these: Drive's always win. */
  extraColumns?: string[]
  extras?: Map<string, Record<string, string>>
}

const eq = (a?: CsvPart, b?: CsvPart) => (!a && !b) || (!!a && !!b && sameCsvFields(a, b))
const MANGLED: (keyof CsvPart)[] = ['partNumber', 'mfrPartNumber', 'vendorPn', 'location']

/** The decision for every part. Pure: no reading or writing. Throws if the Drive file can't be read safely. */
export function planSync(baseText: string | undefined, driveText: string, parts: Part[], s: Settings): SyncPlan {
  const parsed = parsePartsCsv(driveText, s)
  if (parsed.missingColumns.length) throw new Error(`The CSV on Drive is missing the column${parsed.missingColumns.length > 1 ? 's' : ''} ${parsed.missingColumns.join(', ')}. Fix it on the PC (or put the column back), then sync again.`)
  if (parsed.errors.length) throw new Error(`The CSV on Drive has rows the app can't read (${parsed.errors.slice(0, 3).map((e) => `row ${e.line}: ${e.message}`).join('; ')}${parsed.errors.length > 3 ? '…' : ''}). Fix them on the PC, then sync again. Nothing was changed.`)
  // Without IDs every row would look new and every part deleted on the PC (losing photos, counts and history).
  if (!parsed.present.includes('id')) throw new Error('The CSV on Drive has no ID column. Put the ID column back (it must stay the first column, named ID), then sync again. Nothing was changed.')
  const base = new Map<string, CsvPart>()
  if (baseText) for (const r of parsePartsCsv(baseText, s).rows) base.set(r.part.id, r.part)
  const up = (id: string) => id.toUpperCase()
  const phone = new Map(parts.map((p) => [up(p.id), csvFieldsOf(p)]))
  // A row added on the PC with no ID gets one from its contents, the same every time this file is read, so a sync
  // that stops before the ID is written back to Drive doesn't add the row again next time.
  const taken = new Set([...base.keys(), ...parsed.rows.filter((r) => r.hadId).map((r) => r.part.id)])
  const twins = new Map<string, number>()
  for (const r of parsed.rows) {
    if (r.hadId) continue
    const key = JSON.stringify(FIELDS.map((f) => r.part[f]))
    const n = twins.get(key) ?? 0
    twins.set(key, n + 1)
    let id = stableId(`${key}#${n}`)
    for (let salt = 1; taken.has(id); salt++) id = stableId(`${key}#${n}#${salt}`)
    taken.add(id)
    r.part.id = id
  }
  const drive = new Map<string, CsvPart>()
  for (const { part, keep } of parsed.rows) {
    const ref = phone.get(part.id) ?? base.get(part.id)
    if (!ref) { drive.set(part.id, part); continue }
    // Columns not in the file, and a blank quantity or unit, mean "not changed here".
    const d: CsvPart = { ...ref }
    for (const f of parsed.present) if (f !== 'id' && !keep?.includes(f)) (d as unknown as Record<string, unknown>)[f] = part[f]
    drive.set(part.id, d)
  }
  const plan: SyncPlan = { add: [], update: [], remove: [], conflicts: [] }
  const byId = new Map(parts.map((p) => [up(p.id), p]))
  for (const id of new Set([...base.keys(), ...phone.keys(), ...drive.keys()])) {
    const b = base.get(id), p = phone.get(id), d = drive.get(id)
    if (eq(p, d)) continue
    if (eq(d, b)) continue // only the phone changed: goes up with the upload
    if (eq(p, b)) {
      // Only Drive changed.
      if (!d) { plan.remove.push(byId.get(id)?.id ?? id); continue }
      const was = p ?? b
      const mangled = MANGLED.some((f) => {
        const v = String(d[f] ?? '')
        if (was && String(was[f] ?? '') === v) return false
        const w = String(was?.[f] ?? '')
        return EXCEL_DATE.test(v) || EXCEL_SCI.test(v) || (/^0+\d/.test(w) && w.replace(/^0+/, '') === v)
      })
      if (mangled) plan.conflicts.push({ id, why: 'excel', base: b, phone: p, drive: d })
      else if (!p) plan.add.push(d)
      else plan.update.push({ before: byId.get(id)!, after: d })
      continue
    }
    plan.conflicts.push({ id, why: 'both', base: b, phone: p, drive: d })
  }
  plan.extraColumns = parsed.extraColumns ?? []
  plan.extras = new Map(parsed.rows.map((r) => [r.part.id, r.extras ?? {}]))
  // A PC edit that would delete a big share of the parts, or every part (an emptied file), is asked about, not done.
  if ((plan.remove.length > 20 && plan.remove.length > parts.length / 4) || (plan.remove.length && plan.remove.length >= parts.length)) {
    for (const id of plan.remove) plan.conflicts.push({ id, why: 'gone', base: base.get(up(id)), phone: phone.get(up(id)) })
    plan.remove = []
    // Many deleted and new ones added at once is how changed or cleared IDs look: ask about the new rows too,
    // so keeping this phone's parts doesn't also add the PC's copies of them.
    for (const d of plan.add) plan.conflicts.push({ id: d.id, why: 'added', drive: d })
    plan.add = []
  }
  // A part "deleted" on the PC and one "added" there with the same Part # and cage is one part whose ID was lost
  // (cleared or retyped in Excel): ask, rather than delete it (photos, counts, history) and add a copy.
  const key = (c?: { partNumber: string; cage: string }) => (c?.partNumber.trim() ? c.partNumber.trim().toUpperCase() + '|' + c.cage : '')
  const removedKey = (id: string) => key(phone.get(up(id)))
  const addedKeys = new Set(plan.add.map(key).filter(Boolean))
  const lost = new Set(plan.remove.map(removedKey).filter((k) => k && addedKeys.has(k)))
  if (lost.size) {
    for (const id of plan.remove.filter((id) => lost.has(removedKey(id)))) plan.conflicts.push({ id, why: 'gone', base: base.get(up(id)), phone: phone.get(up(id)) })
    for (const d of plan.add.filter((d) => lost.has(key(d)))) plan.conflicts.push({ id: d.id, why: 'added', drive: d })
    plan.remove = plan.remove.filter((id) => !lost.has(removedKey(id)))
    plan.add = plan.add.filter((d) => !lost.has(key(d)))
  }
  return plan
}

/** An ID in newId()'s format (12 upper-case base-36 characters) made from `text`: the same text gives the same ID. */
function stableId(text: string): string {
  // cyrb53: a small 53-bit string hash; 48 of its bits become the 6 bytes newId() would have drawn.
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const bytes = [h1 >>> 24, (h1 >>> 16) & 255, (h1 >>> 8) & 255, h1 & 255, (h2 >>> 8) & 255, h2 & 255]
  return bytes.map((b) => b.toString(36).padStart(2, '0')).join('').toUpperCase()
}

// ---------- Copies of files in Drive ----------

/** Puts a copy of a file the user just saved in "Inventory App/<sub>", keeping the newest `keep`. Returns a line for the screen ('' when Drive is off). */
export async function copyToDrive(sub: string, name: string, blob: Blob, keep: number): Promise<string> {
  if (!getSettings().driveOn) return ''
  if (!signedIn()) return ' Not copied to Drive: Google’s sign-in ran out (Reconnect, then export again).'
  try {
    await saveToDrive(sub, name, blob)
    await keepNewest(sub, keep).catch(() => undefined)
    return ` Copy in Drive: Inventory App › ${sub}.`
  } catch (e) {
    if (e instanceof NeedSignIn) { set({ status: 'signin' }); return ' Not copied to Drive: Google’s sign-in ran out (Reconnect, then export again).' }
    return ` Not copied to Drive: ${(e as Error).message}`
  }
}

/** The full backup (parts, photos, counts…) into "Inventory App › Backups", keeping the newest 4. Returns what happened, for the screen. */
let backingUp = false
export async function backupToDrive(onProgress?: (done: number, total: number) => void): Promise<string> {
  if (backingUp) return 'A backup to Drive is already running.'
  if (!signedIn()) { set({ status: 'signin' }); throw new Error('Google’s sign-in ran out. Tap Reconnect, then back up again.') }
  backingUp = true
  try {
    const { blob, name, locked } = await backupFile(getSettings(), onProgress)
    await saveToDrive('Backups', name, blob)
    await keepNewest('Backups', 4).catch(() => undefined)
    const now = Date.now()
    updateSettings({ driveBackupAt: now, lastBackupAt: now })
    return `${locked ? 'Locked backup' : 'Backup'} saved to Drive: Inventory App › Backups (${(blob.size / 1024 / 1024).toFixed(1)} MB). The newest 4 are kept.`
  } finally {
    backingUp = false
  }
}

const WEEK = 7 * 864e5
let backupRetryAt = 0
/** Once a week, on Wi-Fi, when the weekly backup is on: done quietly, with a note when it's saved. */
async function maybeBackup() {
  const s = getSettings()
  const conn = (navigator as Navigator & { connection?: { type?: string; saveData?: boolean } }).connection
  if (!s.driveOn || !s.driveBackup || backingUp || Date.now() < backupRetryAt || Date.now() - (s.driveBackupAt ?? 0) < WEEK) return
  if (conn?.type === 'cellular' || conn?.saveData) return // wait for Wi-Fi
  try {
    toast(await backupToDrive(), undefined, 6000)
  } catch (e) {
    backupRetryAt = Date.now() + 6 * 3600_000
    if (e instanceof NeedSignIn) set({ status: 'signin' })
    else toast(`Weekly backup to Drive didn’t finish (${(e as Error).message}). It will try again later.`, undefined, 6000)
  }
}

// ---------- What the PC changed ----------

/** One sync that changed parts on this phone: which ones, and how. Newest first, last 20 kept (db.kv). */
export interface PcChange { at: number; added: { id: string; pn: string; desc: string }[]; changed: { id: string; pn: string; desc: string; fields: (keyof CsvPart)[] }[]; removed: { id: string; pn: string; desc: string }[] }
const LOG = 'syncLog'
export const readPcLog = async () => ((await db.kv.get(LOG))?.value as PcChange[] | undefined) ?? []
async function logPcChange(c: PcChange) {
  if (!c.added.length && !c.changed.length && !c.removed.length) return
  await db.kv.put({ key: LOG, value: [c, ...(await readPcLog())].slice(0, 20) })
}

/** Changed fields between two versions, for the conflict screen. */
export function differing(a?: CsvPart, b?: CsvPart): (keyof CsvPart)[] {
  if (!a || !b) return []
  return FIELDS.filter((f) => a[f] !== b[f])
}

// ---------- State the screens show ----------

export type Status = 'off' | 'idle' | 'syncing' | 'signin' | 'conflicts' | 'error'
export interface SyncState { status: Status; message?: string; conflicts?: Conflict[] }
let state: SyncState = { status: getSettings().driveOn ? 'idle' : 'off' }
const listeners = new Set<() => void>()
const set = (s: SyncState) => { state = s; listeners.forEach((l) => l()) }
export const useSync = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state)
export const syncState = () => state

/** Unsynced phone changes since the last sync. */
export const hasLocalChanges = () => Number(localStorage.getItem(LOCAL_CHANGE) ?? 0) > (getSettings().lastSyncAt ?? 0)

// Screens showing "changes waiting" re-render shortly after a phone edit (at most every 0.4 s).
let poke: ReturnType<typeof setTimeout> | undefined
window.addEventListener(PART_CHANGED_EVENT, () => { poke ??= setTimeout(() => { poke = undefined; set({ ...state }) }, 400) })

/** The tab bar's status dot: green in sync, amber waiting, red needs you; none when Drive is off. */
export type Dot = { tone: 'ok' | 'wait' | 'bad'; label: string }
export function driveDot(st: SyncState): Dot | undefined {
  if (!getSettings().driveOn || st.status === 'off') return undefined
  if (st.status === 'conflicts') return { tone: 'bad', label: 'Drive sync: parts need you to pick' }
  if (st.status === 'error') return { tone: 'bad', label: 'Drive sync: last sync didn’t finish' }
  if (st.status === 'signin') return { tone: 'wait', label: 'Drive sync: tap Reconnect' }
  if (st.status === 'syncing') return { tone: 'wait', label: 'Drive sync: syncing' }
  if (hasLocalChanges()) return { tone: 'wait', label: 'Drive sync: changes waiting' }
  return { tone: 'ok', label: 'Drive: in sync' }
}

const BASE = 'syncBase'
const readBase = async () => (await db.kv.get(BASE))?.value as string | undefined
const saveBase = (text: string) => db.kv.put({ key: BASE, value: text })
export const clearSyncBase = () => db.kv.delete(BASE)

// Held between finding conflicts and the user's choices.
let pending: { driveText: string; modified: string; fileId: string } | undefined

// ---------- Doing it ----------

let running: Promise<void> | undefined

/** Connect (a tap): sign in, find or make the CSV on Drive, then sync. */
export async function connect(): Promise<void> {
  await signIn(getSettings().driveEmail)
  updateSettings({ driveOn: true, driveEmail: (await whoAmI().catch(() => undefined)) ?? getSettings().driveEmail })
  await syncNow()
}

/** Reconnect after the hour-long sign-in ran out (a tap), then sync. */
export async function reconnect(): Promise<void> {
  await signIn(getSettings().driveEmail)
  await syncNow()
}

export function disconnect(): void {
  updateSettings({ driveOn: false })
  pending = undefined
  set({ status: 'off' })
}

export function syncNow(): Promise<void> {
  running ??= run().finally(() => { running = undefined })
  return running
}

async function run(choices?: Record<string, 'phone' | 'drive'>): Promise<void> {
  const s = getSettings()
  if (!s.driveOn) return
  if (!signedIn()) { set({ status: 'signin' }); return }
  set({ ...state, status: 'syncing', message: undefined })
  // Parts this run deleted because the PC deleted them, across every attempt: Undo is offered for them however the run ends.
  const removed: Trashed[] = []
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const file = await findMaster(s.driveFileId)
      // Phone edits after this moment aren't in what gets uploaded, so they still count as waiting.
      let snapAt = Date.now() - 1
      if (!file) {
        const parts = await db.parts.toArray()
        // First sync, or the file was deleted on Drive: the phone's list becomes the master.
        const text = partsToCsv(parts, getSettings())
        const made = await createMaster(text)
        await saveBase(text)
        done(made.id, made.modifiedTime, snapAt)
        return
      }
      // Choices were made against the version shown; if the PC saved a newer one since, ask again.
      if (choices && pending && file.modifiedTime !== pending.modified) choices = undefined
      const driveText = await readFile(file.id)
      const base = await readBase()
      // Read the phone's parts after the download: one counted or edited while it ran must not be seen as it was before.
      const plan = planSync(base, driveText, await db.parts.toArray(), getSettings())
      // A conflict that turned up after the picks were made hasn't been picked: ask again rather than guess.
      if (choices && plan.conflicts.some((c) => !(c.id in choices!))) choices = undefined
      if (plan.conflicts.length && !choices) {
        pending = { driveText, modified: file.modifiedTime, fileId: file.id }
        set({ status: 'conflicts', conflicts: plan.conflicts })
        return
      }
      removed.push(...(await applyToPhone(plan, choices)))
      await applyExtras(plan)
      snapAt = Date.now() - 1
      const text = partsToCsv(await db.parts.toArray(), getSettings())
      // (Browsers drop the BOM when reading a file, so compare without it.)
      if (text.replace(/^\ufeff/, '') !== driveText.replace(/^\ufeff/, '')) {
        // Someone saved a new version on the PC while this ran: start over with it.
        const now = await fileMeta(file.id)
        if (!now) continue
        if (now.modifiedTime !== file.modifiedTime) { choices = undefined; continue }
        const wrote = await writeFile(file.id, text)
        await saveBase(text)
        done(file.id, wrote.modifiedTime, snapAt)
      } else {
        await saveBase(text)
        done(file.id, file.modifiedTime, snapAt)
      }
      return
    }
    throw new Error('The CSV on Drive kept changing while syncing. Try again in a minute.')
  } catch (e) {
    if (e instanceof NeedSignIn) set({ status: 'signin' })
    else set({ status: 'error', message: (e as Error).message })
  } finally {
    // Also when the upload failed or the run started over: the deletions on the phone have already happened.
    if (removed.length) {
      toast(`Drive sync removed ${removed.length} part${removed.length === 1 ? '' : 's'} deleted on the PC (kept in Trash for 30 days)`, {
        label: 'Undo',
        run: async () => { for (const r of removed) await untrashPart(r); await forgetInBase(removed.map((r) => r.d.part.id)); syncNow() },
      }, 12000)
    }
  }
}

/** Drops parts from the last synced copy, so parts brought back by Undo count as phone changes (sent to Drive), not as PC deletions to apply again. */
async function forgetInBase(ids: string[]) {
  const text = await readBase()
  if (!text) return
  const rows = parseCsv(text)
  const col = rows[0]?.indexOf('ID') ?? -1
  if (col === -1) return
  const drop = new Set(ids.map((id) => id.toUpperCase()))
  const kept = rows.filter((r, i) => i === 0 || !drop.has((r[col] ?? '').trim().toUpperCase()))
  if (kept.length < rows.length) await saveBase(toCsv(kept))
}

function done(fileId: string, modified: string, snapAt: number) {
  pending = undefined
  updateSettings({ driveFileId: fileId, driveModified: modified, lastSyncAt: snapAt, lastExportAt: Date.now() })
  set({ status: 'idle' })
  if (hasLocalChanges()) { clearTimeout(timer); timer = setTimeout(() => void syncNow(), 3000) }
}

/** Drive's changes onto the phone (plus conflicts the user gave to Drive). Returns deleted parts, for undo. */
async function applyToPhone(plan: SyncPlan, choices?: Record<string, 'phone' | 'drive'>): Promise<Trashed[]> {
  const add = [...plan.add]
  const update = [...plan.update]
  const remove = [...plan.remove]
  if (choices) {
    const byId = new Map((await db.parts.toArray()).map((p) => [p.id.toUpperCase(), p]))
    for (const c of plan.conflicts) {
      if (choices[c.id] !== 'drive') continue
      if (!c.drive) remove.push(byId.get(c.id.toUpperCase())?.id ?? c.id)
      else if (!c.phone || !byId.has(c.id.toUpperCase())) add.push(c.drive)
      else update.push({ before: byId.get(c.id.toUpperCase())!, after: c.drive })
    }
  }
  if (!add.length && !update.length && !remove.length) return []
  const now = Date.now()
  const removed: Trashed[] = []
  await withReason('Drive sync', async () => {
    await db.transaction('rw', db.parts, db.history, async () => {
      if (add.length) await db.parts.bulkAdd(add.map((p) => ({ ...p, hasPhoto: false, createdAt: now, updatedAt: now })))
      // Only the fields Drive changed, so nothing else saved on the phone meanwhile (a loan, a photo) is put back.
      if (update.length) await db.parts.bulkUpdate(update.map(({ before, after }) => ({ key: before.id, changes: { ...changedOnly(before, after), updatedAt: now } })))
    })
    for (const id of remove) {
      const t = await trashPart(id)
      if (t) removed.push(t)
    }
  })
  // "Where used" is the machine list: keep the machine links in step where Drive changed it.
  const sameMachines = (a: string, b: string) => machineNames(a).map((x) => x.toLowerCase()).sort().join('\n') === machineNames(b).map((x) => x.toLowerCase()).sort().join('\n')
  for (const p of add) if (machineNames(p.whereUsed).length) await setPartMachinesByNames(p.id, p.whereUsed)
  for (const { before, after } of update) if (!sameMachines(before.whereUsed ?? '', after.whereUsed)) await setPartMachinesByNames(before.id, after.whereUsed)
  await logPcChange({
    at: now,
    added: add.map((p) => ({ id: p.id, pn: p.partNumber, desc: p.description })),
    changed: update.map(({ before, after }) => ({ id: before.id, pn: after.partNumber, desc: after.description, fields: differing(csvFieldsOf(before), after) })).filter((c) => c.fields.length),
    removed: removed.map(({ d: { part: p } }) => ({ id: p.id, pn: p.partNumber, desc: p.description })),
  })
  return removed
}

/** The user's own CSV columns: take the Drive file's column list and every row's values from it. */
async function applyExtras(plan: SyncPlan) {
  const cols = plan.extraColumns ?? []
  if ((getSettings().extraColumns ?? []).join('\n') !== cols.join('\n')) updateSettings({ extraColumns: cols })
  const same = (a: Record<string, string> = {}, b: Record<string, string> = {}) => cols.every((c) => (a[c] ?? '') === (b[c] ?? '')) && Object.keys(a).every((k) => cols.includes(k))
  const changes: { id: string; extra: Record<string, string> | undefined }[] = []
  for (const p of await db.parts.toArray()) {
    const want = plan.extras?.get(p.id.toUpperCase())
    if (!want) {
      // Not in the Drive file (new on this phone): just drop values of columns that no longer exist.
      if (p.extra && !same(Object.fromEntries(Object.entries(p.extra).filter(([k]) => cols.includes(k))), p.extra)) changes.push({ id: p.id, extra: Object.fromEntries(Object.entries(p.extra).filter(([k]) => cols.includes(k))) })
      continue
    }
    if (!same(p.extra, want)) changes.push({ id: p.id, extra: Object.keys(want).length ? want : undefined })
  }
  if (!changes.length) return
  const now = Date.now()
  await withReason('Drive sync', () => db.transaction('rw', db.parts, db.history, async () => {
    for (const c of changes) await db.parts.update(c.id, { extra: c.extra, updatedAt: now })
  }))
}

/** The user's picks for every conflict ('phone' or 'drive'), then the rest of the sync. */
export async function resolve(choices: Record<string, 'phone' | 'drive'>): Promise<void> {
  // A sync already under way (started by an edit or by coming back to the app) finishes first, or the picks would be lost.
  while (running) await running
  if (!pending) return syncNow()
  running ??= run(choices).finally(() => { running = undefined })
  return running
}

// ---------- Automatic ----------

let started = false
let timer: ReturnType<typeof setTimeout> | undefined

/** Syncs by itself: soon after a change on the phone, when the app comes back to the front, and every few minutes. */
export function startAutoSync(): void {
  if (started) return
  started = true
  const tick = async () => {
    const s = getSettings()
    if (!s.driveOn || state.status === 'conflicts' || state.status === 'syncing' || !navigator.onLine) return
    if (!signedIn()) { if (hasLocalChanges() || state.status !== 'signin') set({ status: 'signin' }); return }
    if (state.status === 'idle') void maybeBackup()
    if (hasLocalChanges() || state.status === 'error') return void syncNow()
    // Nothing to send: only look at Drive's version stamp (cheap) and sync if the PC saved a new one.
    try {
      const f = s.driveFileId ? await fileMeta(s.driveFileId) : undefined
      if (!f || f.modifiedTime !== s.driveModified) syncNow()
    } catch (e) {
      if (e instanceof NeedSignIn) set({ status: 'signin' })
    }
  }
  window.addEventListener(PART_CHANGED_EVENT, () => { clearTimeout(timer); timer = setTimeout(tick, 20_000) })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick() })
  window.addEventListener('online', tick)
  setInterval(tick, 5 * 60_000)
  setTimeout(tick, 3000)
}
