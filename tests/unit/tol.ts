import { looseTests, searchParts } from '../../src/lib/search'
import { emptyPart, type Part } from '../../src/lib/db'

const mk = (id: string, partNumber: string, description: string, extra: Partial<Part> = {}): Part => ({ ...emptyPart(), id, partNumber, description, ...extra })
const parts = [
  mk('A1', '6205-2RS', 'Bearing, ball'),
  mk('A2', 'HX-500', 'Bolt, hex 3/8-16 x 1-1/2 zinc'),
  mk('A3', 'P-0042', 'Pipe nipple 0.375 in brass'),
  mk('A4', '1OB-778', 'Filter element', { mfrPartNumber: 'LF3349' }),
  mk('A5', 'SPACER', 'Spacer 1/2" OD, 1.5 long'),
  mk('A6', 'WASH-1', 'Washer flat 11/2 mm'),
]
const show = (q: string) => console.log(JSON.stringify(q), '->', searchParts(parts, q).map((p) => p.id).join(' ') || '(none)')
for (const q of ['62052RS', '6205 2rs', '62O5-2RS', 'IOB778', '1ob778', 'LF3349', 'lf3349', '.375', '0.375', '3/8', '3/8"', '3/8 inch', '1.5', '1-1/2', '1/2', '0.5', '1/2in', 'P42', '0042', '042', 'bearing 6205', 'nothing'])
  show(q)
console.log('loose tests for 1/2":', looseTests('1/2"').length)
