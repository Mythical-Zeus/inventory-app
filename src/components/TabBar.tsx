import { go } from '../lib/router'
import { driveDot, useSync } from '../lib/sync'
import { Icon } from './Thumb'

const TABS = [
  { key: 'home', to: '/', icon: 'home', label: 'Home' },
  { key: 'parts', to: '/parts', icon: 'box', label: 'Parts' },
  { key: 'count', to: '/count', icon: 'check', label: 'Count' },
  { key: 'equipment', to: '/equipment', icon: 'wrench', label: 'Equipment' },
] as const

export function TabBar({ active }: { active: 'home' | 'parts' | 'count' | 'equipment' | 'more' }) {
  const dot = driveDot(useSync())
  return (
    <nav className="tabbar">
      {TABS.map((t) => (
        <button key={t.key} className={active === t.key ? 'on' : ''} onClick={() => go(t.to, true)} aria-current={active === t.key ? 'page' : undefined}>
          <Icon name={t.icon} /> <span>{t.label}</span>
        </button>
      ))}
      <button className={active === 'more' ? 'on' : ''} onClick={() => go('/more', true)} aria-label={dot ? `More · ${dot.label}` : undefined}>
        <span className="tab-icon"><Icon name="more" />{dot && <i className={`tab-dot ${dot.tone}`} />}</span> <span>More</span>
      </button>
    </nav>
  )
}
