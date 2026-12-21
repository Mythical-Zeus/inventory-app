import { useMemo, useState } from 'react'
import { askDocs } from '../lib/askDocs'
import { type PartDoc } from '../lib/db'
import { readDocText } from '../lib/partDocs'
import { toast } from '../lib/toast'
import { Icon } from './Thumb'

/** A question box over the part's own files: shows the lines that best match, with the file and page. */
export function AskDocs({ docs }: { docs: PartDoc[] }) {
  const files = docs.filter((d) => !d.type.startsWith('audio/'))
  const [q, setQ] = useState('')
  const [asked, setAsked] = useState('')
  const [busy, setBusy] = useState('')
  const old = files.filter((d) => d.text === undefined)
  const answers = useMemo(() => (asked ? askDocs(files.filter((d) => d.text).map((d) => ({ name: d.name, text: d.text! })), asked) : []), [asked, docs]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!files.length) return null
  const readOld = async () => {
    let missed = 0
    for (const [i, d] of old.entries()) {
      setBusy(`Reading ${d.name} (${i + 1} of ${old.length})…`)
      if (!(await readDocText(d.id!).catch(() => false))) missed++ // left unread: the button stays
    }
    setBusy('')
    if (missed) toast(`Couldn’t read ${missed} file${missed === 1 ? '' : 's'}. The reader needs a connection the first time: try again when you have signal.`, undefined, 7000)
  }
  return (
    <div className="ask-docs">
      <form className="ask-form" onSubmit={(e) => { e.preventDefault(); setAsked(q.trim()) }}>
        <input className="input" type="search" enterKeyHint="search" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setAsked('') }}
          placeholder="Ask the datasheets, e.g. max pressure" aria-label="Ask the datasheets" />
        <button className="btn" type="submit" disabled={!q.trim()} aria-label="Find in the datasheets"><Icon name="search" size={18} /></button>
      </form>
      {old.length > 0 && (
        <button className="link small" disabled={!!busy} onClick={readOld}>
          {busy || `${old.length} file${old.length === 1 ? '' : 's'} not read yet — read ${old.length === 1 ? 'it' : 'them'} now`}
        </button>
      )}
      {asked && (
        answers.length ? (
          <ol className="ask-answers" aria-label="Best matches">
            {answers.map((a, i) => (
              <li key={i}>
                <span className="ask-line">{a.line}{a.next && <span className="muted"> → {a.next}</span>}</span>
                <span className="muted small block">{a.doc} · page {a.page}</span>
              </li>
            ))}
          </ol>
        ) : <p className="muted small">No line mentions that. Try another word (the datasheet may say “psi” or “bar”).</p>
      )}
    </div>
  )
}
