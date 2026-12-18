import { parseCsv, toCsv } from '../../src/lib/csv.ts'
// Formula guard, quoting and round trips.
const cells = ['=SUM(A1:A3)', '@cmd', '-8 JIC', '+24V', "'=already", 'a,b', 'say "hi"', ' lead', 'line\nbreak', "'plain", '', 'BRG 6205']
const text = toCsv([cells, [1, -2, 3.5, 0, '0042', '=1+1', '@', '=', "'", 'x', 'y', 'z']])
console.log(JSON.stringify(text))
const back = parseCsv(text)
console.log('row 1 round trip:', JSON.stringify(back[0]) === JSON.stringify(cells) ? 'same' : JSON.stringify(back[0]))
console.log('row 2:', JSON.stringify(back[1]))
// A file saved by Excel with the guard still in place reads as the original value.
console.log(JSON.stringify(parseCsv("ID,Part Number\r\nA1,'=X1\r\nA2,'@Y\r\nA3,'-Z\r\n")))
