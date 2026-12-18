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
/** SAE J517 100R1AT / 100R2AT typical maximum working pressures, psi. */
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
