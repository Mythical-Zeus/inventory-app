/** RFC 4180 CSV. Handles quotes, commas and line breaks inside fields, CRLF/LF, and a UTF-8 BOM. */
export function parseCsv(text: string): string[][] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ }
        else quoted = false
      } else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += ch
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  // Drop fully blank lines (Excel often leaves some at the end).
  return rows.filter((r) => r.some((c) => c.trim() !== '')).map((r) => r.map(unguard))
}

/**
 * Spreadsheet safety: Excel runs a cell starting with = or @ as a formula, so such text goes out as '=… (Excel shows
 * it as text). parseCsv takes the ' off again, so files round-trip (and Drive sync sees the same value).
 * + and - are left alone: part numbers and sizes often start with them (-8 JIC).
 */
const FORMULA = /^'*[=@]/ // (a value that already starts '= gets one more ', so it comes back exactly)
const unguard = (c: string) => (/^'+[=@]/.test(c) ? c.slice(1) : c)

function cell(v: string | number): string {
  const s = typeof v === 'string' && FORMULA.test(v) ? "'" + v : String(v)
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** With a BOM so Excel opens it as UTF-8. */
export function toCsv(rows: (string | number)[][]): string {
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}
