/**
 * Shop calculators: V-belt identification, belt length / centre distance, hydraulic hose dash sizes.
 * All tables are typical catalogue values: check against the maker's chart before ordering.
 */

// ---------- V-belt sections ----------
export interface BeltSection {
  name: string
  family: 'Classical' | 'Narrow' | 'Light duty (FHP)' | 'Metric wedge'
  top: number // inches
  depth: number // inches
  /** How the belt number relates to a length measured around the back (outside), in inches. */
  numberFrom: (outsideIn: number) => string
  /** Belt number from a pitch length (inches), for the length calculator. */
  fromPitch: (pitchIn: number) => string
  /** Sheave OD minus pitch diameter, inches (approximate). */
  odToPd: number
  note?: string
}

const NARROW_STD = [250, 265, 280, 300, 315, 335, 355, 375, 400, 425, 450, 475, 500, 530, 560, 600, 630, 670, 710, 750, 800, 850, 900, 950, 1000, 1060, 1120, 1180, 1250, 1320, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 2120, 2240, 2360, 2500, 2650, 2800, 3000, 3150, 3350, 3550, 3750, 4000, 4250, 4500, 4750, 5000]
const nearestStd = (n: number, min: number, max: number) => {
  const list = NARROW_STD.filter((x) => x >= min && x <= max)
  if (!list.length) return undefined
  return list.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a))
}
const narrow = (s: string, min: number, max: number) => (lenIn: number) => {
  const n = nearestStd(lenIn * 10, min, max)
  return n === undefined || Math.abs(n / 10 - lenIn) / lenIn > 0.06 ? `${s}${Math.round(lenIn) * 10} (check: not a stock length)` : `${s}${n}`
}
/** Classical belts are numbered by inside length; the outside is about 2π × depth longer. Pitch length = inside + a fixed amount. */
const classical = (s: string, depth: number, pitchAdd: number) => ({
  numberFrom: (o: number) => `${s}${Math.round(o - 2 * Math.PI * depth)}`,
  fromPitch: (p: number) => `${s}${Math.round(p - pitchAdd)}`,
})
const fhp = (s: string) => ({ numberFrom: (o: number) => `${s}${Math.round(o) * 10}`, fromPitch: (p: number) => `${s}${Math.round(p + 0.4) * 10}` })
/** Metric wedge: datum length (mm) = outside length minus a fixed amount. */
const wedge = (s: string, outsideMinus: number) => ({
  numberFrom: (o: number) => `${s}${Math.round((o * 25.4 - outsideMinus) / 10) * 10}`,
  fromPitch: (p: number) => `${s}${Math.round((p * 25.4) / 10) * 10}`,
})

export const SECTIONS: BeltSection[] = [
  { name: '3L', family: 'Light duty (FHP)', top: 0.375, depth: 0.219, ...fhp('3L'), odToPd: 0.1, note: 'Number = outside length × 10' },
  { name: '4L', family: 'Light duty (FHP)', top: 0.5, depth: 0.3125, ...fhp('4L'), odToPd: 0.15, note: 'Same shape as A, lighter build. Number = outside length × 10' },
  { name: '5L', family: 'Light duty (FHP)', top: 0.656, depth: 0.375, ...fhp('5L'), odToPd: 0.2, note: 'Same top width as B, lighter build' },
  { name: 'A', family: 'Classical', top: 0.5, depth: 0.3125, ...classical('A', 0.3125, 1.3), odToPd: 0.25, note: 'Number = inside length' },
  { name: 'B', family: 'Classical', top: 0.656, depth: 0.406, ...classical('B', 0.406, 1.8), odToPd: 0.35, note: 'Number = inside length' },
  { name: 'C', family: 'Classical', top: 0.875, depth: 0.531, ...classical('C', 0.531, 2.9), odToPd: 0.4, note: 'Number = inside length' },
  { name: 'D', family: 'Classical', top: 1.25, depth: 0.75, ...classical('D', 0.75, 3.3), odToPd: 0.6, note: 'Number = inside length' },
  { name: 'E', family: 'Classical', top: 1.5, depth: 0.906, ...classical('E', 0.906, 4.5), odToPd: 0.8, note: 'Number = inside length' },
  { name: '3V', family: 'Narrow', top: 0.375, depth: 0.3125, numberFrom: narrow('3V', 250, 1400), fromPitch: narrow('3V', 250, 1400), odToPd: 0.05, note: 'Number = effective outside length × 10. Close to SPZ' },
  { name: '5V', family: 'Narrow', top: 0.625, depth: 0.531, numberFrom: narrow('5V', 500, 3550), fromPitch: narrow('5V', 500, 3550), odToPd: 0.1, note: 'Number = effective outside length × 10. Close to SPB' },
  { name: '8V', family: 'Narrow', top: 1, depth: 0.875, numberFrom: narrow('8V', 1000, 5000), fromPitch: narrow('8V', 1000, 5000), odToPd: 0.2, note: 'Number = effective outside length × 10' },
  { name: 'SPZ', family: 'Metric wedge', top: 9.7 / 25.4, depth: 8 / 25.4, ...wedge('SPZ', 13), odToPd: 0.1, note: 'Number = datum length in mm' },
  { name: 'SPA', family: 'Metric wedge', top: 12.7 / 25.4, depth: 10 / 25.4, ...wedge('SPA', 18), odToPd: 0.2, note: 'Number = datum length in mm' },
  { name: 'SPB', family: 'Metric wedge', top: 16.3 / 25.4, depth: 13 / 25.4, ...wedge('SPB', 22), odToPd: 0.28, note: 'Number = datum length in mm' },
  { name: 'SPC', family: 'Metric wedge', top: 22 / 25.4, depth: 18 / 25.4, ...wedge('SPC', 30), odToPd: 0.4, note: 'Number = datum length in mm' },
]

