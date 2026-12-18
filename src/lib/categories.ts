/** Suggested categories and the words that point to them (first match wins, so specific rules come first). */
import type { Part } from './db'
import { decodePart } from './sizes'

export const DEFAULT_CATEGORIES = [
  'Bearings', 'Belts & Sheaves', 'Chains & Sprockets', 'Couplings', 'Gearboxes & Reducers', 'Motors', 'Drives & VFDs',
  'Electrical', 'Fuses & Breakers', 'Sensors & Switches', 'Controls & PLC', 'Lighting', 'Pneumatic', 'Hydraulic',
  'Valves', 'Pumps & Pump Parts', 'Seals & O-rings', 'Gaskets', 'Fittings & Hose', 'Filters', 'Lubricants',
  'Fasteners', 'Springs', 'Heating', 'Safety', 'Tools', 'Other',
] as const

const RULES: [RegExp, string][] = [
  [/\b(vfd|inverter|variable frequency|servo drive|soft ?start|ac drive|powerflex)\b/i, 'Drives & VFDs'],
  [/\b(plc|hmi|i\/o module|input module|output module|controller|processor|power supply|relay|timer|contactor|overload|starter|terminal block)\b/i, 'Controls & PLC'],
  [/\b(fuse|breaker|circuit breaker|disconnect)\b/i, 'Fuses & Breakers'],
  [/\b(prox|proximity|photo ?eye|photoelectric|sensor|limit switch|switch|encoder|transducer|transmitter|thermocouple|rtd|level probe|pressure gauge|gauge)\b/i, 'Sensors & Switches'],
  [/\b(lamp|bulb|led light|light fixture|ballast|fluorescent)\b/i, 'Lighting'],
  [/\b(heater|heating element|cartridge heater|band heater|thermostat)\b/i, 'Heating'],
  [/\b(motor|gearmotor)\b/i, 'Motors'],
  [/\b(gearbox|gear box|reducer|gear reducer|speed reducer)\b/i, 'Gearboxes & Reducers'],
  [/\b(coupling|jaw insert|spider|coupling element|grid coupling)\b/i, 'Couplings'],
  [/\b(sprocket|roller chain|chain|master link|connecting link)\b/i, 'Chains & Sprockets'],
  [/\b(belt|sheave|pulley|bushing|qd bushing|taper ?lock)\b/i, 'Belts & Sheaves'],
  [/\b(bearing|brg|pillow block|flange block|take-?up unit|insert bearing)\b/i, 'Bearings'],
  [/\b(o-?ring|oil seal|lip seal|shaft seal|mechanical seal|seal kit|seal)\b/i, 'Seals & O-rings'],
  [/\b(gasket)\b/i, 'Gaskets'],
  [/\b(impeller|pump|wear ring|volute|diaphragm)\b/i, 'Pumps & Pump Parts'],
  [/\b(solenoid valve|ball valve|check valve|gate valve|butterfly valve|needle valve|relief valve|regulator|valve)\b/i, 'Valves'],
  [/\b(air cylinder|pneumatic|frl|air filter regulator|lubricator|push ?to ?connect|quick ?connect|air hose|actuator)\b/i, 'Pneumatic'],
  [/\b(hydraulic|hyd\.?|cylinder|accumulator)\b/i, 'Hydraulic'],
  [/\b(fitting|elbow|tee|nipple|coupler|adapter|hose|tubing|union|bushing)\b/i, 'Fittings & Hose'],
  [/\b(filter|strainer|cartridge|element)\b/i, 'Filters'],
  [/\b(grease|oil|lubricant|lube)\b/i, 'Lubricants'],
  [/\b(bolt|screw|nut|washer|stud|rivet|anchor|cotter|dowel|key ?stock|set screw|cap screw|hex)\b/i, 'Fasteners'],
  [/\b(spring)\b/i, 'Springs'],
  [/\b(cable|wire|cord|connector|plug|receptacle|cord grip|conduit|transformer|capacitor|resistor)\b/i, 'Electrical'],
  [/\b(glove|glasses|ear ?plug|lockout|tagout|harness|first aid|respirator)\b/i, 'Safety'],
  [/\b(drill bit|wrench|socket|plier|screwdriver|tool|blade)\b/i, 'Tools'],
]

/** Best guess from the description, label text and decoded size; undefined if nothing fits. */
export function guessCategory(p: Pick<Part, 'description' | 'partNumber' | 'mfrPartNumber' | 'manufacturer' | 'altNumbers'> & { labelText?: string }): string | undefined {
  const size = decodePart({ ...p, altNumbers: p.altNumbers ?? '' })
  const sure: Partial<Record<string, string>> = { bearing: 'Bearings', belt: 'Belts & Sheaves', oring: 'Seals & O-rings', seal: 'Seals & O-rings', chain: 'Chains & Sprockets', sprocket: 'Chains & Sprockets' }
  if (size && sure[size.kind]) return sure[size.kind]
  const text = `${p.description} ${p.labelText ?? ''}`
  for (const [re, cat] of RULES) if (re.test(text)) return cat
  // A thread or fitting size alone says less than the words: used only when no word matched.
  if (size) return size.kind === 'motor' ? 'Motors' : size.kind === 'fitting' ? 'Fittings & Hose' : size.kind === 'thread' ? (/NPT|BSP|^G |^R /.test(size.code) ? 'Fittings & Hose' : 'Fasteners') : undefined
  return undefined
}

/** Defaults plus any the user has typed, sorted, no duplicates (case-insensitive). */
export function allCategories(used: (string | undefined)[]): string[] {
  const seen = new Map<string, string>()
  for (const c of [...DEFAULT_CATEGORIES, ...used]) if (c?.trim() && !seen.has(c.trim().toLowerCase())) seen.set(c.trim().toLowerCase(), c.trim())
  return [...seen.values()].sort((a, b) => (a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b)))
}
