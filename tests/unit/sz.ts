import { decode, decodePart } from '../../src/lib/sizes.ts'
const show = (q: string) => { const d = decode(q); console.log(q.padEnd(16), d ? `${d.kind} | ${d.key} | ${d.code} | ${d.title} | v=${d.variant ?? ''} | dims=${JSON.stringify(d.dims ?? {})} | ${d.facts.map(([k, v]) => k + ': ' + v).join(' ; ')}` : '—') }
;['6205-2RS', '6205-LLU', '6205 DDU C3', '6205-2Z', '6205', 'R8-2RS', 'UCP205-16', 'A42', '3V500', '-214', '20x2',
  '40', 'RC40-2', '#60', '60H', '40-1R', '50CL', '08B-1', '16B-2', '40B18', '50BS20 1-1/4', '60BTB24', '35A60',
  '25x47x7', '25x47x7 TC', '1.000x1.500x.250', 'TC 30x52x10', '25x52x15', '184T', '56C', '145TC', '286TS', '213', '405U', '56',
  '1/4-20', 'M8', '1/2 NPT', '-8 JIC', 'L12'].forEach(show)
const P = (partNumber: string, description: string, extra: object = {}) => ({ partNumber, mfrPartNumber: '', description, manufacturer: '', altNumbers: '', ...extra })
for (const [pn, desc] of [['C-100', 'ROLLER CHAIN #40 10FT'], ['C-101', '40 ROLLER CHAIN'], ['SP-1', 'SPROCKET 40B18 1"'], ['S-1', 'OIL SEAL 25X47X7'], ['S-2', 'SEAL, 1.375 X 2.000 X .250 CRW1'],
  ['M-1', 'MOTOR 5HP 184TC 1800RPM'], ['F-1', 'HCS 1/2-13 X 2 GR5'], ['F-2', 'ELBOW 90 1/2 NPT BRASS'], ['F-3', 'ADAPTER -8 JIC X -8 ORB'], ['X-1', 'GASKET 40'], ['X-2', 'PUMP 184 GPM'], ['X-3', 'BOLT M10 X 30'], ['X-4', 'WIDGET 25x47x7']] as [string, string][]) {
  const d = decodePart(P(pn, desc)); console.log(pn.padEnd(6), desc.padEnd(32), d ? `${d.kind} ${d.code}` : '—')
}
