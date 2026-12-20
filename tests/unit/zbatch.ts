import { emptyPart, type Part } from '../../src/lib/db'
import { canReplace, replacementOf, withReplacements } from '../../src/lib/replaced'
import { countPile } from '../../src/lib/pile'
import { identifyFlange, wireFor, awgName, FLANGES } from '../../src/lib/shop'
import { staleText } from '../../src/lib/stale'

const mk = (id: string, x: Partial<Part>): Part => ({ ...emptyPart('1'), id, ...x })

// Replaced by: chains, loops, deleted targets, search order.
const A = mk('A', { partNumber: 'OLD-1', replacedBy: 'B', obsolete: true }), B = mk('B', { partNumber: 'MID-2', replacedBy: 'C', obsolete: true }), C = mk('C', { partNumber: 'NEW-3' })
const L1 = mk('L1', { replacedBy: 'L2' }), L2 = mk('L2', { replacedBy: 'L1' }), G = mk('G', { replacedBy: 'GONE' })
const byId = new Map([A, B, C, L1, L2, G].map((p) => [p.id, p]))
console.log('chain A ->', replacementOf(A, byId)?.id, '| B ->', replacementOf(B, byId)?.id, '| C ->', replacementOf(C, byId)?.id ?? '-')
console.log('loop L1 ->', replacementOf(L1, byId)?.id, '| deleted target ->', replacementOf(G, byId)?.id ?? '-')
console.log('can C be replaced by A?', canReplace('C', 'A', byId), '| A by C?', canReplace('A', 'C', byId), '| A by A?', canReplace('A', 'A', byId))
console.log('search [A] ->', withReplacements([A], [A, B, C]).map((p) => p.id).join(','), '| [A,C] ->', withReplacements([A, C], [A, B, C]).map((p) => p.id).join(','), '| [C] ->', withReplacements([C], [A, B, C]).map((p) => p.id).join(','))

// Pile count: dark discs on light paper with a lighting gradient, two pairs touching, a few specks.
function scene(w: number, h: number, discs: [number, number, number][], specks: [number, number][] = [], light = true) {
  const px = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = light ? 215 - (x / w) * 70 : 40 + (x / w) * 20
    for (const [cx, cy, r] of discs) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) v = light ? 50 : 210
    for (const [sx, sy] of specks) if (Math.abs(x - sx) <= 1 && Math.abs(y - sy) <= 1) v = light ? 60 : 200
    const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255
  }
  return px
}
const discs: [number, number, number][] = []
for (let i = 0; i < 18; i++) discs.push([40 + (i % 6) * 70, 50 + Math.floor(i / 6) * 90, 16])
discs.push([60, 330, 16], [91, 330, 16]) // touching pair
discs.push([300, 330, 16], [300, 361, 16]) // touching pair, upright
console.log('pile 22 discs:', countPile(scene(480, 400, discs, [[200, 20], [420, 380], [10, 200]]), 480, 400).dots.length)
console.log('pile light discs on dark bench:', countPile(scene(480, 400, discs.slice(0, 12), [], false), 480, 400).dots.length)
console.log('pile empty paper:', countPile(scene(200, 150, []), 200, 150).dots.length)

// Flanges and wire.
const f = (bc: number, n?: number) => identifyFlange(bc, n).map((x) => `${x.f.nps}″ ${x.cls}`).join(', ') || '-'
console.log('bolt circle 4.75 ->', f(4.75), '| 7.5 x8 ->', f(7.5, 8), '| 5.0 ->', f(5.0), '| 9.99 ->', f(9.99))
console.log('flange rows 150/300:', FLANGES['150'].length, FLANGES['300'].length, '| 4″ 150 bolts', FLANGES['150'].find((x) => x.nps === '4')?.bolts)
for (const a of [15, 21, 40, 101, 230, 381, 500]) console.log(`wire ${a} A -> 60°C ${wireFor(a, 1) ? awgName(wireFor(a, 1)![0]) : 'none'}, 75°C ${wireFor(a, 2) ? awgName(wireFor(a, 2)![0]) : 'none'}`)

// Not moved text.
const now = Date.UTC(2026, 11, 1)
console.log(staleText(now - 200 * 864e5, now), '|', staleText(now - 800 * 864e5, now))
