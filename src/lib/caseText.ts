import { useSettings } from './settings'

/** Short words that stay in capitals: units, standards, materials. */
const KEEP = new Set(['HP', 'RPM', 'TEFC', 'ODP', 'NPT', 'NPTF', 'BSP', 'BSPP', 'BSPT', 'JIC', 'ORB', 'SAE', 'NEMA', 'IEC', 'ISO', 'ANSI', 'DIN', 'AC', 'DC', 'VAC', 'VDC', 'PSI', 'GPM', 'CFM', 'ID', 'OD', 'MM', 'PVC', 'CPVC', 'HDPE', 'UHMW', 'PTFE', 'EPDM', 'FKM', 'NBR', 'SS', 'LED', 'USB', 'UV', 'II', 'III', 'IV', 'XL', 'XXL', 'MIL', 'NO', 'NC', 'SPDT', 'DPDT', 'SPST', 'VFD', 'PLC', 'CW', 'CCW', 'TC', 'TS', 'AWG'])

/** Short words that read better in lower case. */
const SMALL = new Set(['OZ', 'FT', 'IN', 'LB', 'OF', 'TO', 'ON', 'OR', 'AT', 'BY', 'EA', 'PK', 'QT', 'GA'])

/**
 * Shows an ALL-CAPS description in normal case: "BEARING, BALL 6205-2RS SEALED" → "Bearing, ball 6205-2RS sealed".
 * Words with a digit, single letters, two-letter codes and known units keep their capitals. Text that already has lower case is left alone.
 * Display only: the stored description (and the MC file) stay as they are.
 */
export function normalCase(s: string): string {
  if (!s || /[a-z]/.test(s) || !/[A-Z]{2}/.test(s)) return s
  // One piece of a word (split on "-"): digits, single letters, two-letter codes and known units keep their capitals.
  const piece = (w: string) => {
    const letters = w.replace(/[^A-Z]/g, '')
    if (/\d/.test(w) || letters.length <= 1 || KEEP.has(letters)) return w
    if (letters.length === 2 && !SMALL.has(letters)) return w
    return w.toLowerCase()
  }
  let first = true
  return s.replace(/[A-Za-z0-9][A-Za-z0-9'./-]*/g, (w) => {
    const out = w.split('-').map(piece).join('-')
    const r = first ? out[0].toUpperCase() + out.slice(1) : out
    first = false
    return r
  })
}

/** The description as the user chose to see it (Settings → Normal case). */
export function useDesc(): (s: string) => string {
  const on = useSettings().normalCase
  return on ? normalCase : (s) => s
}
