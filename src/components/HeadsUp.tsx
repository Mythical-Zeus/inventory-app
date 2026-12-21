import { useLiveQuery } from 'dexie-react-hooks'
import { type Part } from '../lib/db'
import { headsUpFacts, headsUpLines } from '../lib/headsup'
import { go } from '../lib/router'

/** A short heads-up on the part page: open to-dos, a long loan, a count that was off, a part nobody touches. */
export function HeadsUp({ part }: { part: Part }) {
  const facts = useLiveQuery(() => headsUpFacts(part), [part])
  if (!facts) return null
  const lines = headsUpLines(part, facts)
  if (!lines.length) return null
  return (
    <ul className="card heads-up" role="region" aria-label="Heads-up">
      {lines.map((l, i) => (
        <li key={i} className={l.tone}>
          {l.to ? <button className="link" onClick={() => go(l.to!)}>{l.text}</button> : l.text}
        </li>
      ))}
    </ul>
  )
}
