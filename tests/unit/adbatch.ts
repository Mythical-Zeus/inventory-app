// Batch AD: where a shelf changed (blocks).
import { sameSpecs } from '../../src/lib/standins'
import { spokenPn } from '../../src/lib/voice'
import { align, changedBlocks, GRID_W, GRID_H, BLOCKS_W } from '../../src/lib/shelfCompare'

const pic = (f: (x: number, y: number) => number) => { const o = new Float32Array(GRID_W * GRID_H); for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) o[y * GRID_W + x] = f(x, y); return o }
const shelf = (x: number, y: number) => ((Math.floor(x / 6) + Math.floor(y / 9)) % 3 === 0 ? 40 : 200) + (y > 30 ? 30 : 0)
const a = pic(shelf)
const show = (bl: boolean[]) => Array.from({ length: bl.length / BLOCKS_W }, (_, j) => bl.slice(j * BLOCKS_W, (j + 1) * BLOCKS_W).map((x) => (x ? '#' : '.')).join('')).join(' ')
for (const [n, q] of [
  ['shifted and dimmer', pic((x, y) => shelf(x - 2, y + 1) * 0.8 + 20)],
  ['right half emptied', pic((x, y) => (x > 24 ? 200 : shelf(x, y)))],
  ['one box gone (top, 4th column)', pic((x, y) => (x >= 18 && x < 24 && y < 9 ? 200 : shelf(x, y)))],
] as const) {
  const s = align(a, q)
  console.log(n + ':', s.score.toFixed(2), `shift ${s.dx},${s.dy}`, show(changedBlocks(a, q, s.dx, s.dy)))
}
console.log('spoken:', ['6205-2RS', 'FRN-R-30', '100-C204-2RS-XYZ', 'SKF-6205-2RSH/C3', '  A1  '].map(spokenPn).join(' | '))
for (const [a, b] of [['FILTER ELEMENT, 10 MICRON, 20IN', 'FILTER ELEMENT 20 IN 10MICRON'], ['FILTER ELEMENT, 10 MICRON, 20IN', 'FILTER ELEMENT, 25 MICRON, 20IN'], ['FUSE, 30A, RK5', 'FUSE CLASS RK5 30 A'], ['FUSE, 30A', 'BREAKER, 30A'], ['GASKET, VITON', 'GASKET, EPDM']]) console.log('specs:', a, '~', b, sameSpecs(a, b))
