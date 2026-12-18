import { findFrame } from './sizes'
import { db, type MachineMedia } from './db'
import { processPhoto } from './image'

export async function addMachinePhoto(machineId: string, file: Blob): Promise<void> {
  const { full, thumb } = await processPhoto(file)
  await db.machineMedia.add({ machineId, kind: 'photo', name: 'Photo', blob: full, thumb, type: 'image/jpeg', size: full.size, createdAt: Date.now() })
}

export async function addMachineFile(machineId: string, file: File): Promise<void> {
  await db.machineMedia.add({ machineId, kind: 'file', name: file.name || 'File', blob: file, type: file.type, size: file.size, createdAt: Date.now() })
}

export async function addMachineLink(machineId: string, name: string, url: string): Promise<void> {
  const u = /^[a-z]+:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`
  await db.machineMedia.add({ machineId, kind: 'link', name: name.trim() || new URL(u).hostname, url: u, createdAt: Date.now() })
}

export async function removeMedia(id: number): Promise<MachineMedia | undefined> {
  const m = await db.machineMedia.get(id)
  if (m) await db.machineMedia.delete(id)
  return m
}

/** Opens a stored file: pictures and PDFs in a new tab, other files are saved so the phone can open them. */
export function openMedia(m: MachineMedia): void {
  if (m.kind === 'link' && m.url) { window.open(m.url, '_blank', 'noopener'); return }
  if (!m.blob) return
  const url = URL.createObjectURL(m.blob)
  const a = document.createElement('a')
  a.href = url
  if (m.type?.startsWith('image/') || m.type === 'application/pdf') a.target = '_blank'
  else a.download = m.name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function shareMedia(m: MachineMedia): Promise<boolean> {
  if (!m.blob || !navigator.canShare) return false
  const f = new File([m.blob], m.name, { type: m.type || 'application/octet-stream' })
  if (!navigator.canShare({ files: [f] })) return false
  try { await navigator.share({ files: [f], title: m.name }); return true } catch { return false }
}

export const fileSize = (n = 0) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

/** Reads make / model / serial off nameplate text. */
export function nameplateFields(lines: string[], manufacturer?: string): { make?: string; model?: string; serial?: string; frame?: string } {
  const text = lines.join('\n')
  const grab = (re: RegExp) => re.exec(text)?.[1]?.replace(/[.,;:]+$/, '')
  const model = grab(/\b(?:MODEL|MOD|M\/N|CAT(?:ALOG)?\.?\s*(?:NO|#)?|SPEC|TYPE)\.?\s*(?:NO\.?|#)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-/.]{2,})/i)
  const serial = grab(/\b(?:SERIAL|SER|S\/N|SN)\.?\s*(?:NO\.?|#)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-]{3,})/i)
  const frame = findFrame(text)?.code
  return { make: manufacturer, model, serial, frame }
}
