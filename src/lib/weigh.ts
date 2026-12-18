/** Count by weight: weigh a few pieces, weigh them all, divide. */
export const WEIGHT_UNITS = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 } as const
export type WeightUnit = keyof typeof WEIGHT_UNITS

export const toGrams = (v: number, u: WeightUnit) => v * WEIGHT_UNITS[u]
export const fromGrams = (g: number, u: WeightUnit) => g / WEIGHT_UNITS[u]

/** Pieces in `total` (container weight `tare` taken off), given one piece weighs `piece` (same unit). */
export function piecesFromWeight(total: number, piece: number, tare = 0): number | undefined {
  if (!(piece > 0) || !(total >= 0) || !(tare >= 0)) return undefined
  const net = total - tare
  if (net < 0) return undefined
  return Math.round(net / piece)
}

/** How far off a count by weight can be if each piece varies: shown as a hint when the sample is small. */
export function sampleHint(sample: number): string {
  if (sample >= 20) return ''
  if (sample >= 10) return 'For mixed or light parts, weigh 20+ for a closer count.'
  return 'Weigh at least 10 pieces for a fair count.'
}

/** "12.5" from a typed number with comma or dot. */
export const num = (s: string) => {
  const n = Number(s.replace(',', '.').trim())
  return s.trim() === '' || !Number.isFinite(n) ? NaN : n
}
