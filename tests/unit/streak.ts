import { readLabelPath, shelfCheck } from '../../src/lib/streak'
import { emptyPart, type Part } from '../../src/lib/db'
const mk = (id: string, cage: Part['cage'], location: string, extra: Partial<Part> = {}): Part => ({ ...emptyPart(cage), id, partNumber: 'PN-' + id, location, ...extra })
const all = [mk('A', '1', 'A1'), mk('B', '1', 'A1'), mk('C', '1', 'a1 '), mk('D', '1', 'A2'), mk('E', '2', 'A1'), mk('F', '1', 'A1', { obsolete: true })]
const ids = (ps: Part[]) => ps.map((p) => p.id).join(',') || '-'
const show = (label: string, r: ReturnType<typeof shelfCheck>) => console.log(label, JSON.stringify(r.shelf ?? null), 'missing', ids(r.missing), 'elsewhere', ids(r.elsewhere))
const by = (s: string) => s.split('').map((c) => all.find((p) => p.id === c)!)
show('A,D on A1-majority?', shelfCheck(by('AD'), all))
show('A,B,D', shelfCheck(by('ABD'), all))
show('label A1 + D,E', shelfCheck(by('DE'), all, { cage: '1', loc: 'A1' }))
show('none', shelfCheck([], all))
console.log(JSON.stringify(readLabelPath('/part/AB12')), JSON.stringify(readLabelPath('/shelf/2/A%20-%203')), JSON.stringify(readLabelPath('/machine/X')))
