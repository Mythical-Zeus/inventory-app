import { emptyPart, type Part } from '../../src/lib/db'
import { standInsOf, standsInFor, withStandIns } from '../../src/lib/standins'
import { dist, showMm, tapError, toMm } from '../../src/lib/measure'
import { readNumber, readSheet } from '../../src/lib/sheetRead'
import type { BoxWord } from '../../src/lib/ocr'
import { wordsOf } from '../../src/lib/docWords'
import { isLocked, lockBlob, unlockBlob, WrongPassword } from '../../src/lib/crypt'

const mk = (id: string, x: Partial<Part>): Part => ({ ...emptyPart('1'), id, ...x })

// Stand-ins: in-stock, not obsolete, not already listed, right after the out-of-stock hit.
const A = mk('A', { partNumber: 'A', quantity: 0, standIns: ['B', 'C', 'D', 'gone', 'A'] })
const B = mk('B', { partNumber: 'B', quantity: 4, standIns: ['A'] })
const C = mk('C', { partNumber: 'C', quantity: 0, standIns: ['A'] })
const D = mk('D', { partNumber: 'D', quantity: 9, obsolete: true })
const E = mk('E', { partNumber: 'E', quantity: 2 })
const all = [A, B, C, D, E]
const byId = new Map(all.map((p) => [p.id, p]))
console.log('standInsOf A:', standInsOf(A, byId).map((p) => p.id).join(','))
console.log('withStandIns [A,E]:', withStandIns([A, E], all).map((p) => p.id).join(','))
console.log('withStandIns [B,A]:', withStandIns([B, A], all).map((p) => p.id).join(','))
console.log('withStandIns none out:', withStandIns([B, E], all).map((p) => p.id).join(','))
console.log('standsInFor:', standsInFor(A, B), standsInFor(B, A), standsInFor(undefined, B), standsInFor(A, E))

// Measure: card 85.6 mm over 428 px; a 260 px span is 52.0 mm.
console.log('toMm:', toMm(260, 428, 85.6)?.toFixed(2), toMm(0, 428, 85.6), toMm(10, 0, 85.6), toMm(10, 5, 0))
console.log('showMm:', showMm(52), '|', showMm(152.4), '|', showMm(3.2))
console.log('dist:', dist({ x: 0, y: 0 }, { x: 3, y: 4 }), '| tapError:', (tapError(260, 428, 1) * 100).toFixed(2) + '%')

// Sheet read-back: handwriting OCR mistakes and the column.
console.log('readNumber:', ['12', 'l2', 'O', '5S', '1,5', 'B0', '|', '12a', '', '—', '1234567', '(7)'].map((s) => `${JSON.stringify(s)}=${readNumber(s)}`).join(' '))
const w = (text: string, x0: number, y0: number, x1 = x0 + text.length * 20, y1 = y0 + 30): BoxWord => ({ text, conf: 90, x0, y0, x1, y1 })
const sheetParts = [mk('p1', { partNumber: '6205-2RS' }), mk('p2', { partNumber: 'SL 40' }), mk('p3', { partNumber: 'BELT-4L460' }), mk('p4', { partNumber: 'X1' }), mk('p5', { partNumber: 'FUSE-30' })]
const lines: BoxWord[][] = [
  [w('Part', 40, 20), w('#', 130, 20), w('Description', 300, 20), w('Unit', 1100, 20), w('Counted', 1300, 20)],
  [w('6205-2RS', 40, 100), w('Bearing', 300, 100), w('EA', 1100, 100), w('12', 1320, 95)],
  [w('SL', 40, 160), w('40', 90, 160), w('Seal', 300, 160), w('EA', 1100, 160), w('l', 1310, 162), w('7', 1335, 158)],
  [w('BELT-4L46O', 40, 220), w('V-belt', 300, 220), w('EA', 1100, 220)],
  [w('FUSE-30', 40, 280), w('Fuse', 300, 280), w('EA', 1100, 280), w('O', 1330, 284)],
  [w('X1', 40, 340), w('Tiny', 300, 340), w('9', 1330, 340)],
  [w('Shelf', 40, 400), w('A-01', 140, 400), w('3', 1330, 600)],
]
const s = readSheet(lines, sheetParts)
console.log('sheet header:', s.header, '| rows:', s.rows.map((r) => `${r.part.id}=${r.value ?? '-'}(${r.raw ?? ''})`).join(' '))
const noHead = readSheet(lines.slice(1).map((l) => l.filter((x) => x.text !== 'Counted')), sheetParts)
console.log('no header:', noHead.header, noHead.rows.map((r) => `${r.part.id}=${r.value ?? '-'}`).join(' '))

// Datasheet words: part-number-like words and longer words, once each.
console.log('wordsOf:', wordsOf('Deep groove BALL bearing 6205-2RS 6205-2RS, the of a C3 25x52x15 mm and/or bearing').join(' '))

void (async () => {
  const plain = new Blob([new Uint8Array(9 * 1024 * 1024).map((_, i) => i % 251)])
  const locked = await lockBlob(plain, 'correct horse')
  console.log('locked:', await isLocked(locked), await isLocked(plain), '| bigger by:', locked.size - plain.size)
  const back = new Uint8Array(await (await unlockBlob(locked, 'correct horse')).arrayBuffer())
  const orig = new Uint8Array(await plain.arrayBuffer())
  console.log('round trip:', back.length === orig.length && back.every((v, i) => v === orig[i]))
  try { await unlockBlob(locked, 'wrong'); console.log('wrong password: opened!') } catch (e) { console.log('wrong password:', e instanceof WrongPassword) }
  const cut = locked.slice(0, locked.size - 5 * 1024 * 1024)
  try { await unlockBlob(cut, 'correct horse'); console.log('cut short: opened!') } catch (e) { console.log('cut short:', e instanceof WrongPassword ? 'WrongPassword' : 'error') }
  const tiny = await lockBlob(new Blob([]), 'pw')
  console.log('empty:', (await unlockBlob(tiny, 'pw')).size)
})()