export interface BeltMatch { section: BeltSection; score: number; number?: string }

/** Sections that fit a measured top width (and depth, if measured), best first. Inches. */
export function identifyBelt(topIn: number, depthIn?: number, outsideIn?: number): BeltMatch[] {
  return SECTIONS.map((s) => {
    const dt = Math.abs(s.top - topIn) / s.top
    const dd = depthIn ? Math.abs(s.depth - depthIn) / s.depth : 0
    return { section: s, score: dt + dd * 0.8, dt, dd }
  })
    .filter((m) => m.dt <= 0.1 && (!depthIn || m.dd <= 0.2))
    .sort((a, b) => a.score - b.score)
    .slice(0, 5)
    .map(({ section, score }) => ({ section, score, number: outsideIn ? section.numberFrom(outsideIn) : undefined }))
}

// ---------- Belt drive geometry ----------
/** Belt pitch length for two pulleys (pitch diameters) and a centre distance; any one unit. */
export const beltLength = (D: number, d: number, C: number) => 2 * C + (Math.PI / 2) * (D + d) + (D - d) ** 2 / (4 * C)
/** Centre distance for a belt length (inverse of beltLength). NaN if the belt is too short. */
export function centreDistance(L: number, D: number, d: number): number {
  const b = 2 * L - Math.PI * (D + d)
  const disc = b * b - 8 * (D - d) ** 2
  return disc < 0 || b <= 0 ? NaN : (b + Math.sqrt(disc)) / 8
}
/** Wrap angle on the small pulley, degrees. */
export const wrapAngle = (D: number, d: number, C: number) => 180 - (2 * Math.asin(Math.min(1, Math.abs(D - d) / (2 * C))) * 180) / Math.PI

