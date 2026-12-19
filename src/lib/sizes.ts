/**
 * Decodes common maintenance part numbers into sizes: rolling bearings, V / timing / ribbed belts, O-rings,
 * roller chain and sprockets, oil seals, NEMA motor frames, threads and hydraulic fitting ends.
 * Tables are standard ISO / RMA / AS568 / ANSI / NEMA values; everything runs offline.
 */
import { decodeThread } from './threads'

export type SizeKind = 'bearing' | 'belt' | 'oring' | 'chain' | 'sprocket' | 'seal' | 'motor' | 'thread' | 'fitting'
export const KIND_NAME: Record<SizeKind, string> = { bearing: 'Bearing', belt: 'Belt', oring: 'O-ring', chain: 'Roller chain', sprocket: 'Sprocket', seal: 'Oil seal', motor: 'Motor frame', thread: 'Thread', fitting: 'Fitting end' }

/** Sizes in mm, for search by dimension. */
export interface Dims { bore?: number; od?: number; width?: number; id?: number; cs?: number; length?: number; shaft?: number; pitch?: number }

export interface Decoded {
  kind: SizeKind
  /** Sizes in mm (bore, OD, width…), where known. */
  dims?: Dims
  /** Seals / shields / clearance, so "same size" can tell an exact match from a near one ("2RS + C3", "Open"). */
  variant?: string
  /** Same-size key: parts with the same key are the same size (any brand, seal or material). */
  key: string
  /** The code as read, cleaned up ("6205-2RS"). */
  code: string
  title: string
  facts: [string, string][]
  /** Short size text for descriptions ("25MM ID X 52MM OD X 15MM W"). */
  sizeText: string
  /** Modifier for a noun-first description ("BALL", "V", "TIMING"). */
  modifier: string
  noun: string
}

const inch = (mm: number) => (mm / 25.4).toFixed(mm / 25.4 < 1 ? 4 : 3).replace(/0+$/, '').replace(/\.$/, '') + '″'
const mmIn = (mm: number) => `${mm} mm (${inch(mm)})`
const frac16 = (n: number) => {
  const whole = Math.floor(n / 16)
  let num = n % 16
  let den = 16
  while (num && num % 2 === 0) { num /= 2; den /= 2 }
  return num ? `${whole ? whole + '-' : ''}${num}/${den}″` : `${whole}″`
}

// ---------- Bearings ----------
// [bore, OD, width] by bore code for ISO dimension series. 02 = 62xx/72xx/12xx/NU2xx, 03 = 63xx/73xx/13xx/NU3xx.
const S10: Record<string, number[]> = { '00': [10, 26, 8], '01': [12, 28, 8], '02': [15, 32, 9], '03': [17, 35, 10], '04': [20, 42, 12], '05': [25, 47, 12], '06': [30, 55, 13], '07': [35, 62, 14], '08': [40, 68, 15], '09': [45, 75, 16], '10': [50, 80, 16], '11': [55, 90, 18], '12': [60, 95, 18], '13': [65, 100, 18], '14': [70, 110, 20], '15': [75, 115, 20], '16': [80, 125, 22], '17': [85, 130, 22], '18': [90, 140, 24], '19': [95, 145, 24], '20': [100, 150, 24] }
const S02: Record<string, number[]> = { '00': [10, 30, 9], '01': [12, 32, 10], '02': [15, 35, 11], '03': [17, 40, 12], '04': [20, 47, 14], '05': [25, 52, 15], '06': [30, 62, 16], '07': [35, 72, 17], '08': [40, 80, 18], '09': [45, 85, 19], '10': [50, 90, 20], '11': [55, 100, 21], '12': [60, 110, 22], '13': [65, 120, 23], '14': [70, 125, 24], '15': [75, 130, 25], '16': [80, 140, 26], '17': [85, 150, 28], '18': [90, 160, 30], '19': [95, 170, 32], '20': [100, 180, 34] }
const S03: Record<string, number[]> = { '00': [10, 35, 11], '01': [12, 37, 12], '02': [15, 42, 13], '03': [17, 47, 14], '04': [20, 52, 15], '05': [25, 62, 17], '06': [30, 72, 19], '07': [35, 80, 21], '08': [40, 90, 23], '09': [45, 100, 25], '10': [50, 110, 27], '11': [55, 120, 29], '12': [60, 130, 31], '13': [65, 140, 33], '14': [70, 150, 35], '15': [75, 160, 37], '16': [80, 170, 39], '17': [85, 180, 41], '18': [90, 190, 43], '19': [95, 200, 45], '20': [100, 215, 47] }
const S18: Record<string, number[]> = { '00': [10, 19, 5], '01': [12, 21, 5], '02': [15, 24, 5], '03': [17, 26, 5], '04': [20, 32, 7], '05': [25, 37, 7], '06': [30, 42, 7], '07': [35, 47, 7], '08': [40, 52, 7], '09': [45, 58, 7], '10': [50, 65, 7] }
const S19: Record<string, number[]> = { '00': [10, 22, 6], '01': [12, 24, 6], '02': [15, 28, 7], '03': [17, 30, 7], '04': [20, 37, 9], '05': [25, 42, 9], '06': [30, 47, 9], '07': [35, 55, 10], '08': [40, 62, 12], '09': [45, 68, 12], '10': [50, 72, 12] }
const MINI: Record<string, number[]> = { '623': [3, 10, 4], '624': [4, 13, 5], '625': [5, 16, 5], '626': [6, 19, 6], '627': [7, 22, 7], '628': [8, 24, 8], '629': [9, 26, 8], '634': [4, 16, 5], '635': [5, 19, 6], '605': [5, 14, 5], '606': [6, 17, 6], '607': [7, 19, 6], '608': [8, 22, 7], '609': [9, 24, 7] }

const BEARING_TYPES: { re: RegExp; type: string; mod: string; table?: Record<string, number[]> }[] = [
  { re: /^(160)(\d\d)/, type: 'Deep groove ball bearing, extra light', mod: 'BALL' },
  { re: /^(60)(\d\d)(?!\d)/, type: 'Deep groove ball bearing, extra light (10 series)', mod: 'BALL', table: S10 },
  { re: /^(62)(\d\d)(?!\d)/, type: 'Deep groove ball bearing, light (02 series)', mod: 'BALL', table: S02 },
  { re: /^(63)(\d\d)(?!\d)/, type: 'Deep groove ball bearing, medium (03 series)', mod: 'BALL', table: S03 },
  { re: /^(64)(\d\d)(?!\d)/, type: 'Deep groove ball bearing, heavy (04 series)', mod: 'BALL' },
  { re: /^(618)(\d\d)(?!\d)/, type: 'Deep groove ball bearing, thin section (18 series)', mod: 'BALL', table: S18 },
  { re: /^(619)(\d\d)(?!\d)/, type: 'Deep groove ball bearing, thin section (19 series)', mod: 'BALL', table: S19 },
  { re: /^(68)(\d\d)(?!\d)/, type: 'Deep groove ball bearing, thin section (18 series)', mod: 'BALL', table: S18 },
  { re: /^(69)(\d\d)(?!\d)/, type: 'Deep groove ball bearing, thin section (19 series)', mod: 'BALL', table: S19 },
  { re: /^(72)(\d\d)(?!\d)/, type: 'Angular contact ball bearing (02 series)', mod: 'ANGULAR CONTACT', table: S02 },
  { re: /^(73)(\d\d)(?!\d)/, type: 'Angular contact ball bearing (03 series)', mod: 'ANGULAR CONTACT', table: S03 },
  { re: /^(32)(\d\d)(?!\d)/, type: 'Double row angular contact ball bearing', mod: 'ANGULAR CONTACT, DOUBLE ROW' },
  { re: /^(33)(\d\d)(?!\d)/, type: 'Double row angular contact ball bearing', mod: 'ANGULAR CONTACT, DOUBLE ROW' },
  { re: /^(12)(\d\d)(?!\d)/, type: 'Self-aligning ball bearing (02 series)', mod: 'SELF-ALIGNING', table: S02 },
  { re: /^(13)(\d\d)(?!\d)/, type: 'Self-aligning ball bearing (03 series)', mod: 'SELF-ALIGNING', table: S03 },
  { re: /^(22)(\d\d)(?!\d)/, type: 'Self-aligning ball bearing, wide (22 series)', mod: 'SELF-ALIGNING' },
  { re: /^(222)(\d\d)/, type: 'Spherical roller bearing (22 series)', mod: 'SPHERICAL ROLLER' },
  { re: /^(223)(\d\d)/, type: 'Spherical roller bearing (23 series)', mod: 'SPHERICAL ROLLER' },
  { re: /^(213)(\d\d)/, type: 'Spherical roller bearing (03 series)', mod: 'SPHERICAL ROLLER' },
  { re: /^(230|231|232|239|240|241)(\d\d)/, type: 'Spherical roller bearing', mod: 'SPHERICAL ROLLER' },
  { re: /^(302|303|320|322|323|313)(\d\d)/, type: 'Tapered roller bearing', mod: 'TAPERED ROLLER' },
  { re: /^((?:NU|NJ|NUP|N)2)(\d\d)(?!\d)/, type: 'Cylindrical roller bearing (02 series)', mod: 'CYLINDRICAL ROLLER', table: S02 },
  { re: /^((?:NU|NJ|NUP|N)3)(\d\d)(?!\d)/, type: 'Cylindrical roller bearing (03 series)', mod: 'CYLINDRICAL ROLLER', table: S03 },
  { re: /^((?:NU|NJ|NUP|N)22)(\d\d)(?!\d)/, type: 'Cylindrical roller bearing (22 series)', mod: 'CYLINDRICAL ROLLER' },
  { re: /^(511|512|513)(\d\d)/, type: 'Thrust ball bearing', mod: 'THRUST BALL' },
]

