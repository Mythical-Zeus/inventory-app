import { identifyBelt, beltLength, centreDistance, wrapAngle, hoseFromId, lengthIn, SECTIONS } from '../../src/lib/shop.ts'
const show = (t: number, d?: number, o?: number) => console.log(t, d, o, '→', identifyBelt(t, d, o).map((m) => `${m.section.name}${m.number ? ' ' + m.number : ''} (${m.score.toFixed(3)})`).join(', '))
show(0.5, 0.31, 44); show(0.5, undefined, 44); show(0.66, 0.41, 60); show(0.375, 0.31, 50); show(0.375, 0.22, 35); show(0.63, 0.53, 80); show(16.3/25.4, 13/25.4, 1272/25.4); show(0.875, 0.53, 100)
const L = beltLength(10, 4, 20); console.log('L', L.toFixed(3), 'C back', centreDistance(L, 10, 4).toFixed(3), 'wrap', wrapAngle(10, 4, 20).toFixed(1))
for (const s of ['A', 'B', '3V', '4L', 'SPA']) console.log(s, SECTIONS.find((x) => x.name === s)!.fromPitch(L))
console.log(hoseFromId(0.5), hoseFromId(0.75 - 0.02), hoseFromId(19 / 25.4))
console.log(['1-1/2', '1 1/2', '3/8', '38mm', '12.7', 'abc', '0'].map((x) => lengthIn(x, 'in')))
import { boltTorque, BOLTS, identifyFuse, FLA_3PH, HP_LIST } from '../../src/lib/shop.ts'
for (const n of ['1/2-13', '3/8-16', '1-8', 'M10 × 1.5', 'M16 × 2']) { const b = BOLTS.find((x) => x.name === n)!; for (const g of b.metric ? ['8.8', '10.9'] : ['5', '8']) { const r = boltTorque(b, g, 0.2); console.log(n, g, r.ftlb.toFixed(0), 'ft-lb', r.nm.toFixed(0), 'Nm') } }
console.log(identifyFuse(13 / 32, 1.5).map((f) => f.name)); console.log(identifyFuse(0.81, 2.25).map((f) => f.name)); console.log(identifyFuse(10.3/25.4, 38/25.4).map((f) => f.name))
console.log(HP_LIST.length, FLA_3PH['460'].length)
