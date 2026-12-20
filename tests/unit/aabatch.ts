import { emptyPart, type HistoryEntry, type Part } from '../../src/lib/db'
import { itemsToLines, looksLikePn, matchManual, pnKey } from '../../src/lib/manual'
import { reelLength, reelOut, toOut } from '../../src/lib/reel'
import { parseWeight } from '../../src/lib/btscale'
import { sniffType } from '../../src/lib/image'
import { canUndo, canUndoCount, shown } from '../../src/lib/changes'

const mk = (id: string, x: Partial<Part>): Part => ({ ...emptyPart('1'), id, ...x })

// Manual: numbers alone, split by spaces, alternate numbers, noise left out.
const parts = [mk('B', { partNumber: '6205-2RS' }), mk('S', { partNumber: 'SL-40', altNumbers: 'CR-12345; X9' }), mk('V', { partNumber: 'V1', vendorPn: 'GR 4L460' }), mk('F', { partNumber: 'FUSE', mfrPartNumber: 'FRN-R-30' })]
const pages = [
  ['Page 3 of 10   Revised 04/12/2021', '1  Bearing, ball  6205 2RS  2', '2  Seal  (CR-12345)  1', 'Motor 5 HP 230V 60Hz 1750RPM 12.5mm'],
  ['Belt GR-4L460 or equivalent', 'Fuse frn r 30 class RK5', 'Coupling ZZ-99881, insert ZZ-99882', '6205 is the bearing series'],
]
const r = matchManual(pages, parts)
console.log('hits:', r.hits.map((h) => `${h.part.id}@p${h.page}`).join(' '), '| words:', r.words)
console.log('others:', r.others.map((o) => o.number).join(' '))
console.log('pnKey:', pnKey(' 6205-2rs/C3 '), '| looks:', ['6205', '12345', '2021', '04/12/2021', '230V', '12.5mm', 'ZZ-99881', 'A1', 'HP', '1750RPM', '3.75'].map((w) => `${w}=${looksLikePn(w) ? 'y' : 'n'}`).join(' '))
console.log('lines:', JSON.stringify(itemsToLines([{ str: 'Part', transform: [1, 0, 0, 1, 10, 700] }, { str: '6205-', transform: [1, 0, 0, 1, 40, 700] }, { str: '2RS', transform: [1, 0, 0, 1, 70, 700], hasEOL: true }, { str: 'Next line', transform: [1, 0, 0, 1, 10, 680] }, { str: 'Third', transform: [1, 0, 0, 1, 10, 660] }])))
console.log('split pn found:', matchManual([['Part 6205- 2RS']], parts).hits.map((h) => h.part.id).join(','))

// Reel: 12 AWG on a 5" core, 6" wide, 12" across -> ~2765 ft; mm in, metres out.
const L = reelLength(12, 5, 6, 0.13)!
console.log('reel in:', Math.round(L), '| ft:', toOut(L, 'in', 'ft'), '| m:', toOut(L, 'in', 'm'), '| mm reel to m:', toOut(reelLength(304.8, 127, 152.4, 3.302)!, 'mm', 'm'))
console.log('bad sizes:', reelLength(5, 5, 6, 0.13), reelLength(12, 5, 0, 0.13), reelLength(4, 5, 6, 0.1), '| out for FT/M/metres/EA:', ['FT', 'M', 'metres', 'EA'].map(reelOut).join(' '))

// Bluetooth weight: kg (0.005 steps) and lb (0.01 steps), unsuccessful and short packets.
const dv = (flags: number, raw: number) => { const d = new DataView(new ArrayBuffer(3)); d.setUint8(0, flags); d.setUint16(1, raw, true); return d }
console.log('weight:', JSON.stringify(parseWeight(dv(0, 20))), JSON.stringify(parseWeight(dv(1, 110))), JSON.stringify(parseWeight(dv(0b1111, 65534))), parseWeight(dv(0, 0xffff)), parseWeight(new DataView(new ArrayBuffer(2))))

// Image type from the first bytes.
const b = (...x: number[]) => new Uint8Array([...x, ...new Array(12).fill(0)].slice(0, 12))
console.log('sniff:', sniffType(b(0xff, 0xd8, 0xff, 0xe0)), sniffType(b(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50)), sniffType(b(0x89, 0x50, 0x4e, 0x47)), JSON.stringify(sniffType(b(1, 2, 3))))

// Undo: allowed only while every field still holds what the change set.
const P = mk('P', { location: 'C-02', quantity: 7, critical: true, useBy: '' })
const h = (changes: HistoryEntry['changes']): HistoryEntry => ({ partId: 'P', at: 1, reason: 'Edited', changes })
console.log('undo loc:', JSON.stringify(canUndo(h([{ field: 'Location', from: 'B-07', to: 'C-02' }]), P)))
console.log('undo loc+notes:', JSON.stringify(canUndo(h([{ field: 'Location', from: 'B-07', to: 'C-02' }, { field: 'Notes', from: '', to: 'changed' }]), P)))
console.log('changed since:', JSON.stringify(canUndo(h([{ field: 'Location', from: 'B-07', to: 'C-09' }]), P)))
console.log('switch:', JSON.stringify(canUndo(h([{ field: 'Critical', from: 'No', to: 'Yes' }]), P)), '| qty:', JSON.stringify(canUndo(h([{ field: 'Quantity', from: '3', to: '7' }]), P)))
console.log('notes only:', JSON.stringify(canUndo(h([{ field: 'Notes', from: '', to: 'changed' }]), P)), '| added:', JSON.stringify(canUndo(h([]), P)), '| deleted:', JSON.stringify(canUndo(h([{ field: 'Location', from: 'A', to: 'B' }]), undefined)))
console.log('shown:', shown(P, 'critical'), shown(P, 'obsolete'), JSON.stringify(shown(P, 'useBy')), shown(P, 'quantity'))
const c = { runId: 'R', partId: 'P', location: '', expected: 5, counted: 7, at: 10 }
console.log('count undo:', canUndoCount(c, P, 10).kind, canUndoCount(c, P, 20).kind, canUndoCount({ ...c, counted: 5, expected: 5 }, P, 10).kind, canUndoCount(c, { ...P, quantity: 8 }, 10).kind)
