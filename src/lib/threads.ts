/**
 * Thread and fitting tables (offline): Unified inch (UNC/UNF), ISO metric, NPT, BSP,
 * and hydraulic fitting ends (JIC 37°, SAE 45°, ORB, ORFS, DIN 24° metric).
 * Check against a catalog or thread gauge before ordering: these are the standard nominal values.
 */

export interface ThreadSpec {
  /** "1/4-20 UNC", "M8 x 1.25", "1/2-14 NPT" */
  name: string
  family: 'UNC' | 'UNF' | 'UNEF' | 'Metric' | 'Metric fine' | 'NPT' | 'BSP'
  /** Major (outside) diameter in mm. */
  od: number
  /** Threads per inch (metric: 25.4 / pitch). */
  tpi: number
  /** Metric pitch in mm. */
  pitch?: number
  /** Thread angle: 60° (UN, metric, NPT) or 55° (BSP). */
  angle: 60 | 55
  tapered?: boolean
  tapDrill?: string
  note?: string
}

const IN = 25.4
/** [size, major dia (in), UNC tpi, UNF tpi, UNC tap drill, UNF tap drill] */
const UN: [string, number, number | null, number | null, string, string][] = [
  ['#0', 0.06, null, 80, '', '3/64'], ['#1', 0.073, 64, 72, '#53', '#53'], ['#2', 0.086, 56, 64, '#50', '#50'],
  ['#3', 0.099, 48, 56, '#47', '#45'], ['#4', 0.112, 40, 48, '#43', '#42'], ['#5', 0.125, 40, 44, '#38', '#37'],
  ['#6', 0.138, 32, 40, '#36', '#33'], ['#8', 0.164, 32, 36, '#29', '#29'], ['#10', 0.19, 24, 32, '#25', '#21'],
  ['#12', 0.216, 24, 28, '#16', '#14'], ['1/4', 0.25, 20, 28, '#7', '#3'], ['5/16', 0.3125, 18, 24, 'F', 'I'],
  ['3/8', 0.375, 16, 24, '5/16', 'Q'], ['7/16', 0.4375, 14, 20, 'U', '25/64'], ['1/2', 0.5, 13, 20, '27/64', '29/64'],
  ['9/16', 0.5625, 12, 18, '31/64', '33/64'], ['5/8', 0.625, 11, 18, '17/32', '37/64'], ['3/4', 0.75, 10, 16, '21/32', '11/16'],
  ['7/8', 0.875, 9, 14, '49/64', '13/16'], ['1', 1, 8, 12, '7/8', '59/64'], ['1-1/8', 1.125, 7, 12, '63/64', '1-3/64'],
  ['1-1/4', 1.25, 7, 12, '1-7/64', '1-11/64'], ['1-3/8', 1.375, 6, 12, '1-7/32', '1-19/64'], ['1-1/2', 1.5, 6, 12, '1-11/32', '1-27/64'],
  ['1-3/4', 1.75, 5, null, '1-9/16', ''], ['2', 2, 4.5, null, '1-25/32', ''],
]
/** Extra fine / special threads used by hydraulic fittings, not in the UNC/UNF columns. */
const UNS: [string, number, number][] = [
  ['5/16', 0.3125, 24], ['3/8', 0.375, 24], ['7/16', 0.4375, 20], ['1/2', 0.5, 20], ['9/16', 0.5625, 18], ['5/8', 0.625, 18],
  ['11/16', 0.6875, 16], ['3/4', 0.75, 16], ['13/16', 0.8125, 16], ['7/8', 0.875, 14], ['1', 1, 14], ['1-1/16', 1.0625, 12], ['1-1/16', 1.0625, 14],
  ['1-3/16', 1.1875, 12], ['1-5/16', 1.3125, 12], ['1-7/16', 1.4375, 12], ['1-5/8', 1.625, 12], ['1-11/16', 1.6875, 12],
  ['1-7/8', 1.875, 12], ['2', 2, 12], ['2-1/2', 2.5, 12],
]
/** [size, coarse pitch, fine pitches, hex head wrench (ISO / DIN), socket head hex key] */
const METRIC: [number, number, number[], string, string][] = [
  [2, 0.4, [], '4', '1.5'], [2.5, 0.45, [], '5', '2'], [3, 0.5, [], '5.5', '2.5'], [4, 0.7, [], '7', '3'], [5, 0.8, [], '8', '4'],
  [6, 1, [0.75], '10', '5'], [8, 1.25, [1], '13', '6'], [10, 1.5, [1.25, 1], '16 (DIN 17)', '8'], [12, 1.75, [1.5, 1.25], '18 (DIN 19)', '10'],
  [14, 2, [1.5], '21 (DIN 22)', '12'], [16, 2, [1.5], '24', '14'], [18, 2.5, [1.5], '27', '14'], [20, 2.5, [1.5], '30', '17'],
  [22, 2.5, [1.5], '34 (DIN 32)', '17'], [24, 3, [2], '36', '19'], [27, 3, [2], '41', '19'], [30, 3.5, [2], '46', '22'], [36, 4, [3], '55', '27'],
]
/** Hex head bolt wrench and socket-head hex key, inch sizes. */
const UN_HEX: Record<string, [string, string]> = {
  '#4': ['1/4', '3/32'], '#6': ['5/16', '7/64'], '#8': ['11/32', '9/64'], '#10': ['3/8', '5/32'], '1/4': ['7/16', '3/16'], '5/16': ['1/2', '1/4'],
  '3/8': ['9/16', '5/16'], '7/16': ['5/8', '3/8'], '1/2': ['3/4', '3/8'], '9/16': ['13/16', '7/16'], '5/8': ['15/16', '1/2'], '3/4': ['1-1/8', '5/8'],
  '7/8': ['1-5/16', '3/4'], '1': ['1-1/2', '3/4'], '1-1/8': ['1-11/16', '7/8'], '1-1/4': ['1-7/8', '7/8'], '1-1/2': ['2-1/4', '1'],
}
/** [nominal, OD (in), tpi, tap drill] */
const NPT: [string, number, number, string][] = [
  ['1/16', 0.3125, 27, 'C'], ['1/8', 0.405, 27, 'R'], ['1/4', 0.54, 18, '7/16'], ['3/8', 0.675, 18, '37/64'], ['1/2', 0.84, 14, '23/32'],
  ['3/4', 1.05, 14, '59/64'], ['1', 1.315, 11.5, '1-5/32'], ['1-1/4', 1.66, 11.5, '1-1/2'], ['1-1/2', 1.9, 11.5, '1-47/64'],
  ['2', 2.375, 11.5, '2-7/32'], ['2-1/2', 2.875, 8, '2-5/8'], ['3', 3.5, 8, '3-1/4'],
]
/** [nominal, OD (mm), tpi] — same for BSPP (G, parallel) and BSPT (R, tapered). */
const BSP: [string, number, number][] = [
  ['1/16', 7.72, 28], ['1/8', 9.73, 28], ['1/4', 13.16, 19], ['3/8', 16.66, 19], ['1/2', 20.96, 14], ['5/8', 22.91, 14], ['3/4', 26.44, 14],
  ['7/8', 30.2, 14], ['1', 33.25, 11], ['1-1/4', 41.91, 11], ['1-1/2', 47.8, 11], ['2', 59.61, 11], ['2-1/2', 75.18, 11], ['3', 87.88, 11],
]

