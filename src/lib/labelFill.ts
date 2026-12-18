import { BRANDS, STRICT_BRANDS } from './brands'

export interface Barcode { format: string; value: string }

export interface FillResult {
  manufacturer?: string
  /** Best first. `why` says where it came from, shown in the review sheet. */
  numbers: { value: string; why: string; score: number }[]
  description?: string
  upc?: string
  lines: string[]
}

const KEYWORDS = [
  'BALL BEARING', 'ROLLER BEARING', 'PILLOW BLOCK', 'FLANGE BEARING', 'BEARING', 'MOTOR', 'GEARMOTOR', 'GEARBOX', 'REDUCER', 'V-BELT', 'TIMING BELT', 'BELT',
  'SHEAVE', 'PULLEY', 'SPROCKET', 'ROLLER CHAIN', 'CHAIN', 'COUPLING', 'SPIDER', 'BUSHING', 'SEAL', 'O-RING', 'GASKET', 'PACKING',
  'SOLENOID VALVE', 'BALL VALVE', 'CHECK VALVE', 'GATE VALVE', 'BUTTERFLY VALVE', 'NEEDLE VALVE', 'RELIEF VALVE', 'REGULATOR', 'VALVE',
  'CYLINDER', 'ACTUATOR', 'FITTING', 'HOSE', 'FILTER ELEMENT', 'FILTER', 'STRAINER', 'PUMP', 'IMPELLER', 'MECHANICAL SEAL',
  'PROXIMITY SENSOR', 'PHOTOELECTRIC SENSOR', 'PRESSURE TRANSMITTER', 'TRANSMITTER', 'SENSOR', 'SWITCH', 'LIMIT SWITCH', 'PRESSURE GAUGE', 'GAUGE',
  'THERMOCOUPLE', 'RTD', 'HEATER', 'CONTACTOR', 'OVERLOAD RELAY', 'RELAY', 'CIRCUIT BREAKER', 'BREAKER', 'FUSE', 'TRANSFORMER',
  'POWER SUPPLY', 'VFD', 'DRIVE', 'INVERTER', 'CONTROLLER', 'MODULE', 'ENCODER', 'CABLE', 'CONNECTOR', 'TERMINAL', 'LAMP', 'FAN', 'BLOWER',
]

// Specs, as [unit shown, words a label uses for it, value pattern]. Nameplates print "HP 5" or "5 HP".
const NUM = String.raw`\d+(?:\.\d+)?(?:[-/]\d+(?:\.\d+)?)*`
const SPECS: [string, string, string][] = [
  ['HP', 'HP', NUM],
  ['kW', 'KW', NUM],
  ['V', 'V|VOLTS?|VAC|VDC', NUM],
  ['A', 'A|AMPS?|FLA', NUM],
  ['RPM', 'RPM', String.raw`\d{3,4}`],
  ['PH', 'PH|PHASE', '[13]'],
  ['Hz', 'HZ', '50|60|50/60'],
  ['PSI', 'PSI', NUM],
  ['GPM', 'GPM', NUM],
  ['mm', 'MM', NUM],
]
const UNIT_WORDS = new Set('HP KW V VOLT VOLTS VAC VDC A AMP AMPS FLA RPM PH PHASE HZ PSI GPM MM IN DC AC MA'.split(' '))
const STOP_WORDS = new Set([...UNIT_WORDS, ...'NO NR CAT MODEL TYPE ITEM REF PN P/N SPEC SER SERIAL SIZE QTY MAX MIN DATE LOT STYLE FRAME ENCL CODE INS DUTY SF'.split(' ')])

function specs(text: string): string[] {
  const out: string[] = []
  for (const [unit, words, val] of SPECS) {
    // "115V", "1HP": no space, no doubt.
    const attached = new RegExp(String.raw`(?<![\w.])(${val})(?:${words})(?![\w-])`, 'i')
    const labelFirst = new RegExp(String.raw`\b(?:${words})\s*[:.]?\s*(${val})(?![\d.A-Za-z])`, 'i')
    const valueFirst = new RegExp(String.raw`(?<![\w.])(${val})\s*(?:${words})(?![\w-])`, 'i')
    const m = attached.exec(text) ?? labelFirst.exec(text) ?? valueFirst.exec(text)
    if (m) out.push(`${m[1]} ${unit}`)
  }
  return out
}

