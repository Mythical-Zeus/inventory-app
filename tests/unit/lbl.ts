import { pdfSafe } from '../../src/lib/labels.ts'
for (const s of ['BEARING 1/2″ BORE', 'ELBOW — 90°', 'O-RING 25 × 3 MM', 'FUSE ≤30A', 'MOTOR 7½ HP', 'CAFÉ µ', 'SEAL ‘X’ “Y”', 'ГОСТ 8338', 'ABC…']) console.log(JSON.stringify(s), '→', JSON.stringify(pdfSafe(s)))
