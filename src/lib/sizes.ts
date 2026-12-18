/**
 * Decodes common maintenance part numbers into sizes: rolling bearings, V / timing / ribbed belts, O-rings.
 * Tables are standard ISO / RMA / AS568 values; everything runs offline.
 */

export interface Decoded {
  kind: 'bearing' | 'belt' | 'oring'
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
      kind: 'bearing', key: `B:${m[1]}${m[2]}${m[3]}-${m[4] ?? 'mm'}`, code, title: housing[m[1]] ?? 'Mounted bearing', facts,
      sizeText: m[4] ? `${bore.replace('″', '')} IN BORE` : `${BORE(m[3])}MM BORE`, modifier: m[1].length > 2 ? (m[1] === 'UCP' || m[1] === 'UCPA' ? 'PILLOW BLOCK' : m[1] === 'UCT' ? 'TAKE-UP' : 'FLANGE') : 'INSERT', noun: 'BEARING',
    }
  }
  // Inch miniature R-series: R4, R8-2RS
  m = /^R(\d{1,2})(?![0-9])(.*)$/.exec(t)
  if (m && Number(m[1]) >= 2 && Number(m[1]) <= 24) {
    const notes = suffixes(m[2])
    return { kind: 'bearing', key: `B:R${m[1]}`, code: `R${m[1]}${m[2]}`, title: 'Inch ball bearing (R series)', facts: [['Type', 'Deep groove ball bearing, inch'], ['Bore', frac16(Number(m[1]))], ...notes.map((n) => ['Suffix', n] as [string, string])], sizeText: `${frac16(Number(m[1])).replace('″', '')} IN BORE`, modifier: 'BALL', noun: 'BEARING' }
  }
  // Miniature 3-digit (608, 625…)
  m = /^(6\d\d)(?!\d)(.*)$/.exec(t)
  if (m && MINI[m[1]]) {
    const [d, D, B] = MINI[m[1]]
    const notes = suffixes(m[2])
    return { kind: 'bearing', key: `B:${m[1]}`, code: m[1] + m[2], title: 'Miniature deep groove ball bearing', facts: [['Bore', mmIn(d)], ['Outside dia.', mmIn(D)], ['Width', mmIn(B)], ...notes.map((n) => ['Suffix', n] as [string, string])], sizeText: `${d}MM ID X ${D}MM OD X ${B}MM W`, modifier: 'BALL', noun: 'BEARING' }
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
    for (const n of notes) facts.push(['Suffix', n])
    const base = mm[1] + code
    return {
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
  if (m && TIMING_IN[m[2]]) {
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
  return { kind: 'belt', key, code, title, facts, sizeText, modifier, noun: 'BELT' }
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
    return { kind: 'oring', key: `O:${n}`, code: `-${String(n).padStart(3, '0')}`, title: `O-ring AS568-${String(n).padStart(3, '0')}`, facts, sizeText: `AS568-${String(n).padStart(3, '0')}, ${id}IN ID X ${cs}IN CS`, modifier: mat ? mat.split(' ')[0].toUpperCase() : '', noun: 'O-RING' }
  }
  m = /^(?:OR|O-RING|ORING)?(\d{1,3}(?:[.,]\d{1,2})?)[X×*](\d(?:[.,]\d{1,2})?)(?:MM)?$/.exec(t)
  if (m) {
    const id = Number(m[1].replace(',', '.')); const cs = Number(m[2].replace(',', '.'))
    if (cs > 0 && cs <= 12 && id >= 1) return { kind: 'oring', key: `OM:${id}x${cs}`, code: `${id} x ${cs}`, title: 'O-ring, metric', facts: [['Inside dia.', `${id} mm (${inch(id)})`], ['Cross-section', `${cs} mm (${inch(cs)})`], ['Outside dia.', `${+(id + 2 * cs).toFixed(2)} mm`]], sizeText: `${id}MM ID X ${cs}MM CS`, modifier: '', noun: 'O-RING' }
  }
  return undefined
}

/** Tries one token or short phrase as a bearing, belt or O-ring code. */
export function decode(text: string): Decoded | undefined {
  const t = text.trim()
  if (t.length < 2 || t.length > 30) return undefined
  return decodeBearing(t) ?? decodeBelt(t) ?? decodeOring(t)
}

const CONTEXT: Record<Decoded['kind'], RegExp> = {
  bearing: /bearing|\bbrg|brng|ball|roller|pillow|flange|insert|\b(skf|fag|nsk|ntn|koyo|timken|ina|nachi|fafnir|mrc|sealmaster|dodge|fyh|peer|bca)\b/i,
  belt: /belt|\b(gates|dayco|bando|optibelt|contitech|browning|goodyear|carlisle|mitsuboshi)\b/i,
  oring: /o-?ring|as-?568|\bseal/i,
}
/** A code that can't be an ordinary internal part number (has a bearing suffix, timing/narrow belt form…). */
function strong(d: Decoded): boolean {
  if (d.kind === 'bearing') return d.facts.some(([k]) => k === 'Suffix') || /^(UC|SB|SA|HC|UK|NA)/.test(d.code) || /^R\d/.test(d.code)
  if (d.kind === 'belt') return !/^BV:[A-E]\d/.test(d.key) && !/^BV:[2-5]L/.test(d.key)
  return d.key.startsWith('OM:') ? false : /^-/.test(d.code) && false
}

/** Looks through a part's numbers and description for a size code. Needs a hint (word, brand) unless the code is unmistakable. */
export function decodePart(p: { partNumber: string; mfrPartNumber: string; altNumbers?: string; description: string; manufacturer?: string; category?: string }): Decoded | undefined {
  const ctx = `${p.description} ${p.manufacturer ?? ''} ${p.category ?? ''}`
  const ok = (d: Decoded | undefined) => !!d && (strong(d) || CONTEXT[d.kind].test(ctx))
  const fields = [p.mfrPartNumber, p.partNumber, ...(p.altNumbers ?? '').split(/[;,\n]+/)]
  for (const f of fields) {
    if (!f?.trim()) continue
    const d = decode(f)
    if (ok(d)) return d
  }
  for (const f of [p.description, p.mfrPartNumber, p.partNumber]) {
    for (const w of (f ?? '').split(/[\s,;()]+/)) {
      if (w.length < 2 || /^\d{1,3}$/.test(w)) continue
      const d = decode(w)
      if (ok(d)) return d
    }
  }
  return undefined
}
