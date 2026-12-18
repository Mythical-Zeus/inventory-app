import { parseCure, isoDate } from '../../src/lib/shelflife.ts'
for (const s of ['2Q24', 'Q3 2023', '2024-05', '05/2024', '5/24', '2024-05-17', '2024-02-31', '2024-13', '5/17/24', '05/17/2024', '13/01/2024', '2/30/24', '12.2023']) { const d = parseCure(s); console.log(s, '→', d ? isoDate(d) : '—') }