const BORE = (code: string) => (code === '00' ? 10 : code === '01' ? 12 : code === '02' ? 15 : code === '03' ? 17 : Number(code) * 5)

const SUFFIXES: [RegExp, string][] = [
  [/^(2RS1|2RSH|2RSR|2RS|2RSL|2RU|LLU|DDU|2LS|VV|2RSD|2RSN)/, 'Rubber seals both sides'],
  [/^(RS1|RSH|RSR|RS|LLB|LLH|DU|RZ|LU|V)/, 'Rubber seal one side'],
  [/^(2ZR|2Z|ZZ|ZZC|2ZNR|ZZNR|ZZE)/, 'Metal shields both sides'],
  [/^(ZR|Z)(?!Z)/, 'Metal shield one side'],
  [/^NR/, 'Snap ring groove with snap ring'],
  [/^N(?!R)/, 'Snap ring groove'],
  [/^C3/, 'C3: more internal clearance than normal (common on motors)'],
  [/^C4/, 'C4: much more internal clearance'],
  [/^C2/, 'C2: less internal clearance than normal'],
  [/^P6/, 'P6: higher precision'],
  [/^P5/, 'P5: high precision'],
  [/^EK(?![A-Z])/, 'Reinforced design, tapered bore (1:12)'],
  [/^K(?!\d)/, 'K: tapered bore (1:12)'],
  [/^W33/, 'W33: lube groove and holes in outer ring'],
  [/^(TN9|TNH|TVH|TVP)/, 'Polyamide (plastic) cage'],
  [/^(MA|MB|M)(?![A-Z0-9])/, 'Brass cage'],
  [/^(JEM|JE|J)(?![A-Z])/, 'Steel cage'],
  [/^(E|EC|ECP|ECJ|ECM|EK|CC|CA|CJ|CK)(?![A-Z])/, 'Reinforced (higher load) design'],
  [/^(E|EC|ECP)(?=\d|\/)/, 'Reinforced (higher load) design'],
  [/^HT/, 'High temperature grease'],
  [/^(GJN|MT33|MT47|LHT23|GXN)/, 'Special grease'],
]

/** What other makers call the same seal or shield (same function, different letters). */
const EQUIV: Record<string, string> = {
  'Rubber seals both sides': '2RS (generic) = 2RS1 / 2RSH (SKF) = 2RSR (FAG) = LLU (NTN) = DDU (NSK) = 2RS (Koyo, Timken)',
  'Rubber seal one side': 'RS = RS1 / RSH (SKF) = RSR (FAG) = LU (NTN) = DU (NSK)',
  'Metal shields both sides': 'ZZ (generic) = 2Z (SKF) = 2ZR (FAG) = ZZ (NTN, NSK, Koyo)',
  'Metal shield one side': 'Z = Z (SKF) = ZR (FAG) = Z (NTN, NSK, Koyo)',
}
const VARIANT_SHORT: Record<string, string> = { 'Rubber seals both sides': '2RS', 'Rubber seal one side': 'RS', 'Metal shields both sides': 'ZZ', 'Metal shield one side': 'Z' }
/** "2RS + C3", "ZZ", "Open": seal/shield and clearance, brand-neutral. */
function bearingVariant(notes: string[]): string {
  const seal = notes.map((n) => VARIANT_SHORT[n]).find(Boolean)
  const clr = notes.map((n) => /^(C[234]):/.exec(n)?.[1]).find(Boolean)
  return [seal ?? 'Open', clr].filter(Boolean).join(' + ')
}
function bearingFacts(facts: [string, string][], notes: string[]) {
  for (const n of notes) facts.push(['Suffix', n])
  const eq = notes.map((n) => EQUIV[n]).find(Boolean)
  if (eq) facts.push(['Also sold as', eq])
}

function suffixes(rest: string): string[] {
  let s = rest.replace(/^[-/\s.]+/, '')
  const out: string[] = []
  let guard = 0
  while (s && guard++ < 10) {
    const hit = SUFFIXES.find(([re]) => re.test(s))
    if (!hit) {
      const m = /^[A-Z0-9]+/.exec(s)
      s = s.slice(m ? m[0].length : 1).replace(/^[-/\s.]+/, '')
      continue
    }
    const m = hit[0].exec(s)!
    if (!out.includes(hit[1])) out.push(hit[1])
    s = s.slice(m[0].length).replace(/^[-/\s.]+/, '')
  }
  return out
}

