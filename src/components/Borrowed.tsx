import { type Part } from '../lib/db'
import { LONG_DAYS, settle } from '../lib/borrow'
import { restoreSnapshot, snapshot } from '../lib/db'
import { toast } from '../lib/toast'

const days = (t: number) => Math.floor((Date.now() - t) / 86_400_000)
const ago = (t: number) => { const d = days(t); return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago` }

/** Who has some of this part, with Back (on the shelf again) and Used. */
export function BorrowedBanner({ part }: { part: Part }) {
  if (!part.borrowed?.length) return null
  const act = async (b: NonNullable<Part['borrowed']>[number], back: boolean) => {
    const snap = await snapshot([part.id])
    if (!(await settle(part.id, b, back))) return
    toast(back ? `${b.qty} back on the shelf from ${b.who}` : `Used by ${b.who}`, { label: 'Undo', run: () => restoreSnapshot(snap) }, 7000)
  }
  return (
    <div className="card borrowed-card" role="region" aria-label="Lent out">
      {part.borrowed.map((b) => (
        <div key={`${b.at}|${b.who}`} className={`borrowed-row ${days(b.at) >= LONG_DAYS ? 'long' : ''}`}>
          <div className="row-main"><strong>{b.qty} with {b.who}</strong><span className="muted small block">Taken {ago(b.at)}</span></div>
          <button className="btn small" onClick={() => act(b, true)} aria-label={`${b.who} brought it back`}>Back</button>
          <button className="btn small" onClick={() => act(b, false)} aria-label={`${b.who} used it`}>Used</button>
        </div>
      ))}
    </div>
  )
}
