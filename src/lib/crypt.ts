/**
 * Password-locked backups. AES-256-GCM with a key from the password (PBKDF2-SHA-256, 310 000 rounds).
 * Done in 4 MB pieces so a big backup with photos never needs a second full copy in memory.
 * File: "PARTSLK1" · salt (16) · base IV (12) · pieces, each [length, 4 bytes LE][ciphertext + tag].
 * Each piece's IV is the base IV with the piece number added to its last 4 bytes; the last piece is
 * marked by the length's top bit, so cutting pieces off the end is noticed.
 */
const MAGIC = new TextEncoder().encode('PARTSLK1')
const PIECE = 4 * 1024 * 1024
const ROUNDS = 310_000
const LAST = 0x80000000

export class WrongPassword extends Error { constructor() { super('Wrong password for this backup.') } }

async function keyFor(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ROUNDS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
function ivFor(base: Uint8Array, n: number): Uint8Array {
  const iv = base.slice()
  const v = new DataView(iv.buffer)
  v.setUint32(8, (v.getUint32(8) + n) >>> 0)
  return iv
}

export async function isLocked(b: Blob): Promise<boolean> {
  if (b.size < MAGIC.length) return false
  const h = new Uint8Array(await b.slice(0, MAGIC.length).arrayBuffer())
  return MAGIC.every((x, i) => h[i] === x)
}

export async function lockBlob(b: Blob, password: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await keyFor(password, salt)
  const parts: BlobPart[] = [MAGIC, salt, iv]
  const count = Math.max(1, Math.ceil(b.size / PIECE))
  for (let n = 0; n < count; n++) {
    const plain = await b.slice(n * PIECE, (n + 1) * PIECE).arrayBuffer()
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivFor(iv, n) as BufferSource, additionalData: new Uint8Array([n === count - 1 ? 1 : 0]) }, key, plain))
    const len = new Uint8Array(4)
    new DataView(len.buffer).setUint32(0, (ct.length | (n === count - 1 ? LAST : 0)) >>> 0, true)
    parts.push(len, ct)
  }
  return new Blob(parts, { type: 'application/octet-stream' })
}

export async function unlockBlob(b: Blob, password: string): Promise<Blob> {
  if (!(await isLocked(b))) return b
  const head = new Uint8Array(await b.slice(0, 36).arrayBuffer())
  const salt = head.slice(8, 24), iv = head.slice(24, 36)
  const key = await keyFor(password, salt)
  const out: BlobPart[] = []
  let at = 36, n = 0, last = false
  while (!last) {
    if (at + 4 > b.size) throw new Error('This locked backup is cut short (not all of it was saved or downloaded).')
    const raw = new DataView(await b.slice(at, at + 4).arrayBuffer()).getUint32(0, true)
    last = (raw & LAST) !== 0
    const len = raw & ~LAST
    const ct = await b.slice(at + 4, at + 4 + len).arrayBuffer()
    if (ct.byteLength !== len) throw new Error('This locked backup is cut short (not all of it was saved or downloaded).')
    try {
      out.push(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivFor(iv, n) as BufferSource, additionalData: new Uint8Array([last ? 1 : 0]) }, key, ct))
    } catch {
      if (n === 0) throw new WrongPassword()
      throw new Error('This locked backup is damaged.')
    }
    at += 4 + len; n++
  }
  return new Blob(out, { type: 'application/zip' })
}
