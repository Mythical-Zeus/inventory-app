import { db } from './db'
import { FILE_NAME, FOLDER_NAME } from './drive'
import { drawQr, pdfSafe } from './labels'
import type { Settings } from './settings'

const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`
const day = (t?: number) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'never')

/** A one-page paper "if this phone is lost" sheet: where the backups are, and how to get everything back on a new
 *  phone. Never prints the backup password, only whether one is needed. */
export async function recoveryPdf(s: Settings): Promise<Blob> {
  const [{ jsPDF }, QR] = await Promise.all([import('jspdf'), import('qrcode')])
  const doc = new jsPDF({ unit: 'in', format: 'letter', compress: true })
  doc.setProperties({ title: 'Parts app: recovery page' })
  const app = new URL(import.meta.env.BASE_URL, location.origin).href
  const [parts, photos, machines] = await Promise.all([db.parts.count(), db.photos.count(), db.machines.count()])
  const L = 0.75, W = 7
  let y = 0.9
  const line = (t: string, size = 11, bold = false, gap = 0.06) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size)
    const rows: string[] = doc.splitTextToSize(pdfSafe(t), W - 1.9)
    doc.text(rows, L, y); y += rows.length * size / 72 * 1.25 + gap
  }
  line('If this phone is lost or broken', 20, true, 0.12)
  line(`Printed ${day(Date.now())}. On the phone then: ${plural(parts, 'part')}, ${plural(photos, 'photo')}, ${plural(machines, 'machine')}.`, 10)
  drawQr(doc, QR as never, app, L + W - 1.6, 0.6, 1.6)
  doc.setFontSize(8); doc.text(pdfSafe('Scan to open the app'), L + W - 1.45, 2.3)
  y = Math.max(y, 2.6)
  line('Where the data is', 14, true)
  line(`- Full backups (.zip${s.backupPass ? ' / .locked' : ''}): the Downloads folder of the old phone, or wherever they were shared. Last one: ${day(s.lastBackupAt)}.`)
  if (s.driveOn || s.driveBackup) line(`- Google Drive: folder "${FOLDER_NAME}". The parts list is ${FILE_NAME}${s.driveBackup ? `; weekly backups are in ${FOLDER_NAME} > Backups (last: ${day(s.driveBackupAt)})` : ''}.`)
  else line('- Google Drive sync is off, so nothing is in Drive.')
  line(s.backupPass
    ? '- Backups are locked with a password. It is NOT on this page. Without it a locked backup cannot be opened. Keep it written down somewhere safe.'
    : '- Backups are not locked: anyone with the file can open it.', 11, !!s.backupPass)
  y += 0.15
  line('Getting everything back on a new phone', 14, true)
  for (const [i, t] of [
    `Open ${app} in Chrome (or scan the code above). Menu > Add to Home screen > Install.`,
    'Copy the newest backup file onto the new phone (Downloads, or from Drive).',
    'In the app: More > Import & export > Restore from backup..., pick the file.' + (s.backupPass ? ' Type the backup password.' : ''),
    s.driveOn ? `Turn Google Drive sync back on in Import & export (sign in to the same Google account): ${FILE_NAME} links up again.` : 'Check a few parts and a photo, then make a new backup.',
    'Do a Backup check-up (Import & export) to make sure the new phone makes good backups.',
  ].entries()) line(`${i + 1}. ${t}`)
  y += 0.15
  line('No backup at all? Parts can be brought back from the parts list CSV (Import & export > Import CSV), but photos, counts and notes kept only in the app are lost.', 9)
  doc.setDrawColor(180); doc.line(L, 10.3, L + W, 10.3)
  doc.setFontSize(8); doc.setFont('helvetica', 'normal')
  doc.text(pdfSafe('Keep this page with the shop records. Print a new one after changing the backup password or Drive settings.'), L, 10.5)
  return doc.output('blob')
}
