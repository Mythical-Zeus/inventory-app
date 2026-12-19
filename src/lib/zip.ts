/**
 * Minimal ZIP (stored, no compression) writer and reader.
 * Photos are already JPEG, so compression would gain nothing; storing keeps memory low
 * because the archive is assembled from Blob slices instead of one giant buffer.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const enc = new TextEncoder()

/** MS-DOS date/time, as ZIP stores it. */
function dosStamp(d = new Date()): [number, number] {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  return [time, date]
}

export class ZipWriter {
  private parts: BlobPart[] = []
  private central: Uint8Array<ArrayBuffer>[] = []
  private offset = 0
  private count = 0

  async add(name: string, data: Blob | string): Promise<void> {
    const bytes: Uint8Array<ArrayBuffer> = typeof data === 'string' ? enc.encode(data) : new Uint8Array(await data.arrayBuffer())
    const nameBytes = enc.encode(name)
    const crc = crc32(bytes)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // UTF-8 names
    const [time, date] = dosStamp()
    local.setUint16(10, time, true)
    local.setUint16(12, date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, bytes.length, true)
    local.setUint32(22, bytes.length, true)
    local.setUint16(26, nameBytes.length, true)
    this.parts.push(local.buffer, nameBytes, bytes)

    const cd = new DataView(new ArrayBuffer(46))
    cd.setUint32(0, 0x02014b50, true)
    cd.setUint16(4, 20, true)
    cd.setUint16(6, 20, true)
    cd.setUint16(8, 0x0800, true)
    cd.setUint16(12, time, true)
    cd.setUint16(14, date, true)
    cd.setUint32(16, crc, true)
    cd.setUint32(20, bytes.length, true)
    cd.setUint32(24, bytes.length, true)
    cd.setUint16(28, nameBytes.length, true)
    cd.setUint32(42, this.offset, true)
    const entry = new Uint8Array(46 + nameBytes.length)
    entry.set(new Uint8Array(cd.buffer), 0)
    entry.set(nameBytes, 46)
    this.central.push(entry)

    this.offset += 30 + nameBytes.length + bytes.length
    this.count++
  }

  finish(): Blob {
    const cdSize = this.central.reduce((n, e) => n + e.length, 0)
    const end = new DataView(new ArrayBuffer(22))
    end.setUint32(0, 0x06054b50, true)
    end.setUint16(8, this.count, true)
    end.setUint16(10, this.count, true)
    end.setUint32(12, cdSize, true)
    end.setUint32(16, this.offset, true)
    return new Blob([...this.parts, ...this.central, end.buffer], { type: 'application/zip' })
  }
}

export interface ZipEntry { name: string; blob: Blob }

/** Reads a ZIP: stored (backups made by ZipWriter) or deflated (Excel files). */
export async function readZip(file: Blob): Promise<Map<string, Blob>> {
  const tailLen = Math.min(file.size, 22 + 65535)
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer())
  let eocd = -1
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('Not a backup file (no ZIP directory found).')
  const count = tail.getUint16(eocd + 10, true)
  const cdSize = tail.getUint32(eocd + 12, true)
  const cdOffset = tail.getUint32(eocd + 16, true)
  const cd = new DataView(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer())
  const dec = new TextDecoder()
  const out = new Map<string, Blob>()
  let p = 0
  for (let n = 0; n < count; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('Backup file is damaged.')
    const method = cd.getUint16(p + 10, true)
    const size = cd.getUint32(p + 20, true)
    const nameLen = cd.getUint16(p + 28, true)
    const extraLen = cd.getUint16(p + 30, true)
    const commentLen = cd.getUint16(p + 32, true)
    const localOffset = cd.getUint32(p + 42, true)
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen))
    if (method !== 0 && method !== 8) throw new Error('This ZIP uses a compression the app cannot read.')
    const lh = new DataView(await file.slice(localOffset, localOffset + 30).arrayBuffer())
    const dataStart = localOffset + 30 + lh.getUint16(26, true) + lh.getUint16(28, true)
    const raw = file.slice(dataStart, dataStart + size)
    // Deflated entries (Excel .xlsx files) are unpacked with the browser's own decompressor.
    out.set(name, method === 0 ? raw : await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob())
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

/** Names of entries whose bytes no longer match the checksum stored when the ZIP was written. */
export async function damagedEntries(file: Blob, onProgress?: (done: number, total: number) => void): Promise<string[]> {
  const tailLen = Math.min(file.size, 22 + 65535)
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer())
  let eocd = -1
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('Not a backup file (no ZIP directory found).')
  const count = tail.getUint16(eocd + 10, true)
  const cdSize = tail.getUint32(eocd + 12, true)
  const cdOffset = tail.getUint32(eocd + 16, true)
  const cd = new DataView(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer())
  const dec = new TextDecoder()
  const bad: string[] = []
  let p = 0
  for (let n = 0; n < count; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) { bad.push('(file list)'); break }
    const method = cd.getUint16(p + 10, true)
    const crc = cd.getUint32(p + 16, true)
    const size = cd.getUint32(p + 20, true)
    const nameLen = cd.getUint16(p + 28, true)
    const extraLen = cd.getUint16(p + 30, true)
    const commentLen = cd.getUint16(p + 32, true)
    const localOffset = cd.getUint32(p + 42, true)
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen))
    try {
      const lh = new DataView(await file.slice(localOffset, localOffset + 30).arrayBuffer())
      if (lh.getUint32(0, true) !== 0x04034b50) throw new Error()
      const dataStart = localOffset + 30 + lh.getUint16(26, true) + lh.getUint16(28, true)
      const raw = file.slice(dataStart, dataStart + size)
      const body = method === 0 ? raw : await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
      if (crc32(new Uint8Array(await body.arrayBuffer())) !== crc) bad.push(name)
    } catch {
      bad.push(name)
    }
    onProgress?.(n + 1, count)
    p += 46 + nameLen + extraLen + commentLen
  }
  return bad
}
