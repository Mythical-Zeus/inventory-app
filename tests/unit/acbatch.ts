import { emptyPart, type Part } from '../../src/lib/db'
import { readSheet, sheetCode } from '../../src/lib/sheetRead'
import type { BoxWord } from '../../src/lib/ocr'
import type { SheetRecord } from '../../src/lib/countSheet'
import { suggestStandIns } from '../../src/lib/standins'
import { decodePart } from '../../src/lib/sizes'
import { heightFactor, snapToEdge } from '../../src/lib/measure'
import { alike, verdict, GRID_W, GRID_H } from '../../src/lib/shelfCompare'
import { isEcho, noteSaid } from '../../src/lib/voice'

const mk = (id: string, x: Partial<Part>): Part => ({ ...emptyPart('2'), id, ...x })

// Sheet code and page, with OCR's usual "0F".
const w = (text: string, x0: number, y0: number, x1 = x0 + text.length * 20, y1 = y0 + 30): BoxWord => ({ text, conf: 90, x0, y0, x1, y1 })
console.log('code:', JSON.stringify(sheetCode([[w('SHEET', 900, 40), w('K7HA', 1020, 40), w('PAGE', 1120, 40), w('2', 1210, 40), w('0F', 1240, 40), w('3', 1290, 40)]])), JSON.stringify(sheetCode([[w('Cycle', 10, 10), w('count', 120, 10)]])))

// A page with the layout known: 4 rows at 1.45, 1.81, 2.53, 2.89 in (a shelf heading between); 100 px per inch, 30 px margin.
const parts = [mk('A', { partNumber: '6205-2RS' }), mk('B', { partNumber: 'SL-4072' }), mk('C', { partNumber: 'BX-4L460' }), mk('D', { partNumber: 'L-095' }), mk('Z', { partNumber: 'ELSEWHERE-1' })]
const rec: SheetRecord = { id: 'K7HA', cage: '2', at: 1, pnX: 0.5, boxX: 6.2, boxW: 0.36, boxes: 5, pages: [[{ partId: 'A', y: 1.45 }, { partId: 'B', y: 1.81 }, { partId: 'C', y: 2.53 }, { partId: 'D', y: 2.89 }]] }
const px = (inch: number) => 30 + inch * 100
const lines: BoxWord[][] = [
  [w('SHEET', 600, 30), w('K7HA', 700, 30), w('PAGE', 800, 30), w('1', 880, 30), w('OF', 900, 30), w('1', 950, 30)],
  [w('Part', px(0.5), px(1.05) - 25), w('#', px(0.5) + 50, px(1.05) - 25), w('Description', px(2.2), px(1.05) - 25), w('Counted', px(6.2), px(1.05) - 25)],
  [w('6205-2RS', px(0.5), px(1.45) - 20, undefined, px(1.45) + 2), w('BEARING', px(2.2), px(1.45) - 20), w('4', px(6.3), px(1.45) - 22)],
  // B's Part # is smudged: not read at all.
  [w('BX-4L46O', px(0.5), px(2.53) - 20, undefined, px(2.53) + 2), w('BELT', px(2.2), px(2.53) - 20)],
  [w('L-095', px(0.5), px(2.89) - 20, undefined, px(2.89) + 2), w('COUPLING', px(2.2), px(2.89) - 20), w('7', px(6.3), px(2.89) - 22)],
]
const r = readSheet(lines, parts, rec)
console.log('known:', JSON.stringify(r.sheet), 'lost:', r.lost, 'header:', r.header)
for (const row of r.rows) console.log('  ', row.part.id, row.value ?? '-', row.box ? `box ${Math.round(row.box.x0)}-${Math.round(row.box.x1)} x ${Math.round(row.box.y0)}-${Math.round(row.box.y1)} cells ${row.box.cells}` : 'no box')
const r2 = readSheet(lines, parts)
console.log('no record:', r2.rows.map((x) => `${x.part.id}=${x.value ?? '-'}`).join(' '), '| box:', r2.rows.some((x) => x.box))

// Stand-in ideas: same size by code (seals first), same number listed; not obsolete, not linked, not itself.
const brg = mk('BRG', { partNumber: '6205-2RS', description: 'BEARING, BALL', quantity: 0, standIns: ['LINKED'] })
const all = [brg,
  mk('SKF', { partNumber: 'SKF-6205-2RSH', description: 'BEARING, BALL', manufacturer: 'SKF', quantity: 6 }),
  mk('NTN', { partNumber: '6205-LLU', description: 'BEARING, BALL', manufacturer: 'NTN', quantity: 0 }),
  mk('ZZ', { partNumber: '6205ZZ', description: 'BEARING, BALL', quantity: 9 }),
  mk('BIG', { partNumber: '6206-2RS', description: 'BEARING, BALL', quantity: 9 }),
  mk('OLD', { partNumber: '6205-2RS-OLD', description: 'BEARING, BALL', obsolete: true, mfrPartNumber: '6205-2RS' }),
  mk('LINKED', { partNumber: '6205-2RS/C3', description: 'BEARING, BALL', quantity: 2 }),
  mk('XREF', { partNumber: 'GR-1234', description: 'BRG', altNumbers: 'XYZ; 6205-2RS', quantity: 1 })]
console.log('ideas:', suggestStandIns(brg, all, decodePart).map((i) => `${i.part.id}(${i.why})`).join(' | '))

// Measure: a part's top 15 mm above the card, phone 300 mm up -> 5% smaller; edge snap.
console.log('height:', heightFactor(15, 300).toFixed(3), heightFactor(0, 300), heightFactor(15, 0), heightFactor(400, 300))
const img: (x: number, y: number) => number | undefined = (x, y) => (x < 0 || y < 0 || x > 200 || y > 100 ? undefined : x >= 120 ? 30 : 220)
console.log('snap:', JSON.stringify(snapToEdge(img, { x: 110, y: 50 }, { x: 10, y: 50 }, 20)), JSON.stringify(snapToEdge(img, { x: 60, y: 50 }, { x: 10, y: 50 }, 20)), JSON.stringify(snapToEdge(img, { x: 127, y: 50 }, { x: 10, y: 50 }, 20)))

// Shelf photo check: same picture shifted 2 px, half the parts gone, a different picture.
const pic = (f: (x: number, y: number) => number) => { const a = new Float32Array(GRID_W * GRID_H); for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) a[y * GRID_W + x] = f(x, y); return a }
const shelf = (x: number, y: number) => ((Math.floor(x / 6) + Math.floor(y / 9)) % 3 === 0 ? 40 : 200) + (y > 30 ? 30 : 0)
const a = pic(shelf), b = pic((x, y) => shelf(x - 2, y + 1) * 0.8 + 20), c = pic((x, y) => (x > 24 ? 200 : shelf(x, y))), d = pic((x, y) => ((x * 7 + y * 13) % 17) * 12)
for (const [n, q] of [['shifted', b], ['half gone', c], ['other', d]] as const) { const s = alike(a, q); console.log('shelf', n + ':', s.toFixed(2), verdict(s)) }

// Voice: what the phone itself just said is not a count.
console.log('echo:', isEcho(['twelve'], 0), isEcho([], 0))
noteSaid('BEARING, BALL. 6205-2RS', 10000)
console.log('echo after part read out:', 'said 2:', isEcho(['2'], 11000), 'said 2 again:', isEcho(['2'], 12000), '3:', isEcho(['3'], 11500), 'later 2:', isEcho(['2'], 13000))