// ---------- Hydraulic hose ----------
export interface HoseSize { dash: number; idIn: string; idMm: number; dn: string; r1: number; r2: number }
/** EN 853 1SN / 2SN (= SAE 100R1S / 100R2S) maximum working pressures, psi. Older R1AT / R2AT is lower. */
export const HOSE: HoseSize[] = [
  { dash: 4, idIn: '1/4″', idMm: 6.4, dn: 'DN6', r1: 3000, r2: 5800 },
  { dash: 5, idIn: '5/16″', idMm: 7.9, dn: 'DN8', r1: 2900, r2: 5000 },
  { dash: 6, idIn: '3/8″', idMm: 9.5, dn: 'DN10', r1: 2600, r2: 4800 },
  { dash: 8, idIn: '1/2″', idMm: 12.7, dn: 'DN12', r1: 2300, r2: 4000 },
  { dash: 10, idIn: '5/8″', idMm: 15.9, dn: 'DN16', r1: 1900, r2: 3600 },
  { dash: 12, idIn: '3/4″', idMm: 19.1, dn: 'DN19', r1: 1550, r2: 3100 },
  { dash: 16, idIn: '1″', idMm: 25.4, dn: 'DN25', r1: 1250, r2: 2400 },
  { dash: 20, idIn: '1-1/4″', idMm: 31.8, dn: 'DN31', r1: 900, r2: 1800 },
  { dash: 24, idIn: '1-1/2″', idMm: 38.1, dn: 'DN38', r1: 725, r2: 1300 },
  { dash: 32, idIn: '2″', idMm: 50.8, dn: 'DN51', r1: 600, r2: 1150 },
]
/** Hose dash size from a measured inside diameter (inches): nearest, with how far off it is. */
export function hoseFromId(idIn: number): { hose: HoseSize; off: number } | undefined {
  if (!(idIn > 0)) return undefined
  const h = HOSE.reduce((a, b) => (Math.abs(b.idMm - idIn * 25.4) < Math.abs(a.idMm - idIn * 25.4) ? b : a))
  return { hose: h, off: (idIn * 25.4 - h.idMm) / h.idMm }
}

