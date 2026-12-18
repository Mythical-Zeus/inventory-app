import { decodeThread, identify } from '../../src/lib/threads.ts'
for (const q of ['1/4-20', '3/8-16 UNC', '#10-32', '9/16-18', 'M8', 'M10x1.25', 'M12 X 1.5', '1/2 NPT', '1/2-14 NPT', 'G1/4', 'R 3/8', '1/2 BSPT', '-8 JIC', 'ORFS -6', 'JIC-6', '#6 ORB', 'SAE45 -6', 'L12', 'S16', '1-8', '1-1/16-12', '13/16-16', '1/4-21', 'M7'])
  { const d = decodeThread(q); console.log(q.padEnd(12), d ? d.title + ' | ' + d.facts.map(([k, v]) => k + ': ' + v).join(' ; ') : '—') }
const show = (l: string, r: ReturnType<typeof identify>) => console.log(l, r.map((m) => m.spec.name + (m.fittings.length ? ' [' + m.fittings.map((f) => f.type + f.dash).join(',') + ']' : '')).join(' | '))
show('OD 14.1mm 18tpi', identify(14.1, 18))
show('OD 0.835in 14tpi', identify(0.835 * 25.4, 14))
show('OD 20.9mm 14tpi', identify(20.9, 14))
show('OD 7.9mm p1.25', identify(7.9, undefined, 1.25))
show('OD 12.0mm p1.5', identify(12, undefined, 1.5))
show('OD 6.3mm none', identify(6.3))
show('OD 13.3 19tpi', identify(13.3, 19))
