import { lookAlikes } from '../../src/lib/dupeGuard'
import { emptyPart, type Part } from '../../src/lib/db'
const mk = (id: string, x: Partial<Part>): Part => ({ ...emptyPart('1'), id, ...x })
const all = [
  mk('A', { partNumber: '6205-2RS', description: 'Bearing, ball', location: 'A-01' }),
  mk('B', { partNumber: 'SKF-6205ZZ', description: 'Bearing, ball 6205 shielded', manufacturer: 'SKF', location: 'B-02', cage: '2' }),
  mk('C', { partNumber: 'LF3349', description: 'Oil filter', altNumbers: 'P550335; B7299', location: 'C-01' }),
  mk('D', { partNumber: 'OLD-1', description: 'Bearing, ball 6205-2RS', obsolete: true }),
]
const where = (p: Part) => `${p.cage}/${p.location}`
const show = (label: string, d: Partial<Part>) => console.log(label, '->', JSON.stringify(lookAlikes(mk('NEW', d), all, where).map((x) => `${x.part.id}: ${x.why}`)))
show('same pn same shelf', { partNumber: '6205-2rs', location: 'A-01' })
show('same pn other shelf', { partNumber: '6205 2RS', location: 'A-09' })
show('size match', { partNumber: 'NSK 6205DDU', description: 'Bearing' })
show('cross-ref', { partNumber: 'X-9', mfrPartNumber: 'p550335' })
show('nothing', { partNumber: 'ZZ-1', description: 'Hose' })
show('empty', {})
