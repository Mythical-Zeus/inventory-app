import { go } from '../lib/router'
import { Icon } from './Thumb'

export function TabBar({ active }: { active: 'parts' | 'count' | 'labels' | 'more' }) {
  return (
    <nav className="tabbar">
      <button className={active === 'parts' ? 'on' : ''} onClick={() => go('/', true)}>
        <Icon name="box" /> <span>Parts</span>
      </button>
      <button className={active === 'count' ? 'on' : ''} onClick={() => go('/count', true)}>
        <Icon name="check" /> <span>Count</span>
      </button>
      <button className={active === 'labels' ? 'on' : ''} onClick={() => go('/labels', true)}>
        <Icon name="qr" /> <span>Labels</span>
      </button>
      <button className={active === 'more' ? 'on' : ''} onClick={() => go('/more', true)}>
        <Icon name="more" /> <span>More</span>
      </button>
    </nav>
  )
}