function decodeBearing(raw: string): Decoded | undefined {
  const t = raw.toUpperCase().trim().replace(/\s+/g, '-').replace(/^(SKF|FAG|NSK|NTN|KOYO|TIMKEN|INA|NACHI|ZKL|NKE|FYH|SEALMASTER|DODGE|MRC|FAFNIR|BCA|PEER|NBR)-?/, '')
  // Inserts / mounted units: UC205, UCP205-16, UCF207, UCFL204-12, UCT206, SB, SA, HC
  let m = /^(UC|UCP|UCF|UCFL|UCFC|UCT|UCPA|SB|SA|HC|UK|NA)(\d)(\d\d)(?:-(\d\d?))?(.*)$/.exec(t)
  if (m) {
    const housing: Record<string, string> = { UC: 'Insert bearing (set screw)', UCP: 'Pillow block, set screw insert', UCF: '4-bolt flange, set screw insert', UCFL: '2-bolt flange, set screw insert', UCFC: 'Piloted flange cartridge', UCT: 'Take-up unit', UCPA: 'Tapped-base pillow block', SB: 'Insert bearing (set screw, narrow)', SA: 'Insert bearing (eccentric collar)', HC: 'Insert bearing (eccentric collar)', UK: 'Insert bearing (adapter sleeve)', NA: 'Insert bearing (eccentric collar, wide)' }
    const bore = m[4] ? frac16(Number(m[4])) : `${BORE(m[3])} mm`
    const facts: [string, string][] = [['Type', housing[m[1]] ?? 'Mounted bearing'], ['Bore', m[4] ? `${bore} (inch)` : mmIn(BORE(m[3]))], ['Insert series', `${m[2]}xx (${m[2] === '2' ? 'light' : m[2] === '3' ? 'medium' : 'other'})`]]
    const code = `${m[1]}${m[2]}${m[3]}${m[4] ? '-' + m[4] : ''}`
    return {
      dims: { bore: m[4] ? (Number(m[4]) / 16) * 25.4 : BORE(m[3]) }, variant: '',
      kind: 'bearing', key: `B:${m[1]}${m[2]}${m[3]}-${m[4] ?? 'mm'}`, code, title: housing[m[1]] ?? 'Mounted bearing', facts,
      sizeText: m[4] ? `${bore.replace('″', '')} IN BORE` : `${BORE(m[3])}MM BORE`, modifier: m[1].length > 2 ? (m[1] === 'UCP' || m[1] === 'UCPA' ? 'PILLOW BLOCK' : m[1] === 'UCT' ? 'TAKE-UP' : 'FLANGE') : 'INSERT', noun: 'BEARING',
    }
  }
  // Inch miniature R-series: R4, R8-2RS
  m = /^R(\d{1,2})(?![0-9])(.*)$/.exec(t)
  if (m && Number(m[1]) >= 2 && Number(m[1]) <= 24) {
    const notes = suffixes(m[2])
    const facts: [string, string][] = [['Type', 'Deep groove ball bearing, inch'], ['Bore', frac16(Number(m[1]))]]
    bearingFacts(facts, notes)
    return { dims: { bore: (Number(m[1]) / 16) * 25.4 }, variant: bearingVariant(notes), kind: 'bearing', key: `B:R${m[1]}`, code: `R${m[1]}${m[2]}`, title: 'Inch ball bearing (R series)', facts, sizeText: `${frac16(Number(m[1])).replace('″', '')} IN BORE`, modifier: 'BALL', noun: 'BEARING' }
  }
  // Miniature 3-digit (608, 625…)
  m = /^(6\d\d)(?!\d)(.*)$/.exec(t)
  if (m && MINI[m[1]]) {
    const [d, D, B] = MINI[m[1]]
    const notes = suffixes(m[2])
    const facts: [string, string][] = [['Bore', mmIn(d)], ['Outside dia.', mmIn(D)], ['Width', mmIn(B)]]
    bearingFacts(facts, notes)
    return { dims: { bore: d, od: D, width: B }, variant: bearingVariant(notes), kind: 'bearing', key: `B:${m[1]}`, code: m[1] + m[2], title: 'Miniature deep groove ball bearing', facts, sizeText: `${d}MM ID X ${D}MM OD X ${B}MM W`, modifier: 'BALL', noun: 'BEARING' }
  }
  for (const bt of BEARING_TYPES) {
    const mm = bt.re.exec(t)
    if (!mm) continue
    const code = mm[2]
    const rest = t.slice(mm[0].length)
    if (/^\d/.test(rest)) continue
    const dims = bt.table?.[code]
    const bore = dims ? dims[0] : BORE(code)
    if (bore > 500) continue
    const notes = suffixes(rest)
    const facts: [string, string][] = [['Type', bt.type], ['Bore', mmIn(bore)]]
    if (dims) facts.push(['Outside dia.', mmIn(dims[1])], ['Width', mmIn(dims[2])])
    bearingFacts(facts, notes)
    const base = mm[1] + code
    return {
      dims: dims ? { bore: dims[0], od: dims[1], width: dims[2] } : { bore }, variant: bearingVariant(notes),
      kind: 'bearing', key: `B:${base}`, code: base + rest, title: bt.type, facts,
      sizeText: dims ? `${dims[0]}MM ID X ${dims[1]}MM OD X ${dims[2]}MM W` : `${bore}MM BORE`, modifier: bt.mod, noun: 'BEARING',
    }
  }
  return undefined
}

// ---------- Belts ----------
const V_TOP: Record<string, [string, number]> = { A: ['1/2″', 12.7], B: ['21/32″', 16.7], C: ['7/8″', 22.2], D: ['1-1/4″', 31.8], E: ['1-1/2″', 38.1] }
const NARROW: Record<string, [string, number]> = { '3V': ['3/8″', 9.5], '5V': ['5/8″', 15.9], '8V': ['1″', 25.4] }
const FHP: Record<string, string> = { '2L': '1/4″', '3L': '3/8″', '4L': '1/2″', '5L': '21/32″' }
const SP: Record<string, number> = { SPZ: 9.7, SPA: 12.7, SPB: 16.3, SPC: 22, XPZ: 9.7, XPA: 12.7, XPB: 16.3, XPC: 22 }
const TIMING_IN: Record<string, [string, number]> = { MXL: ['0.080″', 2.032], XL: ['1/5″', 5.08], L: ['3/8″', 9.525], H: ['1/2″', 12.7], XH: ['7/8″', 22.225], XXH: ['1-1/4″', 31.75] }
const RIB_IN: Record<string, string> = { H: '1/16″ (1.6 mm)', J: '3/32″ (2.34 mm)', K: '9/64″ (3.56 mm)', L: '3/16″ (4.7 mm)', M: '3/8″ (9.4 mm)' }
const RIB_MM: Record<string, number> = { PH: 1.6, PJ: 2.34, PK: 3.56, PL: 4.7, PM: 9.4 }

