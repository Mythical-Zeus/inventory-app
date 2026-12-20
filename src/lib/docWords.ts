/** Distinct words from text, for search: lower case, 2+ characters, numbers kept ("6205", "40mm", "2rs"). */
export function wordsOf(text: string): string[] {
  const out = new Set<string>()
  for (const w of text.toLowerCase().split(/[^a-z0-9.\-/°]+/)) {
    const t = w.replace(/^[.\-/]+|[.\-/]+$/g, '')
    if (t.length >= 2 && t.length <= 40) out.add(t)
  }
  return [...out]
}
