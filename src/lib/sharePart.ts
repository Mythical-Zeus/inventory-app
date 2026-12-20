import { db, splitAlts, type Part } from './db'
import { toJpeg } from './image'
import { toast } from './toast'

export function partText(p: Part, cage: string): string {
  const lines = [
    [p.partNumber, p.description].filter(Boolean).join(' — '),
    p.manufacturer || p.mfrPartNumber ? `Mfr: ${[p.manufacturer, p.mfrPartNumber].filter(Boolean).join(' ')}` : '',
    splitAlts(p.altNumbers).length ? `Also: ${splitAlts(p.altNumbers).join(', ')}` : '',
    `Location: ${[cage, p.location].filter(Boolean).join(' · ')}`,
    `On hand: ${p.quantity} ${p.uom}`,
    p.whereUsed ? `Used on: ${p.whereUsed}` : '',
    p.vendor ? `Vendor: ${[p.vendor, p.vendorPn].filter(Boolean).join(' #')}` : '',
    p.specUrl ? `Spec: ${p.specUrl}` : '',
  ]
  return lines.filter(Boolean).join('\n')
}

/** Text + photo to Android's share sheet (SMS, email, Teams…); copies the text if sharing isn't available. */
export async function sharePart(p: Part, cage: string): Promise<void> {
  const text = partText(p, cage)
  const photo = p.hasPhoto ? await db.photos.get(p.id) : undefined
  const files = photo ? [new File([await toJpeg(photo.full).catch(() => photo.full)], `${(p.partNumber || 'part').replace(/[^\w.-]+/g, '_')}.jpg`, { type: 'image/jpeg' })] : []
  try {
    if (files.length && navigator.canShare?.({ files, text })) return await navigator.share({ files, text, title: p.partNumber })
    if (navigator.share) return await navigator.share({ text, title: p.partNumber })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
  }
  try {
    await navigator.clipboard.writeText(text)
    toast('Part details copied')
  } catch {
    toast("Couldn't share or copy on this device")
  }
}
