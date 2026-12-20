import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, type Part } from '../lib/db'
import { go } from '../lib/router'
import { cageName, useSettings } from '../lib/settings'
import { linkStandIns, standInsOf, unlinkStandIn } from '../lib/standins'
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

/** Out of stock: a card pointing to the stand-in that has some (the first with the most). */
export function StandInBanner({ part }: { part: Part }) {
  const settings = useSettings()
  const list = useStandIns(part)
  if (part.quantity > 0 || !list) return null
  const have = list.filter((p) => p.quantity > 0 && !p.obsolete).sort((a, b) => b.quantity - a.quantity)
  if (!have.length) return null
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
      {picking && <PartPicker already={new Set([part.id, ...list.map((p) => p.id)])} alreadyText="Already linked" title="Can use instead" verb="Link" onDone={add} onClose={() => setPicking(false)} />}
    </div>
  )
}