function decodeBelt(raw: string): Decoded | undefined {
  const t = raw.toUpperCase().replace(/\s+/g, '').replace(/^(GATES|DAYCO|BANDO|OPTIBELT|CONTINENTAL|CONTITECH|BROWNING|GOODYEAR|CARLISLE|MITSUBOSHI)-?/, '')
  let m = /^(\d{1,2})(PH|PJ|PK|PL|PM)(\d{3,5})$/.exec(t)
  if (m) return belt(`${m[1]}${m[2]}${m[3]}`, `BR:${m[2]}${m[3]}`, 'Ribbed (poly-V) belt, metric', [['Ribs', m[1]], ['Section', `${m[2]} · rib pitch ${RIB_MM[m[2]]} mm`], ['Effective length', `${m[3]} mm (${inch(Number(m[3]))})`]], `${m[1]} RIBS, ${m[2]} SECTION, ${m[3]}MM`, 'RIBBED')
  m = /^(\d{3,4})([HJKLM])(\d{1,2})$/.exec(t)
  if (m && RIB_IN[m[2]]) return belt(t, `BR:${m[2]}${m[1]}`, 'Ribbed (poly-V) belt, inch', [['Effective length', `${Number(m[1]) / 10}″`], ['Section', `${m[2]} · rib pitch ${RIB_IN[m[2]]}`], ['Ribs', m[3]]], `${m[3]} RIBS, ${m[2]} SECTION, ${Number(m[1]) / 10}IN`, 'RIBBED')
  m = /^(\d{1,2})M(?:GT)?[-]?(\d{3,5})[-]?(\d{1,3})?$/.exec(t) ?? /^(\d{1,2})M(?:GT)?[-]?(\d{3,5})$/.exec(t)
  if (m && [2, 3, 5, 8, 14, 20].includes(Number(m[1]))) {
    const p = Number(m[1]); const L = Number(m[2])
    const facts: [string, string][] = [['Pitch', `${p} mm`], ['Pitch length', `${L} mm (${inch(L)})`], ['Teeth', String(Math.round(L / p))]]
    if (m[3]) facts.push(['Width', `${m[3]} mm`])
    return belt(t, `BT:${p}M${L}`, `Timing belt, ${p}M ${/GT/.test(t) ? '(GT)' : '(HTD)'}`, facts, `${p}MM PITCH, ${L}MM L${m[3] ? `, ${m[3]}MM W` : ''}, ${Math.round(L / p)}T`, 'TIMING')
  }
  m = /^(A?T)(5|10|20)[-]?(\d{3,5})(?:[-](\d{1,3}))?$/.exec(t)
  if (m) return belt(t, `BT:${m[1]}${m[2]}-${m[3]}`, `Timing belt, ${m[1]}${m[2]} (metric trapezoidal)`, [['Pitch', `${m[2]} mm`], ['Length', `${m[3]} mm`], ['Teeth', String(Math.round(Number(m[3]) / Number(m[2])))], ...(m[4] ? [['Width', `${m[4]} mm`] as [string, string]] : [])], `${m[1]}${m[2]}, ${m[3]}MM L`, 'TIMING')
  m = /^(\d{2,4})(MXL|XXH|XH|XL|L|H)(\d{3})?$/.exec(t)
  // Fewer than 25 teeth isn't a real belt ("60H" is #60 heavy chain, not a 6″ H belt).
  if (m && TIMING_IN[m[2]] && (Number(m[1]) / 10) * 25.4 / TIMING_IN[m[2]][1] >= 25) {
    const L = Number(m[1]) / 10
    const [pitchTxt, pitchMm] = TIMING_IN[m[2]]
    const facts: [string, string][] = [['Pitch', `${m[2]} · ${pitchTxt}`], ['Pitch length', `${L}″ (${Math.round(L * 25.4)} mm)`], ['Teeth', String(Math.round((L * 25.4) / pitchMm))]]
    if (m[3]) facts.push(['Width', `${Number(m[3]) / 100}″`])
    return belt(t, `BT:${m[2]}${m[1]}`, `Timing belt, ${m[2]} pitch (inch)`, facts, `${m[2]} PITCH, ${L}IN L${m[3] ? `, ${Number(m[3]) / 100}IN W` : ''}`, 'TIMING')
  }
  m = /^(3V|5V|8V)X?(\d{3,4})$/.exec(t)
  if (m) return belt(t, `BV:${m[1]}${m[2]}`, `Narrow V-belt, ${m[1]}${/X/.test(t) ? ' cogged' : ''}`, [['Top width', `${NARROW[m[1]][0]} (${NARROW[m[1]][1]} mm)`], ['Effective outside length', `${Number(m[2]) / 10}″ (${Math.round((Number(m[2]) / 10) * 25.4)} mm)`]], `${m[1]}${/X/.test(t) ? 'X' : ''}, ${Number(m[2]) / 10}IN OL`, 'V')
  m = /^(2L|3L|4L|5L)(\d{3})$/.exec(t)
  if (m) return belt(t, `BV:${m[1]}${m[2]}`, `Light-duty (FHP) V-belt, ${m[1]}`, [['Top width', FHP[m[1]]], ['Outside length', `${Number(m[2]) / 10}″`]], `${m[1]}, ${Number(m[2]) / 10}IN OL`, 'V')
  m = /^(SPZ|SPA|SPB|SPC|XPZ|XPA|XPB|XPC)[-]?(\d{3,5})$/.exec(t)
  if (m) return belt(t, `BV:${m[1].replace('X', 'S')}${m[2]}`, `Metric wedge belt, ${m[1]}${m[1].startsWith('X') ? ' (cogged)' : ''}`, [['Top width', `${SP[m[1]]} mm`], ['Datum length', `${m[2]} mm (${inch(Number(m[2]))})`]], `${m[1]}, ${m[2]}MM LD`, 'V')
  m = /^(A|B|C|D|E)(X)?(\d{2,3})$/.exec(t)
  if (m) {
    const L = Number(m[3])
    if (L < 16 || L > 400) return undefined
    return belt(t, `BV:${m[1]}${L}`, `Classical V-belt, ${m[1]} section${m[2] ? ' (cogged)' : ''}`, [['Top width', `${V_TOP[m[1]][0]} (${V_TOP[m[1]][1]} mm)`], ['Inside length', `${L}″ (${Math.round(L * 25.4)} mm)`]], `${m[1]}${m[2] ?? ''} SECTION, ${L}IN IL`, 'V')
  }
  return undefined
}
function belt(code: string, key: string, title: string, facts: [string, string][], sizeText: string, modifier: string): Decoded {
  // Length in mm from the first length-like fact, for search by size.
  const lf = facts.find(([k]) => /length/i.test(k))?.[1] ?? ''
  const mm = /([\d.]+) mm/.exec(lf)?.[1] ?? /\(([\d.]+) mm\)/.exec(lf)?.[1]
  const inch = /^([\d.]+)″/.exec(lf)?.[1]
  const length = mm ? Number(mm) : inch ? Number(inch) * 25.4 : undefined
  return { kind: 'belt', key, code, title, facts, sizeText, modifier, noun: 'BELT', dims: length ? { length } : undefined }
}

// ---------- O-rings ----------
// AS568 inside diameters (inch) by dash number; cross-section by group.
const AS: Record<number, number> = {}
const put = (start: number, ids: number[]) => ids.forEach((v, i) => (AS[start + i] = v))
put(1, [0.029, 0.042, 0.056, 0.070, 0.101, 0.114, 0.145, 0.176, 0.208, 0.239, 0.301, 0.364, 0.426, 0.489, 0.551, 0.614, 0.676, 0.739, 0.801, 0.864, 0.926, 0.989, 1.051, 1.114, 1.176, 1.239, 1.301, 1.364, 1.489, 1.614, 1.739, 1.864, 1.989, 2.114, 2.239, 2.364, 2.489, 2.614, 2.739, 2.864, 2.989, 3.239, 3.489, 3.739, 3.989, 4.239, 4.489, 4.739, 4.989, 5.239])
put(102, [0.049, 0.081, 0.112, 0.143, 0.174, 0.206, 0.237, 0.299, 0.362, 0.424, 0.487, 0.549, 0.612, 0.674, 0.737, 0.799, 0.862, 0.924, 0.987, 1.049, 1.112, 1.174, 1.237, 1.299, 1.362, 1.424, 1.487, 1.549, 1.612, 1.674, 1.737, 1.799, 1.862, 1.925, 1.987, 2.050, 2.112, 2.175, 2.237, 2.300, 2.362, 2.425, 2.487, 2.550, 2.612, 2.675, 2.737, 2.800, 2.862, 2.987, 3.237, 3.487, 3.737, 3.987, 4.237, 4.487, 4.737, 4.987, 5.237, 5.487, 5.737, 5.987, 6.237, 6.487, 6.737, 6.987, 7.237, 7.487, 7.737, 7.987, 8.237, 8.487, 8.737, 8.987, 9.237, 9.487, 9.737])
put(201, [0.171, 0.234, 0.296, 0.359, 0.421, 0.484, 0.546, 0.609, 0.671, 0.734, 0.796, 0.859, 0.921, 0.984, 1.046, 1.109, 1.171, 1.234, 1.296, 1.359, 1.421, 1.484, 1.609, 1.734, 1.859, 1.984, 2.109, 2.234, 2.359, 2.484, 2.609, 2.734, 2.859, 2.984, 3.109, 3.234, 3.359, 3.484, 3.609, 3.734, 3.859, 3.984, 4.109, 4.234, 4.359, 4.484, 4.609, 4.734, 4.859, 4.984, 5.109, 5.234, 5.359, 5.484, 5.609, 5.734, 5.859, 5.984, 6.234, 6.484, 6.734, 6.984, 7.234, 7.484, 7.734, 7.984, 8.234, 8.484, 8.734, 8.984, 9.234, 9.484, 9.734, 9.984, 10.484, 10.984, 11.484, 11.984, 12.984, 13.984, 14.984, 15.955, 16.955, 17.955])
put(309, [0.412, 0.475, 0.537, 0.600, 0.662, 0.725, 0.787, 0.850, 0.912, 0.975, 1.037, 1.100, 1.162, 1.225, 1.287, 1.350, 1.475, 1.600, 1.725, 1.850, 1.975, 2.100, 2.225, 2.350, 2.475, 2.600, 2.725, 2.850, 2.975, 3.100, 3.225, 3.350, 3.475, 3.600, 3.725, 3.850, 3.975, 4.100, 4.225, 4.350, 4.475, 4.600, 4.725, 4.850, 4.975, 5.100, 5.225, 5.350, 5.475, 5.600, 5.725, 5.850, 5.975, 6.225, 6.475, 6.725, 6.975, 7.225, 7.475, 7.725, 7.975, 8.225, 8.475, 8.725, 8.975, 9.225, 9.475, 9.725, 9.975, 10.475, 10.975, 11.475, 11.975, 12.975, 13.975, 14.975, 15.955, 16.955, 17.955, 18.955, 19.955, 20.955, 21.955, 22.940, 23.940, 24.940, 25.940])
put(425, [4.475, 4.600, 4.725, 4.850, 4.975, 5.100, 5.225, 5.350, 5.475, 5.600, 5.725, 5.850, 5.975, 6.225, 6.475, 6.725, 6.975, 7.225, 7.475, 7.725, 7.975, 8.475, 8.975, 9.475, 9.975, 10.475, 10.975, 11.475, 11.975, 12.475, 12.975, 13.475, 13.975, 14.475, 14.975, 15.475, 15.955, 16.455, 16.955, 17.455, 17.955, 18.455, 18.955, 19.455, 19.955, 20.955, 21.955, 22.940, 23.940, 24.940, 25.940])
const CS = (n: number) => (n === 1 ? 0.040 : n === 2 ? 0.050 : n === 3 ? 0.060 : n < 100 ? 0.070 : n < 200 ? 0.103 : n < 300 ? 0.139 : n < 400 ? 0.210 : 0.275)
const MATERIALS: [RegExp, string][] = [[/^(N|NBR|BUNA)/, 'Nitrile (Buna-N)'], [/^(V|FKM|VITON)/, 'Viton (FKM)'], [/^(E|EPDM)/, 'EPDM'], [/^(S|SIL|VMQ)/, 'Silicone'], [/^(T|PTFE)/, 'PTFE']]