const fmt = (n: number) => String(+n.toFixed(2))
const unName = (size: string, tpi: number, fam: string) => `${size}-${tpi} ${fam}`

export const THREADS: ThreadSpec[] = [
  ...UN.flatMap(([s, d, c, f, tc, tf]) => [
    ...(c ? [{ name: unName(s, c, 'UNC'), family: 'UNC' as const, od: d * IN, tpi: c, angle: 60 as const, tapDrill: tc }] : []),
    ...(f ? [{ name: unName(s, f, 'UNF'), family: 'UNF' as const, od: d * IN, tpi: f, angle: 60 as const, tapDrill: tf }] : []),
  ]),
  ...UNS.filter(([s, , t]) => !UN.some(([s2, , c, f]) => s2 === s && (c === t || f === t))).map(([s, d, t]) => ({ name: unName(s, t, 'UN'), family: 'UNEF' as const, od: d * IN, tpi: t, angle: 60 as const, note: 'Fitting thread' })),
  ...METRIC.flatMap(([d, p, fine]) => [
    { name: `M${d} x ${p}`, family: 'Metric' as const, od: d, tpi: IN / p, pitch: p, angle: 60 as const, tapDrill: `${fmt(d - p)} mm` },
    ...fine.map((fp) => ({ name: `M${d} x ${fp}`, family: 'Metric fine' as const, od: d, tpi: IN / fp, pitch: fp, angle: 60 as const, tapDrill: `${fmt(d - fp)} mm` })),
  ]),
  // Metric fine threads on DIN 24° cone fittings (not in the bolt table).
  ...[[26, 1.5], [45, 2], [52, 2], [42, 2]].filter(([d, p]) => !METRIC.some(([d2, , f]) => d2 === d && f.includes(p)))
    .map(([d, p]) => ({ name: `M${d} x ${p}`, family: 'Metric fine' as const, od: d, tpi: IN / p, pitch: p, angle: 60 as const, note: 'Fitting thread' })),
  ...NPT.map(([s, d, t, td]) => ({ name: `${s}-${t} NPT`, family: 'NPT' as const, od: d * IN, tpi: t, angle: 60 as const, tapered: true, tapDrill: td, note: 'Tapered 1:16, seals on the threads (tape/paste)' })),
  ...BSP.map(([s, d, t]) => ({ name: `${s} BSP (G / R) ${t} TPI`, family: 'BSP' as const, od: d, tpi: t, angle: 55 as const, note: 'G = parallel (BSPP), R = tapered (BSPT)' })),
]