// Text before a value that says what the value is.
const LABELLED = /\b(CAT(?:ALOG)?\.?\s*(?:NO|#|NUMBER)?|MODEL(?:\s*(?:NO|#|NUMBER))?|P\s*\/\s*N|PART\s*(?:NO|#|NUMBER)?|ITEM\s*(?:NO|#|NUMBER)?|TYPE|ART(?:ICLE)?\.?\s*(?:NO|#)?|ORDER\s*(?:NO|CODE|#)|MFG\.?\s*(?:PART)?\s*(?:NO|#)|REF(?:ERENCE)?\.?|SKU|STYLE)\s*[:.#]?\s*([A-Z0-9][A-Z0-9\-/.+]{2,24})/gi
const NOT_PART = /\b(S\s*\/\s*N|SER(?:IAL)?\.?(?:\s*(?:NO|#))?|LOT|BATCH|DATE|MFD|MFG\s*DATE|EXP|TEL|PHONE|FAX|PO\b|QTY|WWW|HTTP|MADE IN|PAT(?:ENT)?)\b/i

const isSpec = (t: string) => /^(HP|PH|KW|HZ|RPM|PSI|V|A)\d+(\.\d+)?$/i.test(t) || /^\d+(\.\d+)?(HZ|V|A|HP|KW|RPM|PSI|MM|IN|LBS?|KG|°?[CF]|%)$/i.test(t)
const isDate = (t: string) => /^(\d{1,2}[/.-]){2}\d{2,4}$|^(19|20)\d{2}[/.-]\d{1,2}$/.test(t)
const tidy = (t: string) => t.replace(/^[^A-Z0-9]+|[^A-Z0-9+)]+$/gi, '').toUpperCase()

/** Turns what the camera read on a label (and any barcodes) into suggested part fields. */
export function fillFromText(lines: string[], barcodes: Barcode[], knownBrands: string[] = []): FillResult {
  // OCR often reads "/" as [ ] or |: "14.2[7.1" -> "14.2/7.1"
  lines = lines.map((l) => l.replace(/(?<=[A-Za-z0-9])[[\]|](?=[A-Za-z0-9])/g, '/'))
  const text = lines.join('\n')
  const numbers = new Map<string, { value: string; why: string; score: number }>()
  const add = (raw: string, why: string, score: number) => {
    const v = tidy(raw)
    if (v.length < 3 || v.length > 25 || !/\d/.test(v) || isSpec(v) || isDate(v)) return
    const cur = numbers.get(v)
    if (!cur || cur.score < score) numbers.set(v, { value: v, why, score })
  }

  // 1. Barcodes: exact. Retail UPC/EAN are kept as a note, not a part number.
  let upc: string | undefined
  for (const b of barcodes) {
    const v = b.value.trim()
    if (/^(ean_13|ean_8|upc_a|upc_e|itf)$/.test(b.format) || /^\d{12,14}$/.test(v)) { upc ??= v; continue }
    const gs1 = parseGs1(v)
    if (gs1) {
      if (gs1['01']) upc ??= gs1['01']
      if (gs1['240']) add(gs1['240'], 'barcode', 130)
      continue
    }
    if (b.format !== 'qr_code' || !/^https?:/i.test(v)) add(v, 'barcode', 120)
  }

  // 2. Values printed after "CAT NO", "MODEL", "P/N"...
  for (const line of lines) {
    if (NOT_PART.test(line) && !/\b(CAT|MODEL|P\s*\/\s*N|PART)\b/i.test(line)) continue
    for (const m of line.matchAll(LABELLED)) {
      const label = m[1].toUpperCase()
      const strong = /^(CAT|MODEL|P\s*\/\s*N|PART|MFG)/.test(label)
      add(m[2], label.replace(/\s+/g, ' ').replace(/[.:]$/, ''), strong ? 100 : 80)
    }
  }

  // 3. Anything else that looks like a code: mixed letters and digits, or a long number.
  lines.forEach((line, li) => {
    if (NOT_PART.test(line)) return
    const toks = line.split(/\s+/).map(tidy).filter(Boolean)
    toks.forEach((t, i) => {
      const n = toks[i + 1]
      if (n && UNIT_WORDS.has(n)) return // "0-300 PSI", "460 V"
      if (STOP_WORDS.has(toks[i - 1] ?? '')) return // "HP 5", "FRAME 184T"; labelled part numbers were taken in step 2
      if (/[A-Z]/.test(t) && /\d/.test(t) && t.length >= 3) add(t, 'label text', 50 - li)
      else if (/^\d[\d-]{4,}$/.test(t)) add(t, 'label text', 35 - li)
      // Numbers split by a space: "6205 2RS", "PSP 104"
      if (n && !STOP_WORDS.has(t) && !STOP_WORDS.has(n) && t.length <= 5 && /\d/.test(n) && !isSpec(n) && !isSpec(t) && !(UNIT_WORDS.has(toks[i + 2] ?? '')))
        add(`${t}-${n}`, 'label text', 30 - li)
    })
  })

  // 4. Manufacturer: brands you've used before win over the built-in list.
  const manufacturer = findBrand(text, [...new Set([...knownBrands, ...BRANDS])])
  const brandKey = manufacturer?.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const ranked = [...numbers.values()]
    .filter((n) => n.value.replace(/[^A-Z0-9]/g, '') !== brandKey)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)

  return { manufacturer, numbers: ranked, description: describe(lines, manufacturer), upc, lines }
}

const esc = (n: string) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[-\s]+/g, '[-\\s]?')

function findBrand(text: string, brands: string[]): string | undefined {
  let best: { name: string; at: number; weak: boolean } | undefined
  for (const name of brands) {
    if (!name.trim()) continue
    const pat = esc(name)
    const weak = STRICT_BRANDS.has(name) || name.length <= 2
    // Weak names must appear exactly as written or in capitals; others match in any case.
    const re = weak ? new RegExp(`(?<![A-Za-z0-9])(?:${pat}|${esc(name.toUpperCase())})(?![A-Za-z0-9])`) : new RegExp(`(?<![A-Za-z0-9])${pat}(?![A-Za-z0-9])`, 'i')
    const hit = re.exec(text)
    if (!hit) continue
    const better = !best || (best.weak && !weak) || (best.weak === weak && (hit.index < best.at || (hit.index === best.at && name.length > best.name.length)))
    if (better) best = { name, at: hit.index, weak }
  }
  return best?.name
}

function describe(lines: string[], brand?: string): string | undefined {
  const upper = lines.map((l) => l.toUpperCase())
  const text = upper.join(' ')
  const kind = KEYWORDS.find((k) => new RegExp(`\\b${k.replace(/-/g, '-?')}S?\\b`).test(text))
  let name = ''
  if (kind) {
    // Use the label's own wording ("Deep groove ball bearing") when that line is short and plain.
    const b = brand?.toUpperCase()
    const i = upper.findIndex((l) => l.includes(kind.split(' ').pop()!) && !(b && l.includes(b)))
    const line = lines[i]?.trim() ?? ''
    const plain = line.length <= 40 && !/\d{3,}/.test(line) && /^[A-Za-z][A-Za-z\s\-/&]+$/.test(line)
    const words = plain ? line : kind
    name = words.charAt(0).toUpperCase() + words.slice(1).toLowerCase()
  }
  const sp = specs(lines.join('  '))
  if (!name && !sp.length) return undefined
  return [name, ...sp].filter(Boolean).join(', ')
}

/** GS1 barcodes (common on industrial boxes): "(01)00012345678905(240)ABC-123" or FNC1-separated. */
function parseGs1(v: string): Record<string, string> | undefined {
  const s = v.replace(/^\]([CdQe])\d/, '')
  if (/^\(\d{2,4}\)/.test(s)) {
    const out: Record<string, string> = {}
    for (const m of s.matchAll(/\((\d{2,4})\)([^(]*)/g)) out[m[1]] = m[2]
    return out
  }
  if (!s.includes('\x1d') && !/^01\d{14}/.test(s)) return undefined
  const fixed: Record<string, number> = { '00': 18, '01': 14, '02': 14, '11': 6, '13': 6, '15': 6, '17': 6 }
  const out: Record<string, string> = {}
  let i = 0
  while (i < s.length) {
    const ai = ['240', '241', '250', '21', '10', '30', '37', ...Object.keys(fixed)].find((a) => s.startsWith(a, i))
    if (!ai) break
    i += ai.length
    if (fixed[ai]) { out[ai] = s.slice(i, i + fixed[ai]); i += fixed[ai] }
    else { const end = s.indexOf('\x1d', i); out[ai] = s.slice(i, end < 0 ? undefined : end); i = end < 0 ? s.length : end + 1 }
  }
  return Object.keys(out).length ? out : undefined
}