function decodeOring(raw: string): Decoded | undefined {
  const t = raw.toUpperCase().replace(/\s+/g, '')
  let m = /^(?:AS568|AS-568|AS568[A-B]?|ORING|O-RING)?[-]?(?:(N|V|E|S|NBR|FKM|EPDM|BUNA|VITON|SIL)(?:70|75|90)?)?[-]?(\d{3})(?:[-]?(70|75|80|90))?$/.exec(t.replace(/^2-/, '-'))
  const as = /^(AS568|AS-568|-|2-)/.test(t) || /^(N|V|E|S|NBR|FKM|EPDM|BUNA|VITON|SIL)\d{2}?-?\d{3}$/.test(t)
  if (m && as) {
    const n = Number(m[2])
    const id = AS[n]
    if (!id) return undefined
    const cs = CS(n)
    const mat = m[1] ? MATERIALS.find(([re]) => re.test(m![1]))?.[1] : undefined
    const facts: [string, string][] = [['Standard', 'AS568 (inch)'], ['Inside dia.', `${id}″ (${(id * 25.4).toFixed(2)} mm)`], ['Cross-section', `${cs}″ (${(cs * 25.4).toFixed(2)} mm)`], ['Outside dia.', `${(id + 2 * cs).toFixed(3)}″`]]
    if (mat) facts.push(['Material', mat])
    if (m[3]) facts.push(['Hardness', `${m[3]} Shore A`])
    return { dims: { id: id * 25.4, cs: cs * 25.4 }, kind: 'oring', key: `O:${n}`, code: `-${String(n).padStart(3, '0')}`, title: `O-ring AS568-${String(n).padStart(3, '0')}`, facts, sizeText: `AS568-${String(n).padStart(3, '0')}, ${id}IN ID X ${cs}IN CS`, modifier: mat ? mat.split(' ')[0].toUpperCase() : '', noun: 'O-RING' }
  }
  m = /^(?:OR|O-RING|ORING)?(\d{1,3}(?:[.,]\d{1,2})?)[X×*](\d(?:[.,]\d{1,2})?)(?:MM)?$/.exec(t)
  if (m) {
    const id = Number(m[1].replace(',', '.')); const cs = Number(m[2].replace(',', '.'))
    if (cs > 0 && cs <= 12 && id >= 1) return { dims: { id, cs }, kind: 'oring', key: `OM:${id}x${cs}`, code: `${id} x ${cs}`, title: 'O-ring, metric', facts: [['Inside dia.', `${id} mm (${inch(id)})`], ['Cross-section', `${cs} mm (${inch(cs)})`], ['Outside dia.', `${+(id + 2 * cs).toFixed(2)} mm`]], sizeText: `${id}MM ID X ${cs}MM CS`, modifier: '', noun: 'O-RING' }
  }
  return undefined
}

// ---------- Roller chain and sprockets ----------
/** ANSI B29.1: [pitch in, roller dia in, inside width in] */
const ANSI_CHAIN: Record<string, [number, number, number]> = {
  '25': [0.25, 0.13, 0.125], '35': [0.375, 0.2, 0.188], '40': [0.5, 0.312, 0.312], '41': [0.5, 0.306, 0.25], '50': [0.625, 0.4, 0.375],
  '60': [0.75, 0.469, 0.5], '80': [1, 0.625, 0.625], '100': [1.25, 0.75, 0.75], '120': [1.5, 0.875, 1], '140': [1.75, 1, 1],
  '160': [2, 1.125, 1.25], '200': [2.5, 1.562, 1.5], '240': [3, 1.875, 1.875],
}
/** ISO 606 B-series (British): [pitch mm, roller dia mm, inside width mm, nearest ANSI] */
const ISO_CHAIN: Record<string, [number, number, number, string]> = {
  '05B': [8, 5, 3, ''], '06B': [9.525, 6.35, 5.72, '35'], '08B': [12.7, 8.51, 7.75, '40'], '10B': [15.875, 10.16, 9.65, '50'], '12B': [19.05, 12.07, 11.68, '60'],
  '16B': [25.4, 15.88, 17.02, '80'], '20B': [31.75, 19.05, 19.56, '100'], '24B': [38.1, 25.4, 25.4, '120'], '28B': [44.45, 27.94, 30.99, '140'], '32B': [50.8, 29.21, 30.99, '160'],
}
const STRANDS = ['', 'single', 'double', 'triple', 'quadruple']
const fracIn = (x: number) => {
  const n = Math.round(x * 64)
  const whole = Math.floor(n / 64)
  let num = n % 64, den = 64
  while (num && num % 2 === 0) { num /= 2; den /= 2 }
  return num ? `${whole ? whole + '-' : ''}${num}/${den}″` : `${whole}″`
}