// ---------- Hydraulic fittings ----------
export interface FittingEnd { type: string; dash: string; thread: string; tube?: string; seat: string }
const JIC_T: Record<string, string> = { '-2': '5/16-24', '-3': '3/8-24', '-4': '7/16-20', '-5': '1/2-20', '-6': '9/16-18', '-8': '3/4-16', '-10': '7/8-14', '-12': '1-1/16-12', '-14': '1-3/16-12', '-16': '1-5/16-12', '-20': '1-5/8-12', '-24': '1-7/8-12', '-32': '2-1/2-12' }
const SAE45_T: Record<string, string> = { '-2': '5/16-24', '-3': '3/8-24', '-4': '7/16-20', '-5': '1/2-20', '-6': '5/8-18', '-8': '3/4-16', '-10': '7/8-14', '-12': '1-1/16-14' }
const ORFS_T: Record<string, string> = { '-4': '9/16-18', '-6': '11/16-16', '-8': '13/16-16', '-10': '1-14', '-12': '1-3/16-12', '-16': '1-7/16-12', '-20': '1-11/16-12', '-24': '2-12' }
/** DIN 2353 / ISO 8434-1 24° cone: [series+tube OD mm, thread] */
const DIN24: [string, string][] = [
  ['L6', 'M12 x 1.5'], ['L8', 'M14 x 1.5'], ['L10', 'M16 x 1.5'], ['L12', 'M18 x 1.5'], ['L15', 'M22 x 1.5'], ['L18', 'M26 x 1.5'], ['L22', 'M30 x 2'],
  ['L28', 'M36 x 2'], ['L35', 'M45 x 2'], ['L42', 'M52 x 2'], ['S6', 'M14 x 1.5'], ['S8', 'M16 x 1.5'], ['S10', 'M18 x 1.5'], ['S12', 'M20 x 1.5'],
  ['S14', 'M22 x 1.5'], ['S16', 'M24 x 1.5'], ['S20', 'M30 x 2'], ['S25', 'M36 x 2'], ['S30', 'M42 x 2'], ['S38', 'M52 x 2'],
]
const tube = (dash: string) => { const n = Number(dash.slice(1)); const w = Math.floor(n / 16), r = n % 16; const g = (a: number, b: number): number => (b ? g(b, a % b) : a); const k = g(r, 16); return `${w ? w + (r ? '-' : '') : ''}${r ? `${r / k}/${16 / k}` : ''}″` }

export const SEATS: Record<string, string> = {
  JIC: '37° flare (cone) seat, metal-to-metal. Most common US hydraulic fitting.',
  'SAE 45°': '45° flare seat. Refrigeration, fuel, low-pressure lines. Looks like JIC: check the angle.',
  ORB: 'SAE O-ring boss: straight thread, O-ring on the male under the hex, seals against a flat spot face. Same threads as JIC.',
  ORFS: 'O-ring face seal: flat face with an O-ring in a groove on the male. No cone.',
  NPT: 'Tapered thread, seals on the threads (tape or paste). 60° thread.',
  BSPP: 'British parallel (G): straight 55° thread, seals with a bonded washer or a 30° cone.',
  BSPT: 'British tapered (R): tapered 55° thread, seals on the threads. Close to NPT but not the same.',
  'DIN 24°': 'Metric 24° cone (bite type, DIN 2353 / ISO 8434-1). L = light, S = heavy series; number = tube OD in mm.',
}

