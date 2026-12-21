/** "Ask the datasheets": finds the lines of a part's files that best match a question. No AI, no network: words in common. */

const STOP = new Set('a an and are as at be by can do does for from has have how i if in is it its me my of on or our than that the their this to was what when where which who why will with you your much many max min maximum minimum'.split(' '))

/** Lowercase terms worth matching: words of 2+ letters (not filler) and numbers. */
export function terms(q: string): string[] {
  const out = (q.toLowerCase().match(/[a-z0-9]+(?:[.,/][0-9]+)?/g) ?? []).filter((t) => (/\d/.test(t) || t.length >= 2) && !STOP.has(t))
  return [...new Set(out)]
}

/** Singular and plural, and -ing / -ed forms, down to one spelling: speed(s), grease(s), rating(s), sealed. */
export function stem(w: string): string {
  if (w.length < 4 || /\d/.test(w)) return w
  let s = /ss$/.test(w) ? w : w.replace(/ies$/, 'y').replace(/(x|ch|sh|ss)es$/, '$1').replace(/s$/, '')
  const cut = s.replace(/(ing|ed)$/, '')
  if (cut !== s && cut.length >= 4) s = cut
  return s.length > 4 ? s.replace(/e$/, '') : s
}

export interface Answer { doc: string; page: number; line: string; next?: string; score: number }

/** The best lines across files, best first. A line scores for each question term it holds (rarer terms count more);
 *  a line with a number in it gets a small lift, since most questions are after a value. */
export function askDocs(docs: { name: string; text: string }[], q: string, max = 5): Answer[] {
  const want = terms(q).map(stem)
  if (!want.length) return []
  const lines: { doc: string; page: number; line: string; next?: string; words: Set<string> }[] = []
  for (const d of docs) {
    d.text.split('\f').forEach((page, pi) => {
      const ls = page.split('\n').map((l) => l.trim()).filter(Boolean)
      ls.forEach((line, li) => lines.push({ doc: d.name, page: pi + 1, line, next: ls[li + 1], words: new Set(terms(line).map(stem)) }))
    })
  }
  // How many lines hold each term: a term on every line (the part's own name) says little.
  const df = new Map(want.map((w) => [w, 0]))
  for (const l of lines) for (const w of want) if (l.words.has(w)) df.set(w, df.get(w)! + 1)
  const weight = (w: string) => Math.log(1 + lines.length / (1 + df.get(w)!))
  const scored: Answer[] = []
  for (const l of lines) {
    let s = 0
    let hits = 0
    for (const w of want) if (l.words.has(w)) { s += weight(w); hits++ }
    if (!hits) continue
    if (/\d/.test(l.line)) s *= 1.15
    // Short headers with no number ("Torque") often have the value on the next line: count that line's terms at half.
    const header = l.line.length < 30 && !/\d/.test(l.line)
    if (l.next && header) for (const w of want) if (!l.words.has(w) && terms(l.next).map(stem).includes(w)) s += weight(w) / 2
    scored.push({ doc: l.doc, page: l.page, line: l.line, next: header ? l.next : undefined, score: Math.round(s * 100) / 100 })
  }
  scored.sort((a, b) => b.score - a.score)
  // One answer per line text (a header repeated on every page shows once, unless a different value follows it).
  const seen = new Set<string>()
  return scored.filter((a) => !seen.has(`${a.line}\n${a.next ?? ''}`) && seen.add(`${a.line}\n${a.next ?? ''}`)).slice(0, max)
}

const MAX_TEXT = 300_000 // characters of page text kept per file

/** Pages of lines joined for storage: lines by \n, pages by \f, cut at a page or line end under the cap. */
export function packText(pages: string[][]): string {
  let out = ''
  for (const p of pages) {
    const page = p.map((l) => l.trim()).filter(Boolean).join('\n')
    const next = out ? `${out}\f${page}` : page
    if (next.length > MAX_TEXT) {
      const room = out ? MAX_TEXT - out.length - 1 : MAX_TEXT
      const cut = page.slice(0, Math.max(0, page.lastIndexOf('\n', room)))
      if (cut) out = out ? `${out}\f${cut}` : cut
      break
    }
    out = next
  }
  return out
}

