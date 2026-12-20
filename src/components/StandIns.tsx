import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, type Part } from '../lib/db'
import { go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { linkStandIns, standInsOf, suggestStandIns, unlinkStandIn, type StandInIdea } from '../lib/standins'
import { decodePart } from '../lib/sizes'
import { toast } from '../lib/toast'
import { PartPicker } from './Pickers'
import { Icon } from './Thumb'

function useStandIns(part: Part) {
  const key = (part.standIns ?? []).join(',')
  return useLiveQuery(async () => {
    if (!part.standIns?.length) return [] as Part[]
    const got = (await db.parts.bulkGet(part.standIns)).filter((p): p is Part => !!p)
    return standInsOf(part, new Map(got.map((p) => [p.id, p])))
  }, [part.id, key])
}

const where = (p: Part, s: ReturnType<typeof useSettings>) => `${p.quantity} ${p.uom} · ${cageName(s, p.cage)}${p.location ? ` · ${p.location}` : ''}`

function useIdeas(part: Part, on: boolean) {
  const key = (part.standIns ?? []).join(',')
  return useLiveQuery(async () => (on ? suggestStandIns(part, await db.parts.toArray(), decodePart) : []), [part.id, key, on, part.partNumber, part.description, part.mfrPartNumber, part.altNumbers])
}

const askedKey = 'inv.standinAsked'
const wasDismissed = (id: string) => (localStorage.getItem(askedKey) ?? '').split(',').includes(id)
const dismiss = (id: string) => localStorage.setItem(askedKey, [...(localStorage.getItem(askedKey) ?? '').split(',').filter(Boolean).slice(-300), id].join(','))

function IdeaList({ ideas, part, onLinked }: { ideas: StandInIdea[]; part: Part; onLinked?: () => void }) {
  const settings = useSettings()
  return (
    <ul className="standin-ideas">
      {ideas.map((i) => (
        <li key={i.part.id}>
          <button className="standin-go" onClick={() => go(`/part/${i.part.id}`)}>
            <strong>{i.part.partNumber || i.part.description}</strong>
            <span className={`small ${i.part.quantity > 0 ? 'muted' : 'off-text'}`}>{i.why} · {where(i.part, settings)}</span>
          </button>
          <button className="btn small" onClick={async () => { await linkStandIns(part.id, [i.part.id]); toast(`${i.part.partNumber || 'Part'} can now be used instead`, { label: 'Undo', run: () => { unlinkStandIn(part.id, i.part.id) } }, 6000); onLinked?.() }} aria-label={`Link ${i.part.partNumber || i.part.description} as can use instead`}>Link</button>
        </li>
      ))}
    </ul>
  )
}

/** Out of stock: a card pointing to the stand-in that has some (the first with the most). With none linked, asks. */
export function StandInBanner({ part }: { part: Part }) {
  const settings = useSettings()
  const list = useStandIns(part)
  // Per part: the same screen can move from one part to the next without starting over.
  const [notNow, setNotNow] = useState<string>()
  const asking = notNow !== part.id && !wasDismissed(part.id)
  const [picking, setPicking] = useState(false)
  const out = part.quantity <= 0 && !part.obsolete && !part.replacedBy
  const have = (list ?? []).filter((p) => p.quantity > 0 && !p.obsolete).sort((a, b) => b.quantity - a.quantity)
  const ideas = useIdeas(part, out && !!list && !have.length && asking)
  if (!out || !list) return null
  if (!have.length) {
    if (!asking || !ideas) return null
    return (
      <div className="card standin-ask" role="region" aria-label="None left">
        <div className="standin-ask-head"><Icon name="swap" size={20} /><strong>None left. Can another part be used instead?</strong></div>
        {ideas.length > 0 && <><div className="muted small">Might fit (check before using):</div><IdeaList ideas={ideas.slice(0, 3)} part={part} /></>}
        <div className="row-btns">
          <button className="btn" onClick={() => { dismiss(part.id); setNotNow(part.id) }}>Not now</button>
          <button className="btn" onClick={() => setPicking(true)}>Pick a part…</button>
        </div>
        {picking && <PartPicker already={new Set([part.id])} alreadyText="This part" title="Can use instead" verb="Link" onDone={async (ids) => { setPicking(false); const n = await linkStandIns(part.id, ids); if (n) toast(`${n} part${n === 1 ? '' : 's'} can now be used instead`) }} onClose={() => setPicking(false)} />}
      </div>
    )
  }
  const best = have[0]
  return (
    <button className="card replaced-card standin-card" onClick={() => go(`/part/${best.id}`)}>
      <Icon name="swap" size={22} />
      <span className="replaced-text">
        <span className="muted small">None left · use instead</span>
        <strong>{best.partNumber || best.description}</strong>
        <span className="small">{where(best, settings)}{have.length > 1 ? ` · ${have.length - 1} more below` : ''}</span>
      </span>
      <Icon name="chevron" />
    </button>
  )
}

/** "Can use instead": the list with quantities and shelves, plus add and remove. */
export function StandInControl({ part }: { part: Part }) {
  const settings = useSettings()
  const list = useStandIns(part) ?? []
  const [picking, setPicking] = useState(false)
  const [look, setLook] = useState(false)
  const ideas = useIdeas(part, look)
  const add = async (ids: string[]) => {
    setPicking(false)
    const n = await linkStandIns(part.id, ids)
    if (n) toast(`${n} part${n === 1 ? '' : 's'} can now be used instead`)
  }
  const remove = async (o: Part) => {
    await unlinkStandIn(part.id, o.id)
    toast(`Removed ${o.partNumber || 'part'}`, { label: 'Undo', run: () => { linkStandIns(part.id, [o.id]) } }, 6000)
  }
  return (
    <div className="standin-box" aria-label="Can use instead">
      <div className="label">Can use instead</div>
      {list.length > 0 && (
        <ul className="standin-list">
          {list.map((o) => (
            <li key={o.id}>
              <button className="standin-go" onClick={() => go(`/part/${o.id}`)}>
                <strong>{o.partNumber || o.description}</strong>
                <span className={`small ${o.quantity > 0 ? 'muted' : 'off-text'}`}>{where(o, settings)}{o.obsolete ? ' · obsolete' : ''}</span>
              </button>
              <button className="icon-btn small" onClick={() => remove(o)} aria-label={`Remove ${o.partNumber || o.description} from can use instead`}><Icon name="x" size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      <button className="link-btn" onClick={() => setPicking(true)}>{list.length ? 'Add another…' : 'Add a part that can be used instead…'}</button>
      {!look && <button className="link-btn" onClick={() => setLook(true)}>Find parts that might fit</button>}
      {look && ideas && (ideas.length ? <><div className="muted small">Might fit (same size or number; check before linking):</div><IdeaList ideas={ideas} part={part} /></> : <div className="muted small">No other part has the same size or number.</div>)}
      {picking && <PartPicker already={new Set([part.id, ...list.map((p) => p.id)])} alreadyText="Already linked" title="Can use instead" verb="Link" onDone={add} onClose={() => setPicking(false)} />}
    </div>
  )
}
