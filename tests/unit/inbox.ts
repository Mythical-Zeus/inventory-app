import { matchPhoto } from '../../src/lib/inbox'
import { emptyPart, type Part } from '../../src/lib/db'
const mk = (id: string, x: Partial<Part>): Part => ({ ...emptyPart('1'), id, ...x })
const parts = [mk('A', { partNumber: '6205-2RS' }), mk('B', { partNumber: '6205-ZZ' }), mk('C', { partNumber: 'LF3349', barcodes: ['012345678905'] }), mk('D', { partNumber: 'X1', mfrPartNumber: 'BI4-M12-AP6X' })]
const show = (label: string, r: { upc?: string; numbers: { value: string; why: string; score: number }[]; lines: string[] }) => { const m = matchPhoto(parts, r); console.log(label, '->', m.best?.id ?? '-', m.options.map((p) => p.id).join(','), m.via ?? '') }
show('upc', { upc: '12345678905', numbers: [], lines: [] })
show('exact pn', { numbers: [], lines: ['SKF', '6205-2RS', 'MADE IN ITALY'] })
show('ambiguous', { numbers: [], lines: ['6205'] })
show('mfr #', { numbers: [{ value: 'BI4-M12-AP6X', why: '', score: 1 }], lines: ['TURCK'] })
show('nothing', { numbers: [], lines: ['HELLO'] })
