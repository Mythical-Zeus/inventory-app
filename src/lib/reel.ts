/** Length left on a reel from its size: the wound material fills a ring of width W between the
 * core (d) and the outside of the windings (D); each turn of material of thickness t takes t × t.
 * L = π · W · (D² − d²) / (4 t²). Good to about ±10% (real winding is never perfectly packed). */
export type ReelUnit = 'in' | 'mm'
export interface Reel { unit: ReelUnit; core: number; width: number; thick: number }

/** Common outside diameters (inches) of THHN/THWN copper building wire. */
export const THHN_OD: [string, number][] = [['14', 0.111], ['12', 0.130], ['10', 0.164], ['8', 0.216], ['6', 0.254], ['4', 0.324]]

/** Length in the same unit as the inputs, or undefined if the sizes don't make sense. */
export function reelLength(outside: number, core: number, width: number, thick: number): number | undefined {
  if (![outside, core, width, thick].every((v) => Number.isFinite(v) && v > 0) || outside <= core) return undefined
  return (Math.PI * width * (outside * outside - core * core)) / (4 * thick * thick)
}

/** The unit to count in for a part: metres if the part is stocked in metres, else feet. */
export function reelOut(uom: string): 'ft' | 'm' {
  return /^(m|mtr|mtrs|meter|meters|metre|metres)$/i.test(uom.trim()) ? 'm' : 'ft'
}

/** Converts a length in reel units (in or mm) to feet or metres, rounded to whole units. */
export function toOut(len: number, unit: ReelUnit, out: 'ft' | 'm'): number {
  const mm = unit === 'in' ? len * 25.4 : len
  return Math.round(out === 'm' ? mm / 1000 : mm / 304.8)
}
