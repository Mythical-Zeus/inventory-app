/** Hands-free counting: turns what was said into a number or a command. */

export type Heard =
  | { kind: 'num'; n: number }
  | { kind: 'same' }
  | { kind: 'skip' }
  | { kind: 'undo' }
  | { kind: 'next' }
  | { kind: 'stop' }

const ONES: Record<string, number> = {
  zero: 0, oh: 0, none: 0, nothing: 0, no: 0, nil: 0,
  one: 1, won: 1, a: 1, an: 1, two: 2, to: 2, too: 2, three: 3, tree: 3, four: 4, for: 4, fore: 4,
  five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }

const COMMANDS: [RegExp, Heard][] = [
  [/^(same|yes|yeah|yep|ok|okay|correct|right|good|matches|match|confirm(ed)?|that's right|check)$/, { kind: 'same' }],
  [/^(skip|pass|later|skip it)$/, { kind: 'skip' }],
  [/^(undo|back|go back|oops|wrong|redo)$/, { kind: 'undo' }],
  [/^(next|next shelf|next location|done|finished)$/, { kind: 'next' }],
  [/^(stop|stop listening|quit|cancel|pause)$/, { kind: 'stop' }],
]

/** Parses spoken words to a number: "12", "twelve", "one hundred five", "a dozen", "two point five". */
export function spokenNumber(text: string): number | undefined {
  const t = text.toLowerCase().replace(/,/g, '').replace(/-/g, ' ').trim()
  const digits = /^(\d+(?:\.\d+)?)\b/.exec(t)
  if (digits) {
    const n = Number(digits[1])
    return Number.isFinite(n) ? n : undefined
  }
  const words = t.split(/\s+/).filter((w) => w && w !== 'and')
  if (!words.length) return undefined
  let total = 0
  let cur = 0
  let seen = false
  let frac = ''
  let inFrac = false
  for (const w of words) {
    if (inFrac) {
      if (w in ONES && ONES[w] < 10) { frac += ONES[w]; continue }
      return undefined
    }
    if (w === 'point' || w === 'dot') { inFrac = true; continue }
    if (w === 'half' && seen) { cur += 0.5; continue }
    if (w in ONES) {
      // "a dozen" = 12, not 1 × 12
      if (w === 'a' || w === 'an') { if (!seen) { cur = 1; seen = true } continue }
      if (w === 'dozen') { cur = (cur || 1) * 12; seen = true; continue }
      cur += ONES[w]
      seen = true
    } else if (w in TENS) {
      cur += TENS[w]
      seen = true
    } else if (w === 'hundred') {
      cur = (cur || 1) * 100
      seen = true
    } else if (w === 'thousand') {
      total += (cur || 1) * 1000
      cur = 0
      seen = true
    } else if (/^\d+$/.test(w)) {
      cur += Number(w)
      seen = true
    } else {
      return undefined
    }
  }
  if (!seen) return undefined
  const n = total + cur
  return frac ? Number(`${Math.trunc(n)}.${frac}`) : n
}

/** One recognition result (Android gives a few guesses) → what to do. */
export function heard(alternatives: string[]): Heard | undefined {
  for (const raw of alternatives) {
    const t = raw.toLowerCase().replace(/[.!?]/g, '').trim()
      .replace(/^(i (have|got|count(ed)?)|there (are|is)|count|we have|got|it's|its)\s+/, '')
      .replace(/\s+(of them|each|pieces?|pcs|ea|units?|boxes|box|rolls?|feet|ft)$/, '')
    for (const [re, h] of COMMANDS) if (re.test(t)) return h
    const n = spokenNumber(t)
    if (n !== undefined && n >= 0) return { kind: 'num', n }
  }
  return undefined
}

interface Rec {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

function ctor(): (new () => Rec) | undefined {
  const w = window as unknown as Record<string, unknown>
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => Rec) | undefined
}

export const voiceSupported = () => !!ctor()

/**
 * Listens until stopped, handing each finished phrase to onPhrase. Android's recognizer stops after
 * a pause, so it restarts itself. Returns a stop function.
 */
export function listen(
  onPhrase: (alternatives: string[]) => void,
  onState: (s: 'listening' | 'stopped' | 'denied' | 'error') => void,
): () => void {
  const C = ctor()
  if (!C) { onState('error'); return () => {} }
  let active = true
  let rec: Rec | undefined
  let fails = 0
  const begin = () => {
    if (!active) return
    rec = new C()
    rec.lang = navigator.language || 'en-US'
    rec.continuous = true
    rec.interimResults = false
    rec.maxAlternatives = 4
    rec.onresult = (e) => {
      fails = 0
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (!r.isFinal) continue
        const alts = Array.from(r, (a) => a.transcript)
        // The phone's own voice (reading a part out) must not be taken as a count.
        if (isEcho(alts)) continue
        onPhrase(alts)
      }
    }
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { active = false; onState('denied') }
      else if (e.error !== 'no-speech' && e.error !== 'aborted') fails++
    }
    rec.onend = () => {
      if (active && fails < 5) setTimeout(begin, 150)
      else if (active) { active = false; onState('error') }
      else onState('stopped')
    }
    try { rec.start(); onState('listening') } catch { active = false; onState('error') }
  }
  begin()
  return () => { active = false; try { rec?.abort() } catch { /* already stopped */ } }
}

// --- Reading parts aloud while counting by voice ---

let quietUntil = 0
let lastSaid = { at: 0, numbers: new Set<number>() }
let dropped: number | undefined

/** Heard while (or just after) the phone was speaking, or a number the phone itself just said: an echo, ignored.
 *  A count can be the same as a number in the part read out ("6205-2RS", then "2"): said a second time, it counts. */
export function isEcho(alternatives: string[], now = Date.now()): boolean {
  if (now < quietUntil) return true
  const h = heard(alternatives)
  if (now - lastSaid.at > 2500 || h?.kind !== 'num' || !lastSaid.numbers.has(h.n)) { dropped = undefined; return false }
  if (dropped === h.n) { dropped = undefined; return false }
  dropped = h.n
  return true
}

/** What the phone just said, and when it finished: its numbers are not taken as counts for a moment. */
export function noteSaid(text: string, endedAt: number): void {
  const numbers = new Set<number>()
  for (const m of text.matchAll(/\d+(?:\.\d+)?/g)) numbers.add(Number(m[0]))
  lastSaid = { at: endedAt, numbers }
  dropped = undefined
}

/** A Part # as read out: short ones whole; a long one by its end ("ending 2RSH"), which is what tells it apart on a
 *  label and keeps the prompt short (fewer numbers said, fewer echoes). */
export function spokenPn(pn: string): string {
  const t = pn.trim()
  if (t.replace(/[^A-Za-z0-9]/g, '').length <= 8) return t
  // The last 4 letters or digits, with any separator between them ("S-XYZ").
  let tail = '', n = 0
  for (let i = t.length - 1; i >= 0 && n < 4; i--) { if (/[A-Za-z0-9]/.test(t[i])) n++; if (n || /[A-Za-z0-9]/.test(t[i])) tail = t[i] + tail }
  return `ending ${tail}`
}

export const speechSupported = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'

/** Says a short prompt ("Bearing, ball. Shelf C-02."). Listening ignores what is heard until it ends. */
export function speak(text: string): void {
  if (!speechSupported() || !text.trim()) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = navigator.language || 'en-US'
  u.rate = 1.05
  // Until it ends (or a fair guess at how long it takes, if the end is never reported).
  quietUntil = Date.now() + 600 + text.length * 70
  noteSaid(text, quietUntil)
  u.onend = () => { quietUntil = Date.now() + 350; lastSaid = { ...lastSaid, at: Date.now() } }
  u.onerror = () => { quietUntil = Date.now() }
  speechSynthesis.speak(u)
}
export const stopSpeaking = () => { if (speechSupported()) speechSynthesis.cancel(); quietUntil = 0 }

/** Listens for one phrase (for search). Shows words as they come; ends after a pause. Returns a cancel function. */
export function listenOnce(
  onText: (alternatives: string[], final: boolean) => void,
  onState: (s: 'listening' | 'stopped' | 'denied' | 'error') => void,
): () => void {
  const C = ctor()
  if (!C) { onState('error'); return () => {} }
  const rec = new C()
  rec.lang = navigator.language || 'en-US'
  rec.continuous = false
  rec.interimResults = true
  rec.maxAlternatives = 4
  let done = false
  rec.onresult = (e) => {
    const r = e.results[e.results.length - 1]
    if (!r) return
    onText(Array.from(r, (a) => a.transcript), r.isFinal)
    if (r.isFinal) done = true
  }
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') onState('denied')
    else if (e.error !== 'no-speech' && e.error !== 'aborted') onState('error')
  }
  rec.onend = () => { onState('stopped'); if (!done) onText([], true) }
  try { rec.start(); onState('listening') } catch { onState('error') }
  return () => { try { rec.abort() } catch { /* already stopped */ } }
}

const FRACTIONS: [RegExp, string][] = [
  [/\b(one |a )?half\b/g, '1/2'], [/\b(one |a )?quarter\b/g, '1/4'], [/\bthree quarters?\b/g, '3/4'],
  [/\b(one |an )?eighths?\b/g, '1/8'], [/\bthree eighths?\b/g, '3/8'], [/\bfive eighths?\b/g, '5/8'], [/\bseven eighths?\b/g, '7/8'],
  [/\bone sixteenths?\b/g, '1/16'], [/\bthree sixteenths?\b/g, '3/16'], [/\bfive sixteenths?\b/g, '5/16'], [/\bseven sixteenths?\b/g, '7/16'], [/\bnine sixteenths?\b/g, '9/16'],
]
const DIGIT_WORDS: Record<string, string> = { zero: '0', oh: '0', o: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' }
const FILLER = /\b(find|search( for)?|look( for| up)?|show( me)?|i need|do we have|where( is| are)?|the|a|an|some|part number|part|number|please|inches|inch|in stock)\b/g

/** Turns a spoken search into search text: "half inch NPT elbow" → "1/2 npt elbow", "six two oh five" → "6205". */
export function spokenQuery(said: string): string {
  let t = ` ${said.toLowerCase().replace(/[,?!.]/g, ' ')} `
  t = t.replace(/\b(\d+|one|two|three|four|five|six|seven|eight|nine) and (a|one) (half|quarter)\b/g, (_m, n: string, _a, f: string) => `${DIGIT_WORDS[n] ?? n}-${f === 'half' ? '1/2' : '1/4'}`)
  t = t.replace(/\b(\d+|one|two|three|four|five|six|seven|eight|nine) and three quarters?\b/g, (_m, n: string) => `${DIGIT_WORDS[n] ?? n}-3/4`)
  // Fractions before fillers ("three eighths" must not lose "a"/"one").
  for (const [re, f] of FRACTIONS.filter(([, f]) => f.split('/')[0] !== '1')) t = t.replace(re, f)
  for (const [re, f] of FRACTIONS.filter(([, f]) => f.split('/')[0] === '1')) t = t.replace(re, f)
  t = t.replace(/(\d) and (\d\/\d+)/g, '$1-$2').replace(/(\d) (\d\/\d+)/g, '$1-$2')
  t = t.replace(/\b(dash|minus)\s+/g, '-').replace(/\b(by|times)\b/g, 'x').replace(/\bmetric\s+(\d)/g, 'm$1').replace(/\bm (\d)/g, 'm$1')
  // "A 42", "B 56": a letter then a number is one part number (not "a 10 inch …", not "6 x 20").
  // "a" only with 2–3 digits (A-belts), so "a 6205 bearing" stays a bearing.
  const UNIT_NEXT = '(?! ?(inch|inches|in|mm|millimet\\w*|ft|foot|feet|long)\\b)'
  t = t.replace(new RegExp(`\\b([b-hj-wyz]) (\\d{2,})(?![\\d/.])${UNIT_NEXT}`, 'g'), '$1$2')
  t = t.replace(new RegExp(`\\b(a) (\\d{2,3})(?![\\d/.])${UNIT_NEXT}`, 'g'), '$1$2')
  t = t.replace(FILLER, ' ')
  // Runs of spoken single digits become one number.
  const words = t.split(/\s+/).filter(Boolean)
  const out: string[] = []
  for (const w of words) {
    const d = DIGIT_WORDS[w]
    const prev = out[out.length - 1]
    if (d !== undefined && prev !== undefined && /^\d+$/.test(prev) && prev.length < 12 && (words.indexOf(w) > 0)) out[out.length - 1] = prev + d
    else out.push(d ?? w)
  }
  // Plurals: descriptions say BOLT, WASHER, BEARING.
  return out.map((w) => (/^[a-z]{4,}s$/.test(w) && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w)).join(' ').trim()
}
