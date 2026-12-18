/**
 * Noun-first descriptions, the style CMMS systems (Maintenance Connection included) sort and search well:
 * NOUN, MODIFIER, size / attributes. e.g. "SKF 6205-2RS ball bearing" → "BEARING, BALL, 6205-2RS, 25MM ID X 52MM OD X 15MM W".
 */
import type { Part } from './db'
import { decodePart } from './sizes'

// Words that name the thing. Value: [noun, implied modifier].
const NOUNS: Record<string, [string, string?]> = {
  'O-RING': ['O-RING'], ORING: ['O-RING'], 'OIL SEAL': ['SEAL', 'OIL'], 'LIP SEAL': ['SEAL', 'LIP'], 'MECHANICAL SEAL': ['SEAL', 'MECHANICAL'], SEAL: ['SEAL'],
  BEARING: ['BEARING'], BRG: ['BEARING'], 'PILLOW BLOCK': ['BEARING', 'PILLOW BLOCK'], 'FLANGE BLOCK': ['BEARING', 'FLANGE'],
  'V-BELT': ['BELT', 'V'], VBELT: ['BELT', 'V'], BELT: ['BELT'], SHEAVE: ['SHEAVE'], PULLEY: ['PULLEY'], BUSHING: ['BUSHING'],
  SPROCKET: ['SPROCKET'], CHAIN: ['CHAIN'], COUPLING: ['COUPLING'], SPIDER: ['COUPLING', 'INSERT'],
  GEARMOTOR: ['MOTOR', 'GEAR'], MOTOR: ['MOTOR'], GEARBOX: ['GEARBOX'], REDUCER: ['REDUCER'], VFD: ['DRIVE', 'VARIABLE FREQUENCY'], DRIVE: ['DRIVE'],
  FUSE: ['FUSE'], BREAKER: ['BREAKER'], CONTACTOR: ['CONTACTOR'], RELAY: ['RELAY'], OVERLOAD: ['OVERLOAD'], STARTER: ['STARTER'], TIMER: ['TIMER'],
  SWITCH: ['SWITCH'], SENSOR: ['SENSOR'], PHOTOEYE: ['SENSOR', 'PHOTOELECTRIC'], ENCODER: ['ENCODER'],
  TRANSMITTER: ['TRANSMITTER'], TRANSDUCER: ['TRANSDUCER'], GAUGE: ['GAUGE'], THERMOCOUPLE: ['THERMOCOUPLE'], RTD: ['RTD'],
  LAMP: ['LAMP'], BULB: ['LAMP'], HEATER: ['HEATER'], 'POWER SUPPLY': ['POWER SUPPLY'], MODULE: ['MODULE'], TRANSFORMER: ['TRANSFORMER'], CAPACITOR: ['CAPACITOR'],
  VALVE: ['VALVE'], CYLINDER: ['CYLINDER'], REGULATOR: ['REGULATOR'], ACTUATOR: ['ACTUATOR'], SOLENOID: ['SOLENOID'],
  FILTER: ['FILTER'], ELEMENT: ['FILTER', 'ELEMENT'], STRAINER: ['STRAINER'],
  FITTING: ['FITTING'], ELBOW: ['FITTING', 'ELBOW'], TEE: ['FITTING', 'TEE'], NIPPLE: ['NIPPLE'], ADAPTER: ['ADAPTER'], COUPLER: ['COUPLER'], HOSE: ['HOSE'], TUBING: ['TUBING'],
  GASKET: ['GASKET'], IMPELLER: ['IMPELLER'], PUMP: ['PUMP'], DIAPHRAGM: ['DIAPHRAGM'],
  BOLT: ['BOLT'], SCREW: ['SCREW'], NUT: ['NUT'], WASHER: ['WASHER'], PIN: ['PIN'], KEY: ['KEY'], KEYSTOCK: ['KEY', 'STOCK'], SPRING: ['SPRING'],
  CABLE: ['CABLE'], CORDSET: ['CABLE', 'CORDSET'], CONNECTOR: ['CONNECTOR'], PLUG: ['PLUG'], RECEPTACLE: ['RECEPTACLE'],
  GREASE: ['GREASE'], OIL: ['OIL'], BLADE: ['BLADE'], BRUSH: ['BRUSH'], KIT: ['KIT'],
}
const MOD_SYNONYMS: Record<string, string> = { PROX: 'PROXIMITY', PHOTO: 'PHOTOELECTRIC', HYD: 'HYDRAULIC', PNEU: 'PNEUMATIC', SS: 'STAINLESS', 'S/S': 'STAINLESS' }
const STOP = new Set(['FOR', 'WITH', 'W/', 'AND', '&', 'OF', 'THE', 'A', 'AN', '-'])

const clean = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/(, )+/g, ', ').replace(/^, |, $/g, '').trim()

