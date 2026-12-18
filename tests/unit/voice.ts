import { spokenQuery } from '../../src/lib/voice.ts'
for (const s of ['half inch NPT elbow', 'six two oh five', 'Find a 6205 bearing', 'three eighths by two', 'one and a half inch pipe', 'dash 8 JIC', 'M8 bolts', 'metric 10 nut', 'show me the 3V500 belt', 'Where are the five sixteenths washers', 'quarter inch ball valve', 'SKF 6205 2RS', 'part number A42']) console.log(JSON.stringify(s), '→', JSON.stringify(spokenQuery(s)))
console.log(spokenQuery("two and three quarter inch"), "|", spokenQuery("1 and a half"), "|", spokenQuery("brass fittings"), "|", spokenQuery("gauges"))
for (const s of ['A 42', 'a 42 belt', 'B 56', 'find a 10 inch hose', 'a 12 mm bolt', '6 by 20', 'six two oh five', 'a 6205 bearing']) console.log(JSON.stringify(s), '→', JSON.stringify(spokenQuery(s)))
