import { findFrame } from './sizes'
import { db, type MachineMedia, type PlateKey } from './db'
import { processPhoto } from './image'

export async function addMachinePhoto(machineId: string, file: Blob): Promise<void> {
  const { full, thumb } = await processPhoto(file)
  await db.machineMedia.add({ machineId, kind: 'photo', name: 'Photo', blob: full, thumb, type: full.type || 'image/jpeg', size: full.size, createdAt: Date.now() })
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

/** Nameplate labels, longest first, and the rating each names. */
const PLATE_LABELS: [string, PlateKey | 'kw'][] = [
  ['SERVICE FACTOR', 'sf'], ['SERV FACT', 'sf'], ['F L AMPS', 'amps'], ['FL AMPS', 'amps'], ['F L A', 'amps'], ['FLA', 'amps'], ['AMPERES', 'amps'], ['AMPS', 'amps'], ['AMP', 'amps'], ['A', 'amps'],
  ['VOLTAGE', 'volts'], ['VOLTS', 'volts'], ['VOLT', 'volts'], ['VAC', 'volts'], ['V', 'volts'],
  ['R P M', 'rpm'], ['RPM', 'rpm'], ['H P', 'hp'], ['HP', 'hp'], ['KW', 'kw'],
  ['HERTZ', 'hz'], ['CYCLES', 'hz'], ['CYCLE', 'hz'], ['HZ', 'hz'], ['PHASE', 'phase'], ['PH', 'phase'], ['Ø', 'phase'], ['S F', 'sf'], ['SF', 'sf'],
]

/**
 * Reads HP, RPM, volts, amps, Hz, phase and service factor off nameplate text. Plates put the label
 * before the number ("HP 5") or after it ("5 HP"), sometimes both on one plate, so the text is read
 * as a row of labels and numbers and each label takes the number right next to it, left to right.
 */
export function plateFields(text: string): Partial<Record<PlateKey, string>> {
  const t = text.toUpperCase().replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)([A-ZØ])/g, '$1 $2').replace(/([A-Z])\.?(\d)/g, '$1 $2').replace(/\./g, (m, i: number, all: string) => (/\d/.test(all[i - 1] ?? '') && /\d/.test(all[i + 1] ?? '') ? m : ' '))
  type Tok = { label?: PlateKey | 'kw'; num?: string }
  const toks: Tok[] = []
  const words = t.split(/[\s:,;|]+/).filter(Boolean)
  for (let i = 0; i < words.length; ) {
    // Longest label made of the next 1–3 words ("F L AMPS", "SERVICE FACTOR").
    let hit: [number, PlateKey | 'kw'] | undefined
    for (const n of [3, 2, 1]) {
      const w = words.slice(i, i + n).join(' ')
      const l = PLATE_LABELS.find(([name]) => name === w)
      if (l) { hit = [n, l[1]]; break }
    }
    if (hit) { toks.push({ label: hit[1] }); i += hit[0]; continue }
    // A number, a range or a pair: 5, 1/2, 230/460, 208-230/460, 13.2/6.6.
    const w = words[i]
    if (/^\d+(?:\.\d+)?(?:[-/]\d+(?:\.\d+)?)*$/.test(w)) toks.push({ num: w })
    else toks.push({})
    i++
  }
  const out: Partial<Record<PlateKey | 'kw', string>> = {}
  for (let i = 0; i < toks.length - 1; i++) {
    const [a, b] = [toks[i], toks[i + 1]]
    // "5 HP" only when the number isn't right after some other word ("SER 1234 HP 5": 1234 is the serial).
    const before = toks[i - 1]
    const numFirstOk = !before || !!before.label || !!before.num
    const pair = a.label && b.num ? { k: a.label, v: b.num } : a.num && b.label && numFirstOk ? { k: b.label, v: a.num } : undefined
    if (!pair || out[pair.k] || !plausible(pair.k, pair.v)) continue
    out[pair.k] = pair.v
    i++ // both tokens used
  }
  const { kw, ...rest } = out
  if (!rest.hp && kw) rest.hp = `${kw} kW`
  return rest
}

/** Rules out numbers that can't be that rating (a part # read as RPM). */
function plausible(k: PlateKey | 'kw', v: string): boolean {
  const n = parseFloat(v)
  if (k === 'rpm') return n >= 100 && n <= 40000
  if (k === 'hz') return /^(50|60|50\/60)$/.test(v)
  if (k === 'phase') return v === '1' || v === '3'
  if (k === 'sf') return n >= 1 && n < 2
  if (k === 'volts') return n >= 6 && n <= 15000
  if (k === 'hp' || k === 'kw') return n > 0 && n < 5000
  return n > 0 && n < 10000
}

/** Reads make / model / serial off nameplate text. */
export function nameplateFields(lines: string[], manufacturer?: string): { make?: string; model?: string; serial?: string; frame?: string; plate: Partial<Record<PlateKey, string>> } {
  const text = lines.join('\n')
  const grab = (re: RegExp) => re.exec(text)?.[1]?.replace(/[.,;:]+$/, '')
  const model = grab(/\b(?:MODEL|MOD|M\/N|CAT(?:ALOG)?\.?\s*(?:NO|#)?|SPEC|TYPE)\.?\s*(?:NO\.?|#)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-/.]{2,})/i)
  const serial = grab(/\b(?:SERIAL|SER|S\/N|SN)\.?\s*(?:NO\.?|#)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-]{3,})/i)
  const frame = findFrame(text)?.code
  return { make: manufacturer, model, serial, frame, plate: plateFields(text) }
}
