import { CAGES, db, tidyNum, type CountEntry, type CountRun, type Part } from './db'
import { pdfSafe } from './labels'
import type { Settings } from './settings'
import { cageName } from './settings'

export interface PackLine { pn: string; desc: string; location: string; expected: number; counted: number; diff: number; at: number }
export interface PackCage { cage: string; counts: number; parts: number; matched: number; net: number; lines: PackLine[] }

/** Years that have counts in them, newest first. */
export const packYears = (counts: Pick<CountEntry, 'at'>[]) => [...new Set(counts.map((c) => new Date(c.at).getFullYear()))].sort((a, b) => b - a)

/**
 * One year's counts, cage by cage: how many lines were counted, how many parts, how many matched, and every
 * line that didn't (in date order). The cage is the run's. A count whose part is gone still shows, marked deleted.
 */
export function packData(year: number, runs: Pick<CountRun, 'id' | 'cage'>[], counts: CountEntry[], parts: Pick<Part, 'id' | 'partNumber' | 'description'>[]): PackCage[] {
  const cageOf = new Map(runs.map((r) => [r.id, r.cage as string]))
  const byId = new Map(parts.map((p) => [p.id, p]))
  const out = new Map<string, PackCage & { ids: Set<string> }>()
  for (const c of [...counts].sort((a, b) => a.at - b.at)) {
    if (new Date(c.at).getFullYear() !== year) continue
    const cage = cageOf.get(c.runId)
    if (!cage) continue
    const g = out.get(cage) ?? { cage, counts: 0, parts: 0, matched: 0, net: 0, lines: [], ids: new Set<string>() }
    g.counts++
    g.ids.add(c.partId)
    if (c.counted === c.expected) g.matched++
    else {
      const p = byId.get(c.partId)
      g.net = tidyNum(g.net + c.counted - c.expected)
      g.lines.push({ pn: p ? p.partNumber || '(no part #)' : '(deleted)', desc: p?.description ?? 'Part no longer in the app', location: c.location, expected: c.expected, counted: c.counted, diff: tidyNum(c.counted - c.expected), at: c.at })
    }
    out.set(cage, g)
  }
  return CAGES.flatMap((k) => {
    const g = out.get(k)
    if (!g) return []
    const { ids, ...rest } = g
    return [{ ...rest, parts: ids.size }]
  })
}

const day = (t: number) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)

/** The year-end count pack: a page (or more) per cage with the differences and lines to sign. */
export async function countPackPdf(year: number, s: Settings): Promise<{ blob: Blob; cages: number; lines: number }> {
  const [{ jsPDF }, runs, counts, parts] = await Promise.all([import('jspdf'), db.runs.toArray(), db.counts.toArray(), db.parts.toArray()])
  const data = packData(year, runs, counts, parts)
  const doc = new jsPDF({ unit: 'in', format: 'letter', compress: true })
  doc.setProperties({ title: `Count pack ${year}` })
  const L = 0.6, R = 7.9, BOTTOM = 10.3
  // Columns: Part #, Description, Location, Expected, Counted, Diff, Date.
  const col = [L, L + 1.45, L + 3.85, L + 4.75, L + 5.35, L + 5.95, L + 6.45]
  let y = 0
  const text = (t: string, x: number, size = 9, bold = false, right = false, max?: number) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size)
    let v = pdfSafe(t)
    if (max) while (v.length > 1 && doc.getTextWidth(v) > max) v = v.slice(0, -2) + '.'
    doc.text(v, x, y, right ? { align: 'right' } : undefined)
  }
  const head = () => {
    y += 0.05
    for (const [i, h] of ['Part #', 'Description', 'Location', 'Expected', 'Counted', 'Diff', 'Date'].entries()) text(h, i >= 3 && i <= 5 ? col[i] + 0.5 : col[i], 8, true, i >= 3 && i <= 5)
    y += 0.06; doc.setLineWidth(0.01); doc.line(L, y, R, y); y += 0.18
  }
  if (!data.length) {
    y = 1; text(`No counts in ${year}.`, L, 14, true)
  }
  data.forEach((g, gi) => {
    if (gi > 0) doc.addPage()
    y = 0.8
    text(`${cageName(s, g.cage as never)} - count pack ${year}`, L, 16, true); y += 0.3
    text(`${g.counts.toLocaleString()} line${g.counts === 1 ? '' : 's'} counted, ${g.parts.toLocaleString()} part${g.parts === 1 ? '' : 's'}. ${g.matched.toLocaleString()} matched, ${g.lines.length.toLocaleString()} different (net ${signed(g.net)}). Printed ${day(Date.now())}.`, L, 10); y += 0.3
    if (g.lines.length) {
      head()
      for (const l of g.lines) {
        if (y > BOTTOM - 0.2) { doc.addPage(); y = 0.7; text(`${cageName(s, g.cage as never)} - count pack ${year} (continued)`, L, 10, true); y += 0.25; head() }
        text(l.pn, col[0], 9, false, false, 1.35)
        text(l.desc, col[1], 9, false, false, 2.3)
        text(l.location, col[2], 9, false, false, 0.85)
        text(String(l.expected), col[3] + 0.5, 9, false, true)
        text(String(l.counted), col[4] + 0.5, 9, false, true)
        text(signed(l.diff), col[5] + 0.5, 9, true, true)
        text(day(l.at), col[6], 8)
        y += 0.22
      }
    } else { text('Every counted line matched.', L, 11); y += 0.3 }
    // Sign-off lines, kept together at the foot of the cage's last page.
    if (y > BOTTOM - 1.3) { doc.addPage(); y = 0.8 }
    y = Math.max(y + 0.4, BOTTOM - 1.1)
    for (const who of ['Counted by', 'Reviewed by']) {
      text(who, L, 10); doc.line(L + 1.0, y, L + 4.2, y)
      text('Date', L + 4.5, 10); doc.line(L + 4.95, y, R, y)
      y += 0.5
    }
  })
  return { blob: doc.output('blob'), cages: data.length, lines: data.reduce((n, g) => n + g.lines.length, 0) }
}