export const FITTINGS: FittingEnd[] = [
  ...Object.entries(JIC_T).map(([dash, thread]) => ({ type: 'JIC', dash, thread, tube: tube(dash), seat: SEATS.JIC })),
  ...Object.entries(JIC_T).map(([dash, thread]) => ({ type: 'ORB', dash, thread, tube: tube(dash), seat: SEATS.ORB })),
  ...Object.entries(SAE45_T).map(([dash, thread]) => ({ type: 'SAE 45°', dash, thread, tube: tube(dash), seat: SEATS['SAE 45°'] })),
  ...Object.entries(ORFS_T).map(([dash, thread]) => ({ type: 'ORFS', dash, thread, tube: tube(dash), seat: SEATS.ORFS })),
  ...DIN24.map(([s, thread]) => ({ type: 'DIN 24°', dash: s, thread, tube: `${s.slice(1)} mm`, seat: SEATS['DIN 24°'] })),
]

/** Normalises "M12x1.5", "M12 X 1.5" → "M12 x 1.5"; "9/16-18" stays. */
const normThread = (s: string) => s.toUpperCase().replace(/\s+/g, '').replace(/^M(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)$/, 'M$1 x $2')
/** Fitting ends that use this thread. */
export const fittingsFor = (thread: string) => FITTINGS.filter((f) => normThread(f.thread) === normThread(thread))

// ---------- Identify from measurements ----------
export interface Match { spec: ThreadSpec; odOff: number; fittings: FittingEnd[] }

/**
 * Threads that fit a measured outside diameter (mm) and thread count (TPI, or pitch in mm).
 * A male thread measures a little under nominal; tapered pipe threads vary along the length, so they get more room.
 */
export function identify(odMm: number, tpi?: number, pitchMm?: number): Match[] {
  if (!(odMm > 0)) return []
  const t = tpi ?? (pitchMm ? IN / pitchMm : undefined)
  return THREADS
    .filter((s) => {
      const tol = s.tapered ? Math.max(0.6, s.od * 0.05) : Math.max(0.35, s.od * 0.035)
      if (Math.abs(odMm - s.od) > tol) return false
      if (t && Math.abs(t - s.tpi) / s.tpi > 0.04) return false
      return true
    })
    .map((spec) => ({ spec, odOff: Math.abs(odMm - spec.od), fittings: fittingsFor(spec.name.replace(/ (UNC|UNF|UN)$/, '').replace(/ NPT$/, '')) }))
    .sort((a, b) => a.odOff - b.odOff)
}

// ---------- Decode typed thread names ----------
export interface ThreadInfo { spec?: ThreadSpec; facts: [string, string][]; title: string; key: string; code: string }

