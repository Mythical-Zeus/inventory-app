// Batch AE: heads-up, walking order, datasheet answers, count pack, shelf tags, handwriting samples.
import { headsUpLines } from '../../src/lib/headsup'
import { learnWalk, walkSort } from '../../src/lib/walkorder'
import { askDocs, packText, stem, terms } from '../../src/lib/askDocs'
import { packData, packYears } from '../../src/lib/countPack'
import { checkThese, BLOCKS_W } from '../../src/lib/shelfCompare'
import { digitFeature, keepSamples, suggestDigit, type DigitSample } from '../../src/lib/handwriting'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 20, 12)
const part = (o: object) => ({ id: 'p1', partNumber: 'P-1', description: 'BEARING', location: 'A-1', cage: '1', quantity: 4, createdAt: NOW - 800 * DAY, updatedAt: 0, notes: '', ...o }) as never

// Heads-up
const show = (l: { text: string; tone: string }[]) => l.map((x) => `[${x.tone}] ${x.text}`).join(' | ') || '(none)'
console.log('heads-up quiet:', show(headsUpLines(part({}), { todos: [], last: { at: NOW - 5 * DAY, expected: 4, counted: 4 }, moved: NOW - 10 * DAY }, NOW)))
console.log('heads-up busy:', show(headsUpLines(part({ borrowed: [{ who: 'Sam', qty: 1, at: NOW - 9 * DAY }, { who: 'Lee', qty: 1, at: NOW - 2 * DAY }] }), { todos: ['Order more', 'Check seal', 'Relabel'], last: { at: NOW - 400 * DAY, expected: 6, counted: 4 }, moved: NOW - 800 * DAY }, NOW)))
console.log('heads-up unknown date, fractions:', show(headsUpLines(part({ createdAt: 0 }), { todos: [], last: { at: NOW, expected: 0.3, counted: 0.1 }, moved: 0 }, NOW)))
console.log('heads-up idle but empty:', show(headsUpLines(part({ quantity: 0 }), { todos: [], last: undefined, moved: NOW - 500 * DAY }, NOW)))

// Walking order: two runs walk C, A, B (backwards from the alphabet); a two-shelf run teaches nothing.
const runs = [{ id: 'r1', cage: '1', startedAt: 1 }, { id: 'r2', cage: '1', startedAt: 2 }, { id: 'r3', cage: '1', startedAt: 3 }, { id: 'r4', cage: '2', startedAt: 4 }]
const cs = [
  ...['C-1', 'C-1', 'A-1', 'B-1'].map((location, i) => ({ runId: 'r1', location, at: 10 + i })),
  ...['C-1', 'A-1', 'C-1', 'B-1'].map((location, i) => ({ runId: 'r2', location, at: 20 + i })),
  ...['B-1', 'A-1'].map((location, i) => ({ runId: 'r3', location, at: 30 + i })),
  ...['X-9', 'Y-1', 'Z-1'].map((location, i) => ({ runId: 'r4', location, at: 40 + i })),
]
const walk = learnWalk(runs as never, cs)
console.log('walk:', [...walk].map(([k, v]) => `${k}=${v.toFixed(2)}`).join(' '))
const alpha = (a: string, b: string) => a.localeCompare(b)
console.log('walk sort cage 1:', ['A-1', 'B-1', 'C-1', 'A-5', 'D-1'].sort((a, b) => walkSort(walk, alpha)('1', a, b)).join(' '))
console.log('walk sort cage 3 (nothing learned):', ['B-1', 'A-1'].sort((a, b) => walkSort(walk, alpha)('3', a, b)).join(' '))
// New shelves next to their nearest neighbour (not the furthest one walked), before the first, no location last.
const back = new Map([['1|D-1', 0], ['1|C-1', 0.33], ['1|B-1', 0.66], ['1|A-2', 1]])
console.log('walk sort new shelves:', ['(no location)', 'A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2', 'D-1', 'E-1'].sort((a, b) => walkSort(back, (x, y) => (x === '(no location)' ? 1 : y === '(no location)' ? -1 : alpha(x, y)))('1', a, b)).join(' '))
{
  // Thousands of parts on shelves of a well-walked cage: quick.
  const big = new Map(Array.from({ length: 400 }, (_, i) => [`1|S-${i}`, (i * 7 % 400) / 400] as [string, number]))
  const locs = Array.from({ length: 6000 }, (_, i) => `S-${i % 900}`)
  const by = walkSort(big, new Intl.Collator(undefined, { numeric: true }).compare)
  const t = Date.now(); locs.sort((a, b) => by('1', a, b)); const ms = Date.now() - t
  console.log('walk sort 6000 parts under a second:', ms < 1000 || ms)
}

// Datasheet text and answers
const text = packText([['Model 6205-2RS', 'Deep groove ball bearing', '  ', 'Dynamic load rating 14.8 kN'], ['Limiting speed', '18,000 rpm', 'Max operating temperature 120 C', 'Seal material NBR'], ['6205-2RS']])
console.log('packed:', JSON.stringify(text))
console.log('packed capped:', packText([[('x'.repeat(99) + '\n').repeat(4000)]]).length <= 300_000)
console.log('terms:', terms('What is the max speed in RPM?').join(','))
for (const q of ['max speed', 'what temperature?', 'seal', 'load rating kN', 'color']) {
  console.log(`ask "${q}":`, askDocs([{ name: 'skf.pdf', text }], q, 2).map((a) => `${a.line}${a.next ? ` -> ${a.next}` : ''} (p${a.page})`).join(' | ') || '(none)')
}