// ---------- Units ----------
/** Inches from text: 1.5, 1-1/2, 1 1/2, 3/8, 38mm, 38 mm (mm when unit is 'mm' or the text says so). */
export function lengthIn(text: string, unit: 'in' | 'mm'): number | undefined {
  const t = text.trim().toLowerCase().replace(/["″]|in(ch(es)?)?$/g, '').trim()
  if (!t) return undefined
  const mm = /mm$/.test(t) || unit === 'mm'
  const s = t.replace(/mm$/, '').trim()
  let v: number | undefined
  const frac = /^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/.exec(s)
  if (frac) v = (frac[1] ? Number(frac[1]) : 0) + Number(frac[2]) / Number(frac[3])
  else if (/^\d*\.?\d+$/.test(s)) v = Number(s)
  if (v === undefined || !Number.isFinite(v) || v <= 0) return undefined
  return mm ? v / 25.4 : v
}
export const fmtIn = (v: number) => `${v.toFixed(v < 10 ? 2 : 1)}″`
export const fmtMm = (v: number) => `${Math.round(v * 25.4)} mm`

// ---------- Motor full-load amps (NEC tables 430.248 single-phase, 430.250 three-phase induction) ----------
export const HP_LIST = [0.17, 0.25, 0.33, 0.5, 0.75, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200] as const
export const hpName = (hp: number) => ({ 0.17: '1/6', 0.25: '1/4', 0.33: '1/3', 0.5: '1/2', 0.75: '3/4', 1.5: '1-1/2', 7.5: '7-1/2' } as Record<number, string>)[hp] ?? String(hp)
/** volts → amps by HP index (undefined where the table has no value). */
export const FLA_1PH: Record<string, (number | undefined)[]> = {
  '115': [4.4, 5.8, 7.2, 9.8, 13.8, 16, 20, 24, 34, 56, 80, 100],
  '208': [2.4, 3.2, 4.0, 5.4, 7.6, 8.8, 11, 13.2, 18.7, 30.8, 44, 55],
  '230': [2.2, 2.9, 3.6, 4.9, 6.9, 8, 10, 12, 17, 28, 40, 50],
}
export const FLA_3PH: Record<string, (number | undefined)[]> = {
  '208': [undefined, undefined, undefined, 2.4, 3.5, 4.6, 6.6, 7.5, 10.6, 16.7, 24.2, 30.8, 46.2, 59.4, 74.8, 88, 114, 143, 169, 211, 273, 343, 396, 528],
  '230': [undefined, undefined, undefined, 2.2, 3.2, 4.2, 6.0, 6.8, 9.6, 15.2, 22, 28, 42, 54, 68, 80, 104, 130, 154, 192, 248, 312, 360, 480],
  '460': [undefined, undefined, undefined, 1.1, 1.6, 2.1, 3.0, 3.4, 4.8, 7.6, 11, 14, 21, 27, 34, 40, 52, 65, 77, 96, 124, 156, 180, 240],
  '575': [undefined, undefined, undefined, 0.9, 1.3, 1.7, 2.4, 2.7, 3.9, 6.1, 9, 11, 17, 22, 27, 32, 41, 52, 62, 77, 99, 125, 144, 192],
}
/** 60 Hz synchronous speed by poles, and a typical nameplate speed. */
export const SPEEDS: [number, number, number][] = [[2, 3600, 3450], [4, 1800, 1750], [6, 1200, 1150], [8, 900, 870]]

// ---------- Fuses ----------
export interface FuseType { name: string; dia: number; len: number; amps: string; volts: string; note: string }
/** Common cartridge fuses by body size, inches. */
export const FUSES: FuseType[] = [
  { name: '5 × 20 mm glass / ceramic', dia: 5 / 25.4, len: 20 / 25.4, amps: '0.05–16 A', volts: '125–250 V', note: 'Electronics, controls. Fast (F) or time-delay (T) is printed on the cap.' },
  { name: '3AG (AGC, ABC, MDL, MDA)', dia: 0.25, len: 1.25, amps: '1/16–30 A', volts: '32–250 V', note: '1/4 × 1-1/4. Glass = AGC/MDL, ceramic = ABC/MDA. MDL/MDA are time-delay.' },
  { name: 'Midget (KTK, FNM, FNQ, ATM)', dia: 13 / 32, len: 1.5, amps: '0.1–30 A', volts: '250–600 V', note: '13/32 × 1-1/2, plain ends. Control circuits.' },
  { name: 'Class CC (KTK-R, FNQ-R, LP-CC, ATDR)', dia: 13 / 32, len: 1.5, amps: '0.1–30 A', volts: '600 V', note: 'Same body as a midget but one end has a small button (rejection). Only fits CC holders.' },
  { name: '10 × 38 mm IEC (gG / aM)', dia: 10.3 / 25.4, len: 38 / 25.4, amps: '0.5–32 A', volts: '400–690 V', note: 'Metric twin of the midget size; European equipment.' },
  { name: 'Class G, 0–15 A (SFE, SC)', dia: 13 / 32, len: 1 + 5 / 16, amps: '0.5–15 A', volts: '480–600 V', note: 'Class G lengths change with amps so a bigger fuse won\'t fit.' },
  { name: 'Class G, 20 A', dia: 13 / 32, len: 1 + 13 / 32, amps: '16–20 A', volts: '480–600 V', note: '' },
  { name: 'Class G, 25–30 A', dia: 13 / 32, len: 1 + 5 / 8, amps: '21–30 A', volts: '480 V', note: '' },
  { name: 'Class G, 35–60 A', dia: 13 / 32, len: 2.25, amps: '31–60 A', volts: '480 V', note: '' },
  { name: 'Class J, 0–30 A (LPJ, JKS, AJT)', dia: 13 / 16, len: 2.25, amps: '1–30 A', volts: '600 V', note: 'Shorter than Class R for the same amps. Won\'t fit R holders.' },
  { name: 'Class J, 35–60 A', dia: 1 + 1 / 16, len: 2 + 3 / 8, amps: '35–60 A', volts: '600 V', note: '' },
  { name: '250 V Class R / H / K, 0–30 A (FRN-R, LPN-RK, TR-R)', dia: 9 / 16, len: 2, amps: '0.1–30 A', volts: '250 V', note: 'Class R (RK1/RK5) has a ring groove on one end cap and fits rejection holders; H and K have plain caps.' },
  { name: '250 V Class R / H / K, 35–60 A', dia: 13 / 16, len: 3, amps: '35–60 A', volts: '250 V', note: 'Ring groove on one cap = Class R.' },
  { name: '600 V Class R / H / K, 0–30 A (FRS-R, LPS-RK, TRS-R)', dia: 13 / 16, len: 5, amps: '0.1–30 A', volts: '600 V', note: 'Ring groove on one cap = Class R.' },
  { name: '600 V Class R / H / K, 35–60 A', dia: 1 + 1 / 16, len: 5.5, amps: '35–60 A', volts: '600 V', note: 'Ring groove on one cap = Class R.' },
  { name: '14 × 51 mm IEC (gG / aM)', dia: 14 / 25.4, len: 51 / 25.4, amps: '2–50 A', volts: '400–690 V', note: 'European equipment.' },
  { name: '22 × 58 mm IEC (gG / aM)', dia: 22 / 25.4, len: 58 / 25.4, amps: '4–125 A', volts: '400–690 V', note: 'European equipment.' },
]
/** Fuses whose body matches a measured diameter and length (inches), closest first. */
export function identifyFuse(diaIn: number, lenIn: number): FuseType[] {
  return FUSES.map((f) => ({ f, e: Math.max(Math.abs(f.dia - diaIn) / f.dia, Math.abs(f.len - lenIn) / f.len) }))
    .filter((x) => x.e <= 0.06)
    .sort((a, b) => a.e - b.e)
    .map((x) => x.f)
}

// ---------- Bolt torque ----------
export interface BoltSize { name: string; d: number; pitch: number; metric: boolean }
const UN: [string, number, number][] = [['1/4-20', 0.25, 20], ['5/16-18', 0.3125, 18], ['3/8-16', 0.375, 16], ['7/16-14', 0.4375, 14], ['1/2-13', 0.5, 13], ['9/16-12', 0.5625, 12], ['5/8-11', 0.625, 11], ['3/4-10', 0.75, 10], ['7/8-9', 0.875, 9], ['1-8', 1, 8], ['1-1/8-7', 1.125, 7], ['1-1/4-7', 1.25, 7],
  ['1/4-28', 0.25, 28], ['5/16-24', 0.3125, 24], ['3/8-24', 0.375, 24], ['7/16-20', 0.4375, 20], ['1/2-20', 0.5, 20], ['9/16-18', 0.5625, 18], ['5/8-18', 0.625, 18], ['3/4-16', 0.75, 16], ['7/8-14', 0.875, 14], ['1-12', 1, 12]]
const MET: [number, number][] = [[5, 0.8], [6, 1], [8, 1.25], [10, 1.5], [12, 1.75], [14, 2], [16, 2], [20, 2.5], [24, 3], [30, 3.5]]
export const BOLTS: BoltSize[] = [...UN.map(([name, d, tpi]) => ({ name, d, pitch: tpi, metric: false })), ...MET.map(([d, p]) => ({ name: `M${d} × ${p}`, d, pitch: p, metric: true }))]
export const INCH_GRADES = ['2', '5', '8'] as const
export const METRIC_CLASSES = ['8.8', '10.9', '12.9'] as const
export const LUBES: [string, number][] = [['Dry or zinc plated', 0.2], ['Oiled', 0.15], ['Anti-seize', 0.13]]

/** Proof strength, psi (inch) or MPa (metric). */
function proof(b: BoltSize, grade: string): number {
  if (!b.metric) return grade === '8' ? 120000 : grade === '5' ? (b.d <= 1 ? 85000 : 74000) : b.d <= 0.75 ? 55000 : 33000
  return grade === '12.9' ? 970 : grade === '10.9' ? 830 : b.d <= 16 ? 580 : 600
}
/** Tensile stress area: in² (inch) or mm² (metric). */
const area = (b: BoltSize) => (b.metric ? (Math.PI / 4) * (b.d - 0.9382 * b.pitch) ** 2 : 0.7854 * (b.d - 0.9743 / b.pitch) ** 2)

/** Suggested tightening torque at 75% of proof load, T = K·d·F. Returns ft·lb and N·m, plus clamp load (lb). */
export function boltTorque(b: BoltSize, grade: string, k: number): { ftlb: number; nm: number; clampLb: number } {
  const A = area(b)
  if (b.metric) {
    const F = 0.75 * proof(b, grade) * A // N
    const nm = (k * F * b.d) / 1000
    return { nm, ftlb: nm / 1.3558, clampLb: F / 4.448 }
  }
  const F = 0.75 * proof(b, grade) * A // lb
  const ftlb = (k * F * b.d) / 12
  return { ftlb, nm: ftlb * 1.3558, clampLb: F }
}

/** Copper wire ampacity, NEC Table 310.16 (not more than 3 current-carrying conductors, 30 °C ambient): [size, 60 °C, 75 °C, 90 °C]. */
export const AWG: [string, number, number, number][] = [
  ['14', 15, 20, 25], ['12', 20, 25, 30], ['10', 30, 35, 40], ['8', 40, 50, 55], ['6', 55, 65, 75], ['4', 70, 85, 95],
  ['3', 85, 100, 115], ['2', 95, 115, 130], ['1', 110, 130, 145], ['1/0', 125, 150, 170], ['2/0', 145, 175, 195],
  ['3/0', 165, 200, 225], ['4/0', 195, 230, 260], ['250', 215, 255, 290], ['300', 240, 285, 320], ['350', 260, 310, 350],
  ['400', 280, 335, 380], ['500', 320, 380, 430],
]
/** NEC 240.4(D): largest breaker or fuse on small copper wire. */
export const SMALL_WIRE_OCPD: Record<string, number> = { '14': 15, '12': 20, '10': 30 }
export const awgName = (s: string) => (/^\d{3}$/.test(s) ? `${s} kcmil` : `${s} AWG`)
/** Smallest wire whose ampacity in the given column (1 = 60 °C, 2 = 75 °C, 3 = 90 °C) carries the load. */
export const wireFor = (amps: number, col: 1 | 2 | 3) => AWG.find((r) => r[col] >= amps)

export interface Flange { nps: string; od: number; bc: number; bolts: number; bolt: string; gasketOd: number; gasketId: number }
/** ASME B16.5 flange bolting, with ASME B16.21 flat ring gasket sizes for raised-face flanges (inches). */
const GASKET_ID: Record<string, number> = { '1/2': 0.84, '3/4': 1.06, '1': 1.31, '1-1/4': 1.66, '1-1/2': 1.91, '2': 2.38, '2-1/2': 2.88, '3': 3.5, '4': 4.5, '5': 5.56, '6': 6.62, '8': 8.62, '10': 10.75, '12': 12.75 }
const fl = (rows: [string, number, number, number, string, number][]): Flange[] => rows.map(([nps, od, bc, bolts, bolt, gasketOd]) => ({ nps, od, bc, bolts, bolt, gasketOd, gasketId: GASKET_ID[nps] }))
export const FLANGES: Record<'150' | '300', Flange[]> = {
  '150': fl([
    ['1/2', 3.5, 2.38, 4, '1/2', 1.88], ['3/4', 3.88, 2.75, 4, '1/2', 2.25], ['1', 4.25, 3.12, 4, '1/2', 2.62], ['1-1/4', 4.62, 3.5, 4, '1/2', 3.0],
    ['1-1/2', 5.0, 3.88, 4, '1/2', 3.38], ['2', 6.0, 4.75, 4, '5/8', 4.12], ['2-1/2', 7.0, 5.5, 4, '5/8', 4.88], ['3', 7.5, 6.0, 4, '5/8', 5.38],
    ['4', 9.0, 7.5, 8, '5/8', 6.88], ['5', 10.0, 8.5, 8, '3/4', 7.75], ['6', 11.0, 9.5, 8, '3/4', 8.75], ['8', 13.5, 11.75, 8, '3/4', 11.0],
    ['10', 16.0, 14.25, 12, '7/8', 13.38], ['12', 19.0, 17.0, 12, '7/8', 16.12],
  ]),
  '300': fl([
    ['1/2', 3.75, 2.62, 4, '1/2', 2.12], ['3/4', 4.62, 3.25, 4, '5/8', 2.62], ['1', 4.88, 3.5, 4, '5/8', 2.88], ['1-1/4', 5.25, 3.88, 4, '5/8', 3.25],
    ['1-1/2', 6.12, 4.5, 4, '3/4', 3.75], ['2', 6.5, 5.0, 8, '5/8', 4.38], ['2-1/2', 7.5, 5.88, 8, '3/4', 5.12], ['3', 8.25, 6.62, 8, '3/4', 5.88],
    ['4', 10.0, 7.88, 8, '3/4', 7.12], ['5', 11.0, 9.25, 8, '3/4', 8.5], ['6', 12.5, 10.62, 12, '3/4', 9.88], ['8', 15.0, 13.0, 12, '7/8', 12.12],
    ['10', 17.5, 15.25, 16, '1', 14.25], ['12', 20.5, 17.75, 16, '1-1/8', 16.62],
  ]),
}
/** Flanges with this bolt circle (± 1/8″) and, if given, this many bolts, closest first, both classes. */
export function identifyFlange(bcIn: number, bolts?: number): { cls: '150' | '300'; f: Flange }[] {
  return (['150', '300'] as const).flatMap((cls) => FLANGES[cls].map((f) => ({ cls, f })))
    .filter(({ f }) => Math.abs(f.bc - bcIn) <= 0.13 && (!bolts || f.bolts === bolts))
    .sort((a, b) => Math.abs(a.f.bc - bcIn) - Math.abs(b.f.bc - bcIn))
}