/** "1/4-20", "3/8-16 UNC", "#10-32", "M8", "M8x1.25", "1/2 NPT", "1/2-14NPT", "G1/4", "R 3/8", "-8 JIC", "ORFS -6", "L12" */
export function decodeThread(raw: string): ThreadInfo | undefined {
  const t = raw.toUpperCase().trim().replace(/[″"]/g, '').replace(/\s+/g, ' ')
  // Fitting ends: "-8 JIC", "JIC-8", "#8 ORB", "ORFS -6", "SAE45 -6"
  let m = /^(?:(JIC|ORB|ORFS|SAE ?45°?|SAE)\s*[-#]?\s*(\d{1,2})|[-#](\d{1,2})\s*(JIC|ORB|ORFS|SAE ?45°?))$/.exec(t)
  if (m) {
    const ty = (m[1] ?? m[4]).replace(/\s/g, '')
    const type = ty.startsWith('SAE45') ? 'SAE 45°' : ty === 'SAE' ? 'ORB' : ty
    const dash = '-' + (m[2] ?? m[3])
    const f = FITTINGS.find((x) => x.type === type && x.dash === dash)
    if (!f) return undefined
    return { title: `${f.type} ${f.dash} fitting end`, key: `F:${f.type}${f.dash}`, code: `${f.dash} ${f.type}`, facts: [['Thread', f.thread], ['Tube OD', f.tube ?? ''], ['Seal', f.seat], ...sameThreadOthers(f)] }
  }
  m = /^([LS])(6|8|10|12|14|15|16|18|20|22|25|28|30|35|38|42)$/.exec(t)
  if (m) {
    const f = FITTINGS.find((x) => x.type === 'DIN 24°' && x.dash === m![1] + m![2])
    if (f) return { title: `DIN 24° cone fitting, ${m[1] === 'L' ? 'light' : 'heavy'} series`, key: `F:DIN${f.dash}`, code: f.dash, facts: [['Tube OD', f.tube ?? ''], ['Thread', f.thread], ['Seal', f.seat]] }
  }
  // Pipe threads
  m = /^(\d(?:-\d{1,2}\/\d{1,2})?|\d{1,2}\/\d{1,2})(?:-(\d{1,2}(?:\.5)?))? ?(NPTF?|NPS)$/.exec(t)
  if (m) {
    const row = NPT.find(([s]) => s === m![1])
    if (!row) return undefined
    const spec = THREADS.find((s) => s.family === 'NPT' && s.name.startsWith(row[0] + '-'))!
    return { spec, title: `${row[0]}″ NPT pipe thread${m[3] === 'NPTF' ? ' (dryseal)' : ''}`, key: `T:NPT${row[0]}`, code: `${row[0]} ${m[3]}`, facts: [['Outside dia.', `${row[1]}″ (${fmt(row[1] * IN)} mm)`], ['Threads per inch', String(row[2])], ['Tap drill', row[3]], ['Seal', SEATS.NPT], ['Not the same as', `${row[0]} BSPT: 55° thread${BSP.find(([s]) => s === row[0])?.[2] === row[2] ? ', same TPI, so it can start and then leak' : ''}`]] }
  }
  m = /^(G|R|RC|RP|BSPP|BSPT|BSP) ?(\d(?:-\d{1,2}\/\d{1,2})?|\d{1,2}\/\d{1,2})$/.exec(t) ?? /^(\d(?:-\d{1,2}\/\d{1,2})?|\d{1,2}\/\d{1,2}) ?(BSPP|BSPT|BSP)$/.exec(t)
  if (m) {
    const [kind, size] = /^\d/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]]
    const row = BSP.find(([s]) => s === size)
    if (!row) return undefined
    const tapered = /^(R|RC|BSPT)$/.test(kind)
    return { spec: THREADS.find((s) => s.family === 'BSP' && s.name.startsWith(size + ' ')), title: `${size}″ BSP${tapered ? 'T (tapered)' : kind === 'BSP' ? '' : 'P (parallel)'} pipe thread`, key: `T:BSP${size}`, code: `${kind} ${size}`, facts: [['Outside dia.', `${row[1]} mm (${fmt(row[1] / IN)}″)`], ['Threads per inch', String(row[2])], ['Thread angle', '55° (Whitworth)'], ['Seal', tapered ? SEATS.BSPT : SEATS.BSPP]] }
  }
  // Metric: M8, M8x1.25, M10 X 1.0
  m = /^M(\d{1,2}(?:\.\d)?)(?: ?[X×] ?(\d(?:\.\d{1,2})?))?$/.exec(t)
  if (m) {
    const d = Number(m[1])
    const row = METRIC.find(([x]) => x === d)
    const p = m[2] ? Number(m[2]) : row?.[1]
    if (!p) return undefined
    const spec = THREADS.find((s) => (s.family === 'Metric' || s.family === 'Metric fine') && s.od === d && s.pitch === p)
    if (!spec) return undefined
    const facts: [string, string][] = [['Pitch', `${p} mm (${spec.family === 'Metric' ? 'coarse' : 'fine'})`], ['Outside dia.', `${d} mm (${fmt(d / IN)}″)`], ['Tap drill', spec.tapDrill ?? '']]
    if (row && spec.family === 'Metric') facts.push(['Hex head wrench', `${row[3]} mm`], ['Socket head hex key', `${row[4]} mm`])
    if (row && spec.family === 'Metric') facts.push(['Fine pitch', row[2].length ? row[2].map((x) => `M${d} x ${x}`).join(', ') : 'none common'])
    const fits = fittingsFor(spec.name)
    if (fits.length) facts.push(['Fitting ends', fits.map((f) => `${f.type} ${f.dash}`).join(', ')])
    return { spec, title: `Metric thread ${spec.name}`, key: `T:${spec.name}`, code: spec.name, facts }
  }
  // Unified inch: 1/4-20, #10-32, 1/2-13 UNC, 9/16-18 UNF, 1-8
  m = /^(#\d{1,2}|\d-\d{1,2}\/\d{1,2}|\d{1,2}\/\d{1,2}|\d) ?- ?(\d{1,2}(?:\.5)?) ?(UNC|UNF|UNEF|UNS|UN)?(?:-?[123][AB])?$/.exec(t)
  if (m) {
    const size = m[1], tpi = Number(m[2])
    const row = UN.find(([s]) => s === size)
    const special = UNS.find(([s, , tt]) => s === size && tt === tpi)
    if (!row && !special) return undefined
    const fam = row?.[2] === tpi ? 'UNC' : row?.[3] === tpi ? 'UNF' : special ? 'UN' : undefined
    if (!fam) return undefined
    const od = (row?.[1] ?? special![1])
    const facts: [string, string][] = [['Series', fam === 'UNC' ? 'UNC (coarse)' : fam === 'UNF' ? 'UNF (fine)' : 'UN special (fitting thread)'], ['Outside dia.', `${od}″ (${fmt(od * IN)} mm)`], ['Threads per inch', String(tpi)]]
    const td = fam === 'UNC' ? row?.[4] : fam === 'UNF' ? row?.[5] : ''
    if (td) facts.push(['Tap drill', td])
    if (UN_HEX[size]) facts.push(['Hex head wrench', UN_HEX[size][0] + '″'], ['Socket head hex key', UN_HEX[size][1] + '″'])
    const other = fam === 'UNC' ? row?.[3] : fam === 'UNF' ? row?.[2] : undefined
    if (other) facts.push([fam === 'UNC' ? 'Fine thread' : 'Coarse thread', `${size}-${other}`])
    const fits = fittingsFor(`${size}-${tpi}`)
    if (fits.length) facts.push(['Fitting ends', fits.map((f) => `${f.type} ${f.dash}`).join(', ')])
    const spec = THREADS.find((s) => s.name === `${size}-${tpi} ${fam === 'UN' ? 'UN' : fam}`)
    return { spec, title: `${fam === 'UN' ? 'Inch' : fam} thread ${size}-${tpi}`, key: `T:${size}-${tpi}`, code: `${size}-${tpi}${fam === 'UN' ? '' : ' ' + fam}`, facts }
  }
  return undefined
}
function sameThreadOthers(f: FittingEnd): [string, string][] {
  const others = FITTINGS.filter((x) => x !== f && normThread(x.thread) === normThread(f.thread))
  return others.length ? [['Same thread as', others.map((x) => `${x.type} ${x.dash}`).join(', ') + ' (different seal: check the seat)']] : []
}

// ---------- Bolt grades ----------
export const GRADES: { mark: string; grade: string; strength: string; note: string }[] = [
  { mark: 'No marks', grade: 'SAE Grade 2', strength: '74 ksi (to 3/4″)', note: 'Low carbon steel. Hardware-store bolts.' },
  { mark: '3 radial lines', grade: 'SAE Grade 5', strength: '120 ksi (to 1″)', note: 'Medium carbon, quenched and tempered. Most common.' },
  { mark: '6 radial lines', grade: 'SAE Grade 8', strength: '150 ksi', note: 'Alloy steel. High strength, less ductile.' },
  { mark: '“A325”', grade: 'ASTM A325', strength: '120 ksi (to 1″)', note: 'Structural (heavy hex).' },
  { mark: '“A490”', grade: 'ASTM A490', strength: '150 ksi', note: 'Structural, high strength. Do not reuse.' },
  { mark: '“8.8”', grade: 'Metric 8.8', strength: '800 MPa (830 above M16)', note: 'Close to SAE Grade 5.' },
  { mark: '“10.9”', grade: 'Metric 10.9', strength: '1040 MPa', note: 'Close to SAE Grade 8.' },
  { mark: '“12.9”', grade: 'Metric 12.9', strength: '1220 MPa', note: 'Socket head cap screws.' },
  { mark: '“18-8”, “304”, “A2-70”', grade: 'Stainless 304 / A2', strength: '≈ 70–100 ksi / 700 MPa', note: 'Corrosion resistant, weaker than Grade 5. Can gall: use anti-seize.' },
  { mark: '“316”, “A4-70”, “A4-80”', grade: 'Stainless 316 / A4', strength: '700–800 MPa', note: 'Better against chemicals and washdown.' },
]
