/**
 * Find a part by photo: each part photo gets a fingerprint (MobileNet V3 image embedding, on the phone),
 * and a new photo is compared against them. Engine and model are served by the app (public/embed).
 */
import { db, type Embedding } from './db'

type Embedder = { embed(img: ImageBitmap): { embeddings: { floatEmbedding?: number[] }[] } }
let loading: Promise<Embedder> | undefined

export function loadEmbedder(): Promise<Embedder> {
  loading ??= (async () => {
    const { FilesetResolver, ImageEmbedder } = await import('@mediapipe/tasks-vision')
    const base = `${location.origin}${import.meta.env.BASE_URL}embed`
    const files = await FilesetResolver.forVisionTasks(base)
    return (await ImageEmbedder.createFromOptions(files, {
      baseOptions: { modelAssetPath: `${base}/mobilenet_v3_small.tflite`, delegate: 'CPU' },
      l2Normalize: true,
      quantize: false,
      runningMode: 'IMAGE',
    })) as unknown as Embedder
  })()
  loading.catch(() => { loading = undefined })
  return loading
}

async function bitmap(blob: Blob, crop = 1): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob)
  const side = Math.min(full.width, full.height) * crop
  const sx = (full.width - side) / 2
  const sy = (full.height - side) / 2
  const out = await createImageBitmap(full, sx, sy, side, side, { resizeWidth: 256, resizeHeight: 256, resizeQuality: 'high' })
  full.close()
  return out
}

export async function embedBlob(blob: Blob, crop = 1): Promise<Float32Array> {
  const e = await loadEmbedder()
  const bmp = await bitmap(blob, crop)
  try {
    const v = e.embed(bmp).embeddings[0]?.floatEmbedding
    if (!v) throw new Error('No embedding')
    return Float32Array.from(v)
  } finally {
    bmp.close()
  }
}

const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

/** Brings every photo's fingerprint up to date (new or replaced photos; removes ones for deleted photos). */
export async function indexPhotos(onProgress: (done: number, total: number) => void, stop: () => boolean): Promise<void> {
  const [mainKeys, extras, have] = await Promise.all([
    db.photos.toCollection().primaryKeys() as Promise<string[]>,
    db.extraPhotos.toArray(),
    db.embeddings.toArray(),
  ])
  const known = new Map(have.map((e) => [e.key, e.sig]))
  const live = new Set([...mainKeys.map((k) => 'm:' + k), ...extras.map((x) => 'x:' + x.id)])
  const gone = have.filter((e) => !live.has(e.key)).map((e) => e.key)
  if (gone.length) await db.embeddings.bulkDelete(gone)

  // Work list: [key, partId, photo]. Main photos are read one by one (there can be thousands).
  const work: { key: string; partId: string; get: () => Promise<Blob | undefined> }[] = [
    ...mainKeys.map((partId) => ({ key: 'm:' + partId, partId, get: async () => (await db.photos.get(partId))?.full })),
    ...extras.filter((x) => known.get('x:' + x.id) !== x.full.size).map((x) => ({ key: 'x:' + x.id, partId: x.partId, get: async () => x.full })),
  ]
  const total = work.length
  const batch: Embedding[] = []
  let done = 0
  for (const w of work) {
    if (stop()) break
    const blob = await w.get()
    done++
    if (blob && known.get(w.key) !== blob.size) {
      try {
        batch.push({ key: w.key, partId: w.partId, sig: blob.size, vec: await embedBlob(blob), vec2: await embedBlob(blob, 0.7) })
      } catch { /* unreadable photo: skip */ }
      if (batch.length >= 20) await db.embeddings.bulkPut(batch.splice(0))
      if (done % 4 === 0) { onProgress(done, total); await new Promise((r) => setTimeout(r, 0)) }
    }
  }
  if (batch.length) await db.embeddings.bulkPut(batch)
  onProgress(total, total)
}

export interface Match { partId: string; score: number }

/** Parts whose photos look most like this one (best photo per part), best first. */
export async function findSimilar(photo: Blob, limit = 12): Promise<Match[]> {
  const [whole, center] = await Promise.all([embedBlob(photo, 1), embedBlob(photo, 0.7)])
  const best = new Map<string, number>()
  await db.embeddings.each((e) => {
    let s = Math.max(dot(whole, e.vec), dot(center, e.vec))
    if (e.vec2) s = Math.max(s, dot(whole, e.vec2), dot(center, e.vec2))
    if (s > (best.get(e.partId) ?? -1)) best.set(e.partId, s)
  })
  return [...best.entries()].map(([partId, score]) => ({ partId, score })).sort((a, b) => b.score - a.score).slice(0, limit)
}

export interface LookAlike { a: string; b: string; score: number }

/**
 * Pairs of parts whose main photos look alike (possible double entries). Compares every pair of main photos,
 * whole and centre crop; yields to the UI between rows so it stays responsive on a few thousand photos.
 */
export async function lookAlikePairs(min: number, onProgress: (done: number, total: number) => void, stop: () => boolean): Promise<LookAlike[]> {
  const es = (await db.embeddings.toArray()).filter((e) => e.key.startsWith('m:'))
  const out: LookAlike[] = []
  for (let i = 0; i < es.length; i++) {
    if (stop()) break
    const a = es[i]
    for (let j = i + 1; j < es.length; j++) {
      const b = es[j]
      if (a.partId === b.partId) continue
      // Both views must agree: the whole photo and the centre (the part itself, less background).
      const s = Math.min(dot(a.vec, b.vec), a.vec2 && b.vec2 ? dot(a.vec2, b.vec2) : dot(a.vec, b.vec))
      if (s >= min) out.push({ a: a.partId, b: b.partId, score: s })
    }
    if (i % 25 === 0) { onProgress(i, es.length); await new Promise((r) => setTimeout(r, 0)) }
  }
  onProgress(es.length, es.length)
  return out.sort((x, y) => y.score - x.score)
}