function decodeChain(raw: string): Decoded | undefined {
  const t = raw.toUpperCase().replace(/\s+/g, '').replace(/^(#|NO\.?)/, '')
  let m = /^(RC|ANSI)?(25|35|40|41|50|60|80|100|120|140|160|200|240)(H|HV|HT)?(?:-([1-4]))?(R|RIV|CL|C\/L|OL|O\/L|NP|SS)?$/.exec(t)
  if (m) {
    const [p, r, w] = ANSI_CHAIN[m[2]]
    const strands = Number(m[4] ?? 1)
    const facts: [string, string][] = [['Pitch', `${fracIn(p)} (${+(p * 25.4).toFixed(2)} mm)`], ['Roller dia.', `${p === 0.25 || p === 0.375 ? 'bushing ' : ''}${r}″`], ['Width between plates', fracIn(w)], ['Strands', `${strands} (${STRANDS[strands]})`]]
    if (m[3]) facts.push(['Heavy', 'H = thicker side plates; same sprockets'])
    if (m[5] && /CL|C\/L/.test(m[5])) facts.push(['Link', 'Connecting (master) link'])
    if (m[5] && /OL|O\/L/.test(m[5])) facts.push(['Link', 'Offset (half) link'])
    if (m[5] === 'NP') facts.push(['Finish', 'Nickel plated'])
    if (m[5] === 'SS') facts.push(['Material', 'Stainless'])
    const iso = Object.entries(ISO_CHAIN).find(([, v]) => v[3] === m![2])
    if (iso) facts.push(['Not the same as', `${iso[0]} (ISO/British) has the same pitch but different rollers: use matching sprockets`])
    return { kind: 'chain', key: `C:${m[2]}x${strands}`, code: `${m[1] ?? ''}${m[2]}${m[3] ?? ''}${strands > 1 || m[4] ? '-' + strands : ''}${m[5] ?? ''}`, title: `ANSI ${m[2]} roller chain${strands > 1 ? `, ${STRANDS[strands]} strand` : ''}`, facts, sizeText: `ANSI ${m[2]}${m[3] ?? ''}, ${fracIn(p).replace('″', '')}IN PITCH${strands > 1 ? `, ${strands} STRAND` : ''}`, modifier: 'ROLLER', noun: 'CHAIN', dims: { pitch: p * 25.4 }, variant: m[3] ?? '' }
  }
  m = /^(05|06|08|10|12|16|20|24|28|32)B(?:-([1-3]))?$/.exec(t)
  if (m) {
    const [p, r, w, ansi] = ISO_CHAIN[m[1] + 'B']
    const strands = Number(m[2] ?? 1)
    const facts: [string, string][] = [['Pitch', `${p} mm (${fracIn(p / 25.4)})`], ['Roller dia.', `${r} mm`], ['Width between plates', `${w} mm`], ['Strands', `${strands} (${STRANDS[strands]})`]]
    if (ansi) facts.push(['Not the same as', `ANSI ${ansi}: same pitch, different roller and width`])
    return { kind: 'chain', key: `C:${m[1]}Bx${strands}`, code: `${m[1]}B-${strands}`, title: `ISO ${m[1]}B roller chain (British standard)${strands > 1 ? `, ${STRANDS[strands]} strand` : ''}`, facts, sizeText: `${m[1]}B-${strands}, ${p}MM PITCH`, modifier: 'ROLLER', noun: 'CHAIN', dims: { pitch: p } }
  }
  return undefined
}

const HUBS: Record<string, string> = { A: 'Plate, no hub', B: 'Hub on one side', C: 'Hub on both sides', BS: 'Hub one side, finished bore with keyway and set screw', BTB: 'Taper-Lock bushing (B hub)', TB: 'Taper-Lock bushing', QT: 'QD bushing', H: 'Hardened teeth', SDS: 'QD bushing (SDS)', SH: 'QD bushing (SH)', SK: 'QD bushing (SK)' }
function decodeSprocket(raw: string): Decoded | undefined {
  const t = raw.toUpperCase().trim().replace(/^(MARTIN|BROWNING|TB WOOD'?S|TSUBAKI|RENOLD)\s*/, '')
  const m = /^(?:RC)?(25|35|40|41|50|60|80|100|120|140|160)(BTB|BS|TB|QT|SDS|SH|SK|A|B|C|H)(\d{1,3})(H)?(?:[\s-]+(\d(?:-\d{1,2}\/\d{1,2})?|\d{1,2}\/\d{1,2}|\d{4}|\d{2}MM))?$/.exec(t)
  if (!m) return undefined
  const n = Number(m[3])
  if (n < 6 || n > 150) return undefined
  const p = ANSI_CHAIN[m[1]][0]
  const pd = p / Math.sin(Math.PI / n)
  const od = p * (0.6 + 1 / Math.tan(Math.PI / n))
  const facts: [string, string][] = [['Chain', `ANSI ${m[1]} (${fracIn(p)} pitch)`], ['Teeth', String(n)], ['Hub', HUBS[m[2]] ?? m[2]], ['Pitch dia.', `${pd.toFixed(3)}″ (${(pd * 25.4).toFixed(1)} mm)`], ['Outside dia. (approx.)', `${od.toFixed(2)}″`]]
  if (m[4] || m[2] === 'H') facts.push(['Teeth', 'Hardened'])
  if (m[5]) facts.push(['Bore / bushing', /^\d{4}$/.test(m[5]) ? `Bushing ${m[5]}` : m[5].endsWith('MM') ? m[5].toLowerCase() : m[5] + '″'])
  return { kind: 'sprocket', key: `SP:${m[1]}-${n}`, code: `${m[1]}${m[2]}${n}${m[4] ?? ''}${m[5] ? ' ' + m[5] : ''}`, title: `Sprocket, ANSI ${m[1]}, ${n} teeth`, facts, sizeText: `${m[1]}${m[2]}${n}, ${n}T${m[5] ? ', ' + m[5] + (/^\d/.test(m[5]) && !/MM|\d{4}/.test(m[5]) ? 'IN BORE' : '') : ''}`, modifier: m[2] === 'A' ? 'PLATE' : '', noun: 'SPROCKET', dims: { pitch: p * 25.4 }, variant: m[2] }
}

// ---------- Oil seals ----------
const SEAL_TYPES: Record<string, string> = {
  TC: 'Double lip (dust lip), rubber covered OD, spring', SC: 'Single lip, rubber covered OD, spring', TB: 'Double lip, metal OD, spring', SB: 'Single lip, metal OD, spring',
  TA: 'Double lip, metal OD with inner case, spring', VC: 'Single lip, rubber OD, no spring', HMS5: 'SKF HMS5: single lip with spring, rubber OD', HMSA10: 'SKF HMSA10: with dust lip, rubber OD',
  CRW1: 'SKF/CR CRW1: single lip with spring, metal OD', CRWA1: 'SKF/CR CRWA1: with dust lip, metal OD', CRWH1: 'SKF/CR CRWH1: single lip, metal OD, heavy duty',
}
function decodeSeal(raw: string): Decoded | undefined {
  const t = raw.toUpperCase().replace(/\s+/g, '').replace(/^(OILSEAL|SEAL)/, '')
  const m = /^(TC|SC|TB|SB|TA|VC)?-?(\d{0,3}(?:\.\d{1,4})?)[X×*](\d{1,3}(?:\.\d{1,4})?)[X×*](\d{0,2}(?:\.\d{1,4})?)(?:MM)?-?(TC|SC|TB|SB|TA|VC|HMS5|HMSA10|CRW1|CRWA1|CRWH1)?(?:-?(NBR|FKM|VITON|V|N|PTFE))?$/.exec(t)
  if (!m) return undefined
  const a = Number(m[2]), b = Number(m[3]), c = Number(m[4])
  if (!(a > 0 && b > a && c > 0) || c > 40) return undefined
  const inch = b <= 12 && /\./.test(m[2] + m[3] + m[4])
  const toMm = (x: number) => (inch ? x * 25.4 : x)
  if (toMm(b) - toMm(a) > 60 || toMm(c) > toMm(b) - toMm(a) + 2) return undefined
  const u = inch ? '″' : ' mm'
  const type = m[1] ?? m[5]
  const facts: [string, string][] = [['Shaft dia.', `${a}${u}${inch ? ` (${(a * 25.4).toFixed(1)} mm)` : ` (${inchStr(a)})`}`], ['Housing bore', `${b}${u}${inch ? ` (${(b * 25.4).toFixed(1)} mm)` : ` (${inchStr(b)})`}`], ['Width', `${c}${u}`]]
  if (type) facts.push(['Type', SEAL_TYPES[type] ?? type])
  if (m[6]) facts.push(['Material', /^(FKM|VITON|V)$/.test(m[6]) ? 'Viton (FKM)' : m[6] === 'PTFE' ? 'PTFE' : 'Nitrile (NBR)'])
  const k = `${+toMm(a).toFixed(1)}x${+toMm(b).toFixed(1)}x${+toMm(c).toFixed(1)}`
  return { kind: 'seal', key: `S:${k}`, code: `${a} x ${b} x ${c}${type ? ' ' + type : ''}`, title: `Oil seal, ${inch ? 'inch' : 'metric'}`, facts, sizeText: inch ? `${a}IN SHAFT X ${b}IN BORE X ${c}IN W` : `${a}MM SHAFT X ${b}MM BORE X ${c}MM W`, modifier: type ? 'OIL' : 'OIL', noun: 'SEAL', dims: { shaft: toMm(a), bore: toMm(b), width: toMm(c) }, variant: type ?? '' }
}
const inchStr = (mm: number) => (mm / 25.4).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') + '″'

// ---------- NEMA motor frames ----------
/** T-frames: [D shaft height, 2E, 2F, BA, U shaft dia, N-W shaft length, key] in inches. */
const NEMA: Record<string, [number, number, number, number, number, number, string]> = {
  '48': [3, 4.25, 2.75, 2.5, 0.5, 1.5, 'Flat on shaft'], '56': [3.5, 4.88, 3, 2.75, 0.625, 1.88, '3/16″ key (some have a flat)'],
  '143T': [3.5, 5.5, 4, 2.25, 0.875, 2.25, '3/16″ key'], '145T': [3.5, 5.5, 5, 2.25, 0.875, 2.25, '3/16″ key'],
  '182T': [4.5, 7.5, 4.5, 2.75, 1.125, 2.75, '1/4″ key'], '184T': [4.5, 7.5, 5.5, 2.75, 1.125, 2.75, '1/4″ key'],
  '213T': [5.25, 8.5, 5.5, 3.5, 1.375, 3.38, '5/16″ key'], '215T': [5.25, 8.5, 7, 3.5, 1.375, 3.38, '5/16″ key'],
  '254T': [6.25, 10, 8.25, 4.25, 1.625, 4, '3/8″ key'], '256T': [6.25, 10, 10, 4.25, 1.625, 4, '3/8″ key'],
  '284T': [7, 11, 9.5, 4.75, 1.875, 4.62, '1/2″ key'], '286T': [7, 11, 11, 4.75, 1.875, 4.62, '1/2″ key'],
  '324T': [8, 12.5, 10.5, 5.25, 2.125, 5.25, '1/2″ key'], '326T': [8, 12.5, 12, 5.25, 2.125, 5.25, '1/2″ key'],
  '364T': [9, 14, 11.25, 5.88, 2.375, 5.88, '5/8″ key'], '365T': [9, 14, 12.25, 5.88, 2.375, 5.88, '5/8″ key'],
  '404T': [10, 16, 12.25, 6.62, 2.875, 7.25, '3/4″ key'], '405T': [10, 16, 13.75, 6.62, 2.875, 7.25, '3/4″ key'],
  '444T': [11, 18, 14.5, 7.5, 3.375, 8.5, '7/8″ key'], '445T': [11, 18, 16.5, 7.5, 3.375, 8.5, '7/8″ key'],
  '447T': [11, 18, 20, 7.5, 3.375, 8.5, '7/8″ key'], '449T': [11, 18, 25, 7.5, 3.375, 8.5, '7/8″ key'],
}
/** TS (short shaft, for direct coupling) shaft dia and length. */
const NEMA_TS: Record<string, [number, number]> = { '284': [1.625, 3.25], '286': [1.625, 3.25], '324': [1.875, 3.75], '326': [1.875, 3.75], '364': [1.875, 3.75], '365': [1.875, 3.75], '404': [2.125, 4.25], '405': [2.125, 4.25], '444': [2.375, 4.75], '445': [2.375, 4.75], '447': [2.375, 4.75], '449': [2.375, 4.75] }
/** Standard square key for a TS shaft (the T-frame's key is for its bigger shaft). */
const TS_KEY: Record<number, string> = { 1.625: '3/8″ key', 1.875: '1/2″ key', 2.125: '1/2″ key', 2.375: '5/8″ key' }
/** Old U-frames (before 1964): shaft dia. Same shaft height as the T-frame with the same number. */
const NEMA_U: Record<string, number> = { '182': 0.875, '184': 0.875, '213': 1.125, '215': 1.125, '254': 1.375, '256': 1.375, '284': 1.625, '286': 1.625, '324': 1.875, '326': 1.875, '364': 2.125, '365': 2.125, '404': 2.375, '405': 2.375, '444': 2.875, '445': 2.875 }
/** C-face: [AJ bolt circle, AK pilot, BF bolt thread] */
const CFACE = (f: number): [number, number, string] => (f < 180 ? [5.875, 4.5, '3/8-16'] : f < 280 ? [7.25, 8.5, '1/2-13'] : [9, 10.5, '1/2-13'])

function decodeMotor(raw: string): Decoded | undefined {
  const t = raw.toUpperCase().replace(/\s+/g, '').replace(/^(FRAME|FR\.?|NEMA)/, '')
  const m = /^(48|56|143|145|182|184|213|215|254|256|284|286|324|326|364|365|404|405|444|445|447|449)(T|TS|TC|TSC|TCZ|TD|U|US|C|HC|H|J|JM|JP|Y|Z)?$/.exec(t)
  if (!m) return undefined
  const num = m[1], suf = m[2] ?? ''
  const small = num === '48' || num === '56'
  const uframe = suf.startsWith('U')
  const row = NEMA[small ? num : num + 'T']
  if (!row) return undefined
  const [D, E2, F2, BA, U0, NW0, key] = row
  const ts = suf.includes('S') && NEMA_TS[num]
  const U = uframe ? NEMA_U[num] : ts ? NEMA_TS[num][0] : U0
  const NW = ts ? NEMA_TS[num][1] : NW0
  const facts: [string, string][] = [
    ['Shaft dia. (U)', `${fracIn(U)} (${(U * 25.4).toFixed(1)} mm)`],
    ['Shaft height (D)', `${D}″`],
    ['Shaft length (N-W)', uframe ? 'see nameplate / catalog' : `${NW}″`],
    ['Keyway', uframe ? '—' : ts ? TS_KEY[U] ?? key : key],
    ['Mounting holes (2E × 2F)', `${E2}″ × ${F2}″`],
    ['Shaft end to first hole (BA)', `${BA}″`],
  ]
  if (/C/.test(suf)) { const [AJ, AK, BF] = small || Number(num) < 180 ? [5.875, 4.5, '3/8-16'] : CFACE(Number(num)); facts.push(['C-face', `bolt circle ${AJ}″, pilot ${AK}″, bolts ${BF}`]) }
  if (ts) facts.push(['TS', 'Short shaft for direct coupling (not for belts)'])
  if (uframe) facts.push(['U-frame', 'Older (pre-1964) frame: bigger motor for the HP, different shaft'])
  if (!small && !suf) facts.push(['Note', `Assumed T-frame. An old ${num}U has a ${fracIn(NEMA_U[num] ?? 0)} shaft.`])
  if (/J|JM|JP/.test(suf)) facts.push(['Pump motor', 'JM / JP: close-coupled pump shaft; check pump catalog'])
  const code = num + (suf || (small ? '' : 'T'))
  return { kind: 'motor', key: `M:${num}${uframe ? 'U' : ts ? 'TS' : 'T'}`, code, title: `NEMA ${code} motor frame`, facts, sizeText: `${code} FRAME, ${fracIn(U).replace('″', '')}IN SHAFT`, modifier: '', noun: 'MOTOR', dims: { shaft: U * 25.4 }, variant: suf }
}

/** A NEMA frame named in free text ("FRAME 184TC", "FR: 256T", "184T motor", "56C"). */
export function findFrame(text: string): Decoded | undefined {
  const t = text.toUpperCase()
  const m = /\b(?:FRAME|FR|NEMA)\.?\s*[:#]?\s*(\d{2,3}[A-Z]{0,3})\b/.exec(t) ?? /\b(\d{3}T[A-Z]{0,2}|\d{3}U|56[CHJ]|48[CHY]?)\b/.exec(t)
  return m ? decodeMotor(m[1]) : undefined
}

// ---------- Threads and fitting ends (lib/threads) ----------
function decodeThreadPart(raw: string): Decoded | undefined {
  const d = decodeThread(raw)
  if (!d) return undefined
  const fitting = d.key.startsWith('F:')
  const od = d.spec?.od
  return { kind: fitting ? 'fitting' : 'thread', key: d.key, code: d.code, title: d.title, facts: d.facts, sizeText: d.code.toUpperCase(), modifier: '', noun: fitting ? 'FITTING' : '', dims: od ? { od } : undefined }
}

/** Tries one token or short phrase as a bearing, belt, O-ring, chain, sprocket, seal, motor frame, thread or fitting code. */
export function decode(text: string): Decoded | undefined {
  const t = text.trim()
  if (t.length < 2 || t.length > 40) return undefined
  return decodeBearing(t) ?? decodeBelt(t) ?? decodeOring(t) ?? decodeChain(t) ?? decodeSprocket(t) ?? decodeSeal(t) ?? decodeMotor(t) ?? decodeThreadPart(t)
}

const CONTEXT: Record<SizeKind, RegExp> = {
  bearing: /bearing|\bbrg|brng|ball|roller|pillow|flange|insert|\b(skf|fag|nsk|ntn|koyo|timken|ina|nachi|fafnir|mrc|sealmaster|dodge|fyh|peer|bca)\b/i,
  belt: /belt|\b(gates|dayco|bando|optibelt|contitech|browning|goodyear|carlisle|mitsuboshi)\b/i,
  oring: /o-?ring|as-?568|\bseal/i,
  chain: /chain|\b(tsubaki|renold|diamond|rexnord|u\.?s\.? tsubaki)\b/i,
  sprocket: /sprocket/i,
  seal: /seal|\blip\b|\b(cr|chicago rawhide|national|tcm|garlock)\b/i,
  motor: /motor|frame|\bhp\b|\b(baldor|weg|leeson|marathon|toshiba|reliance|nidec|us motors|teco|siemens|abb|regal)\b/i,
  thread: /screw|bolt|\bnut\b|stud|\bcap\b|hcs|shcs|\btap\b|thread|rod|set ?screw|washer|insert|heli-?coil|fastener|plug|nipple|pipe|npt/i,
  fitting: /fitting|jic|\borb\b|orfs|adapter|hose|tube|elbow|\btee\b|union|nipple|coupling|hydraulic|swivel|connector/i,
}
/** A code that can't be an ordinary internal part number (has a bearing suffix, timing/narrow belt form…). */
function strong(d: Decoded): boolean {
  if (d.kind === 'bearing') return d.facts.some(([k]) => k === 'Suffix') || /^(UC|SB|SA|HC|UK|NA)/.test(d.code) || /^R\d/.test(d.code)
  if (d.kind === 'belt') return !/^BV:[A-E]\d/.test(d.key) && !/^BV:[2-5]L/.test(d.key)
  if (d.kind === 'chain') return /^(RC|ANSI)|-\d|B-/.test(d.code)
  if (d.kind === 'sprocket') return true
  if (d.kind === 'seal') return !!d.variant
  if (d.kind === 'motor') return /^\d+(TC|TSC|TS|TCZ|JM|JP)$/.test(d.code)
  if (d.kind === 'fitting') return /JIC|ORB|ORFS|SAE/.test(d.code)
  if (d.kind === 'thread') return /NPT|BSP|^G |^R /.test(d.code)
  return d.key.startsWith('OM:') ? false : /^-/.test(d.code) && false
}

type PartText = { partNumber: string; mfrPartNumber: string; altNumbers?: string; description: string; manufacturer?: string; category?: string }

// decodePart runs over every part on several screens: remember answers by the text they came from.
const memo = new Map<string, Decoded | null>()
const MEMO_MAX = 30000

/** Looks through a part's numbers and description for a size code. Needs a hint (word, brand) unless the code is unmistakable. */
export function decodePart(p: PartText): Decoded | undefined {
  const k = `${p.partNumber}\u241f${p.mfrPartNumber}\u241f${p.altNumbers ?? ''}\u241f${p.description}\u241f${p.manufacturer ?? ''}\u241f${p.category ?? ''}`
  const hit = memo.get(k)
  if (hit !== undefined) return hit ?? undefined
  const d = decodePartNow(p)
  if (memo.size >= MEMO_MAX) memo.clear()
  memo.set(k, d ?? null)
  return d
}

/** Words that can join numbers into one size: "1/2 NPT", "25 X 47 X 7", "-8 JIC", "G 1/4". */
const JOINER = /(^|\s)(X|×|NPTF?|NPS|BSPP|BSPT|BSP|JIC|ORB|ORFS|SAE ?45°?|SAE|G|R|RC|RP)(\s|$)/i
const STARTER = /^([-#]?\d|M\d|G$|R$|RC$|RP$|BSPP?$|BSPT$|JIC$|ORB$|ORFS$|SAE|TC$|SC$|TB$|SB$|TA$|VC$|OIL$|SEAL$)/i

function decodePartNow(p: PartText): Decoded | undefined {
  const ctx = `${p.description} ${p.manufacturer ?? ''} ${p.category ?? ''}`
  const ok = (d: Decoded | undefined) => !!d && (strong(d) || CONTEXT[d.kind].test(ctx))
  const fields = [p.mfrPartNumber, p.partNumber, ...(p.altNumbers ?? '').split(/[;,\n]+/)]
  for (const f of fields) {
    if (!f?.trim() || !/\d/.test(f)) continue
    const d = decode(f)
    if (ok(d)) return d
  }
  const chainCtx = CONTEXT.chain.test(ctx)
  const texts = [p.description, p.mfrPartNumber, p.partNumber]
  for (const f of texts) {
    for (const w of (f ?? '').split(/[\s,;()]+/)) {
      // Every size code has a digit in it.
      if (w.length < 2 || !/\d/.test(w)) continue
      // Bare short numbers are only chain sizes ("40 ROLLER CHAIN"), never anything else.
      if (/^\d{1,3}$/.test(w)) { const c = chainCtx ? decodeChain(w) : undefined; if (c) return c; continue }
      const d = decode(w)
      if (ok(d)) return d
    }
  }
  // Names written with spaces: "1/2 NPT", "M8 X 1.25", "-8 JIC", "G 1/4", "1.375 X 2.000 X .250 CRW1", "20 X 2".
  for (const f of texts) {
    if (!f || !JOINER.test(f)) continue
    const ws = f.split(/[\s,;()]+/).filter(Boolean)
    for (let i = 0; i < ws.length; i++) {
      if (!STARTER.test(ws[i])) continue
      for (const n of [6, 5, 4, 3, 2]) {
        if (i + n > ws.length) continue
        const phrase = ws.slice(i, i + n).join(' ')
        if (!JOINER.test(phrase) || phrase.length > 40) continue
        const d = decodeSeal(phrase) ?? decodeThreadPart(phrase) ?? decodeOring(phrase)
        if (ok(d)) return d
      }
    }
  }
  return undefined
}

/** Sizes (mm) of every part that decodes, for search by dimension. */
export const DIM_NAMES: Record<keyof Dims, string> = { bore: 'Bore', od: 'Outside dia.', width: 'Width', id: 'Inside dia. (O-ring)', cs: 'Cross-section', length: 'Length (belt)', shaft: 'Shaft dia.', pitch: 'Pitch (chain)' }