/** A noun-first description for this part, or undefined if no noun was recognised. */
export function standardize(p: Pick<Part, 'description' | 'manufacturer' | 'partNumber' | 'mfrPartNumber' | 'altNumbers'> & { category?: string }): string | undefined {
  const desc = p.description.trim()
  // Already in the standard form (NOUN, …, all caps): leave it.
  const first = desc.split(',')[0].trim()
  if (desc && desc === desc.toUpperCase() && desc.includes(',') && (NOUNS[first] || Object.values(NOUNS).some(([n]) => n === first))) return desc
  const brandWords = new Set(p.manufacturer.toUpperCase().split(/[\s,/]+/).filter((w) => w.length > 1))
  const sized = decodePart({ ...p, altNumbers: p.altNumbers ?? '' })
  // Threads, fittings and motor frames don't name the part (a bolt, an elbow, a pump motor): leave the noun to the words.
  const size = sized && ['bearing', 'belt', 'oring', 'chain', 'sprocket', 'seal'].includes(sized.kind) ? sized : undefined
  const words = desc.toUpperCase().replace(/,/g, ' , ').split(/\s+/).filter(Boolean)

  // Find the noun (two-word forms first).
  const nounAt = (i: number): [string, string?] | undefined => {
    const w = words[i]
    if (!w || /\d/.test(w)) return undefined
    return NOUNS[w] ?? NOUNS[w.replace(/S$/, '')] ?? NOUNS[w.replace(/ES$/, '')]
  }
  let at = -1, len = 1, noun = '', implied: string | undefined
  let leading: string | undefined
  for (let i = 0; i < words.length && at < 0; i++) {
    const two = words[i] + ' ' + (words[i + 1] ?? '')
    if (NOUNS[two]) { at = i; len = 2; [noun, implied] = NOUNS[two] }
    else if (nounAt(i)) { at = i; [noun, implied] = nounAt(i)! }
  }
  // "pump impeller", "motor starter": the last noun in a run is the thing, the first describes it.
  while (at >= 0 && len === 1 && nounAt(at + 1)) {
    leading = noun
    at++
    ;[noun, implied] = nounAt(at)!
  }
  if (size) { noun = size.noun; implied = size.modifier || implied }
  if (!noun) return undefined

  const drop = (w: string) => brandWords.has(w) || STOP.has(w) || w === ','
  let mods: string[] = []
  let before: string[] = []
  let after: string[] = []
  if (at >= 0) {
    // Plain words right before the noun are its modifier ("BALL bearing", "PROX sensor", "1/2 NPT BALL valve").
    let j = at - 1
    if (leading) j-- // the describing noun is already taken
    else if (j >= 0 && /^[A-Z][A-Z/-]*$/.test(words[j]) && !drop(words[j])) j--
    mods = leading ? (leading === noun ? [] : [leading]) : words.slice(j + 1, at).map((w) => MOD_SYNONYMS[w] ?? w)
    before = words.slice(0, j + 1).filter((w) => !drop(w))
    after = words.slice(at + len).filter((w) => !drop(w))
  } else {
    before = words.filter((w) => !drop(w))
  }
  if (size) { before = [...before, ...mods]; mods = [] }
  if (implied && !mods.includes(implied)) mods = [implied, ...mods.filter((m) => !implied!.split(/[ ,]+/).includes(m))]

  const used = new Set([noun, ...mods.flatMap((m) => m.split(/[ ,]+/))])
  before = before.filter((w) => !used.has(w))
  after = after.filter((w) => !used.has(w))
  const parts: string[] = [noun, mods.join(' ')]
  if (size) {
    const strip = new Set([size.code.toUpperCase(), ...size.code.toUpperCase().split(/[\s/]+/)])
    const rest = [...before, ...after].filter((w) => !strip.has(w) && !size.sizeText.includes(w) && !/^(BALL|BEARINGS?|BELTS?|V-?BELTS?|TIMING|O-?RINGS?|ORINGS?|DEEP|GROOVE|SEALED|SHIELDED|PILLOW|BLOCK|FLANGE|INSERT|SPHERICAL|ROLLER|TAPERED|CYLINDRICAL|ANGULAR|CONTACT|RIBBED|V|COGGED|NARROW|WEDGE|SYNCHRONOUS|CHAINS?|SPROCKETS?|OIL|SEALS?|LIP)$/.test(w) && !w.includes('"'))
    parts.push(size.kind === 'oring' || size.kind === 'seal' || size.kind === 'chain' ? size.sizeText : `${size.code.toUpperCase().replace(/\s+/g, '-')}, ${size.sizeText}`, rest.join(' '))
  } else {
    parts.push(before.join(' '), after.join(' '))
  }
  return clean(parts.filter(Boolean).join(', '))
}
