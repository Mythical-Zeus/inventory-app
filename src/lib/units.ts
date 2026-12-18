/** Shop-floor unit conversions. Each unit: how many base units one of it is. */
export interface Unit { key: string; label: string; f: number }
export interface Category { key: string; label: string; units: Unit[]; temp?: boolean }

export const CATEGORIES: Category[] = [
  { key: 'len', label: 'Length', units: [
    { key: 'in', label: 'in', f: 25.4 }, { key: 'mm', label: 'mm', f: 1 }, { key: 'ft', label: 'ft', f: 304.8 },
    { key: 'cm', label: 'cm', f: 10 }, { key: 'm', label: 'm', f: 1000 }] },
  { key: 'pres', label: 'Pressure', units: [
    { key: 'psi', label: 'psi', f: 6.894757 }, { key: 'bar', label: 'bar', f: 100 }, { key: 'kPa', label: 'kPa', f: 1 },
    { key: 'MPa', label: 'MPa', f: 1000 }, { key: 'inHg', label: 'inHg', f: 3.386389 }, { key: 'inH2O', label: 'inH₂O', f: 0.2490889 }] },
  { key: 'torque', label: 'Torque', units: [
    { key: 'ftlb', label: 'ft·lb', f: 1.3558179 }, { key: 'inlb', label: 'in·lb', f: 0.11298483 }, { key: 'Nm', label: 'N·m', f: 1 }] },
  { key: 'temp', label: 'Temp', temp: true, units: [{ key: 'F', label: '°F', f: 1 }, { key: 'C', label: '°C', f: 1 }] },
  { key: 'flow', label: 'Flow', units: [
    { key: 'gpm', label: 'gal/min', f: 3.785411784 }, { key: 'lpm', label: 'L/min', f: 1 }, { key: 'm3h', label: 'm³/h', f: 1000 / 60 },
    { key: 'cfm', label: 'CFM', f: 28.316847 }] },
  { key: 'power', label: 'Power', units: [{ key: 'hp', label: 'hp', f: 745.69987 }, { key: 'kW', label: 'kW', f: 1000 }, { key: 'W', label: 'W', f: 1 }] },
  { key: 'weight', label: 'Weight', units: [
    { key: 'lb', label: 'lb', f: 453.59237 }, { key: 'kg', label: 'kg', f: 1000 }, { key: 'oz', label: 'oz', f: 28.349523 }, { key: 'g', label: 'g', f: 1 }] },
  { key: 'vol', label: 'Volume', units: [
    { key: 'gal', label: 'gal', f: 3.785411784 }, { key: 'qt', label: 'qt', f: 0.946352946 }, { key: 'L', label: 'L', f: 1 },
    { key: 'floz', label: 'fl oz', f: 0.0295735296 }, { key: 'mL', label: 'mL', f: 0.001 }] },
]

/** "1 1/4", "1-1/4", "3/8", "0.375", "1,5" → number. */
export function parseAmount(s: string): number | undefined {
  const t = s.trim().replace(',', '.').replace(/"$/, '')
  if (!t) return undefined
  let m = /^(-?\d+)[\s-]+(\d+)\/(\d+)$/.exec(t)
  if (m) return Number(m[1]) + Math.sign(Number(m[1]) || 1) * (Number(m[2]) / Number(m[3]))
  m = /^(-?\d+)\/(\d+)$/.exec(t)
  if (m) return Number(m[2]) ? Number(m[1]) / Number(m[2]) : undefined
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

export function convert(cat: Category, from: string, to: string, v: number): number {
  if (cat.temp) {
    if (from === to) return v
    return from === 'F' ? ((v - 32) * 5) / 9 : (v * 9) / 5 + 32
  }
  const a = cat.units.find((u) => u.key === from)!
  const b = cat.units.find((u) => u.key === to)!
  return (v * a.f) / b.f
}

/** Nearest 1/64 as a reduced fraction: 0.984 → "63/64", 1.25 → "1 1/4". Undefined if it isn't close. */
export function toFraction(v: number): string | undefined {
  const sixtyfourths = Math.round(Math.abs(v) * 64)
  if (Math.abs(Math.abs(v) * 64 - sixtyfourths) > 0.25) return undefined
  const whole = Math.floor(sixtyfourths / 64)
  let num = sixtyfourths % 64
  let den = 64
  while (num && num % 2 === 0) { num /= 2; den /= 2 }
  const sign = v < 0 ? '-' : ''
  if (!num) return `${sign}${whole}`
  return `${sign}${whole ? whole + ' ' : ''}${num}/${den}`
}

export function fmt(v: number): string {
  const a = Math.abs(v)
  const digits = a >= 1000 ? 0 : a >= 100 ? 1 : a >= 10 ? 2 : a >= 1 ? 3 : 4
  return Number(v.toFixed(digits)).toLocaleString(undefined, { maximumFractionDigits: digits })
}
