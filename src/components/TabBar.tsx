import { go } from '../lib/router'
import { driveDot, useSync } from '../lib/sync'
import { Icon } from './Thumb'

export function TabBar({ active }: { active: 'parts' | 'count' | 'equipment' | 'more' }) {
  const dot = driveDot(useSync())
  return (
    <nav className="tabbar">
      <button className={active === 'parts' ? 'on' : ''} onClick={() => go('/', true)}>
        <Icon name="box" /> <span>Parts</span>
      </button>
      <button className={active === 'count' ? 'on' : ''} onClick={() => go('/count', true)}>
        <Icon name="check" /> <span>Count</span>
      </button>
      <button className={active === 'equipment' ? 'on' : ''} onClick={() => go('/equipment', true)}>
        <Icon name="wrench" /> <span>Equipment</span>
      </button>
      <button className={active === 'more' ? 'on' : ''} onClick={() => go('/more', true)} aria-label={dot ? `More · ${dot.label}` : undefined}>
        <span className="tab-icon"><Icon name="more" />{dot && <i className={`tab-dot ${dot.tone}`} />}</span> <span>More</span>
      </button>
    </nav>
  )
}