console.log('stems:', [['speed', 'speeds'], ['grease', 'greases', 'greased'], ['voltage', 'voltages'], ['tube', 'tubes'], ['box', 'boxes'], ['assembly', 'assemblies'], ['seal', 'seals', 'sealed', 'sealing'], ['class'], ['6205s']].map((g) => [...new Set(g.map(stem))].join('/')).join(' '))
console.log('same header, two values:', askDocs([{ name: 'a.pdf', text: 'Torque\n25 Nm\fTorque\n40 Nm\fTorque\n40 Nm' }], 'torque').map((a) => a.next).join(' | '))

// Count pack
const y26 = Date.UTC(2026, 2, 3), y25 = Date.UTC(2025, 5, 1)
const counts = [
  { runId: 'r1', partId: 'p1', location: 'A-1', expected: 4, counted: 4, at: y26 },
  { runId: 'r1', partId: 'p2', location: 'A-2', expected: 10, counted: 7, at: y26 + 1 },
  { runId: 'r2', partId: 'p2', location: 'A-2', expected: 7, counted: 8, at: y26 + 2 },
  { runId: 'r4', partId: 'gone', location: 'X-9', expected: 2, counted: 0, at: y26 + 3 },
  { runId: 'r4', partId: 'p1', location: 'A-1', expected: 1, counted: 1, at: y25 },
]
console.log('years:', packYears(counts).join(','))
for (const g of packData(2026, runs, counts as never, [{ id: 'p1', partNumber: 'P-1', description: 'BEARING' }, { id: 'p2', partNumber: 'P-2', description: 'SEAL' }])) {
  console.log(`pack cage ${g.cage}: ${g.counts} lines, ${g.parts} parts, ${g.matched} matched, net ${g.net}:`, g.lines.map((l) => `${l.pn} ${l.desc} ${l.location} ${l.expected}->${l.counted} (${l.diff})`).join(' | '))
}
console.log('pack fractions:', packData(2026, runs, [{ runId: 'r1', partId: 'p1', location: 'A-1', expected: 0.3, counted: 0.1, at: y26 }, { runId: 'r1', partId: 'p2', location: 'A-1', expected: 0.1, counted: 0.4, at: y26 }] as never, []).map((g) => `${g.net}: ${g.lines.map((l) => l.diff).join(',')}`).join(''))
console.log('pack 2024:', packData(2024, runs, counts as never, []).length)

// Shelf tags in changed blocks
const blocks = new Array(BLOCKS_W * 6).fill(false)
blocks[0] = true; blocks[BLOCKS_W * 5 + 7] = true
console.log('check these:', checkThese([{ partId: 'a', x: 0.05, y: 0.05 }, { partId: 'b', x: 0.5, y: 0.5 }, { partId: 'c', x: 1, y: 1 }, { partId: 'a', x: 0.06, y: 0.1 }], blocks).join(','), '| none:', checkThese(undefined, blocks).length)

// Handwriting: seven-segment-ish digits drawn at different sizes, offsets and stroke widths.
const SEG: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }
function draw(d: string, w: number, h: number, ox: number, oy: number, gw: number, gh: number, t: number, slant: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h).fill(255)
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    for (let s = 0; s <= 40; s++) {
      const x = x0 + ((x1 - x0) * s) / 40, y = y0 + ((y1 - y0) * s) / 40
      for (let dy = -t; dy <= t; dy++) for (let dx = -t; dx <= t; dx++) {
        const xx = Math.round(x + dx + slant * (gh - (y - oy))), yy = Math.round(y + dy)
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) px[yy * w + xx] = 0
      }
    }
  }
  const L = ox, R = ox + gw, T = oy, M = oy + gh / 2, B = oy + gh
  const seg: Record<string, [number, number, number, number]> = { a: [L, T, R, T], b: [R, T, R, M], c: [R, M, R, B], d: [L, B, R, B], e: [L, M, L, B], f: [L, T, L, M], g: [L, M, R, M] }
  for (const s of SEG[d]) line(...seg[s])
  return px
}
const train: DigitSample[] = []
for (const d of Object.keys(SEG)) for (const [ox, oy, gw, gh, t, sl] of [[4, 4, 14, 24, 1, 0], [8, 2, 12, 26, 2, 0.1], [2, 6, 16, 22, 1, 0.05]]) train.push({ d, f: digitFeature(draw(d, 30, 34, ox, oy, gw, gh, t, sl), 30, 34)!, at: 1 })
let right = 0, wrong = 0, none = 0
for (const d of Object.keys(SEG)) {
  const g = suggestDigit(digitFeature(draw(d, 30, 34, 6, 3, 13, 25, 1, 0.08), 30, 34)!, train)
  if (g === d) right++
  else if (g === undefined) none++
  else wrong++
}
console.log(`handwriting: ${right} right, ${none} no suggestion, ${wrong} wrong of 10`)
console.log('handwriting with few samples:', suggestDigit(train[0].f, train.slice(0, 10)) ?? '(none)')
// A scribble that isn't a digit gets no suggestion.
const scrib = new Uint8ClampedArray(30 * 34).fill(255)
for (let i = 0; i < 30 * 34; i += 3) scrib[i] = 0
console.log('scribble:', suggestDigit(digitFeature(scrib, 30, 34)!, train) ?? '(none)')
console.log('blank box:', digitFeature(new Uint8ClampedArray(100).fill(255), 10, 10) ?? '(none)')
const kept = keepSamples(Array.from({ length: 40 }, (_, i) => ({ d: '7', f: [], at: i })), [{ d: '7', f: [], at: 99 }, { d: '1', f: [], at: 99 }])
console.log('keep:', kept.length, kept.filter((s) => s.d === '7').length, Math.min(...kept.filter((s) => s.d === '7').map((s) => s.at)), kept.some((s) => s.at === 99 && s.d === '7'))
