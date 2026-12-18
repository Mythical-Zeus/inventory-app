// Copies the image-matching engine (MediaPipe, Apache-2.0) into public/embed and fetches its small model
// (MobileNet V3 small embedder) once, so the app serves them itself and works offline after first use.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
const out = 'public/embed'
mkdirSync(out, { recursive: true })
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) copyFileSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `${out}/${f}`)
const model = `${out}/mobilenet_v3_small.tflite`
if (!existsSync(model)) {
  const url = 'https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite'
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Model download failed: ${res.status} ${url}`)
  writeFileSync(model, Buffer.from(await res.arrayBuffer()))
}
console.log(`Image matching files ready in ${out}`)
