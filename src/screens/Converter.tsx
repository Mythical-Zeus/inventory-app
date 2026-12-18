import { useState } from 'react'
import { Icon } from '../components/Thumb'
import { back } from '../lib/router'
import { CATEGORIES, convert, fmt, parseAmount, toFraction } from '../lib/units'

const KEY = 'inv.conv'

export function Converter() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } })()
  const [catKey, setCatKey] = useState<string>(saved.cat ?? 'len')
  const [unit, setUnit] = useState<Record<string, string>>(saved.unit ?? {})
  const [value, setValue] = useState('')
  const cat = CATEGORIES.find((c) => c.key === catKey) ?? CATEGORIES[0]
  const from = unit[cat.key] ?? cat.units[0].key
  const v = parseAmount(value)

  const remember = (c: string, u: Record<string, string>) => localStorage.setItem(KEY, JSON.stringify({ cat: c, unit: u }))
  const pickCat = (c: string) => { setCatKey(c); setValue(''); remember(c, unit) }
  const pickUnit = (u: string) => { const n = { ...unit, [cat.key]: u }; setUnit(n); remember(cat.key, n) }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Converter</h1>
      </header>

      <div className="chips conv-cats">
        {CATEGORIES.map((c) => <button key={c.key} className={c.key === cat.key ? 'chip on' : 'chip'} onClick={() => pickCat(c.key)}>{c.label}</button>)}
      </div>

      <div className="card conv-in">
        <input
          type="text"
          inputMode="decimal"
          placeholder={cat.key === 'len' ? '0.375 or 3/8' : '0'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Value to convert"
          autoFocus
        />
        <div className="seg conv-units">
          {cat.units.map((u) => <button key={u.key} className={u.key === from ? 'on' : ''} onClick={() => pickUnit(u.key)}>{u.label}</button>)}
        </div>
      </div>

      <ul className="card conv-out">
        {cat.units.filter((u) => u.key !== from).map((u) => {
          const r = v === undefined ? undefined : convert(cat, from, u.key, v)
          const frac = r !== undefined && u.key === 'in' ? toFraction(r) : undefined
          return (
            <li key={u.key}>
              <span className="muted">{u.label}</span>
              <strong className="conv-val">{r === undefined ? '—' : fmt(r)}{frac && r !== undefined && frac !== fmt(r) && <span className="conv-frac"> ≈ {frac}″</span>}</strong>
            </li>
          )
        })}
        {from === 'in' && v !== undefined && toFraction(v) && <li><span className="muted">fraction</span><strong className="conv-val">{toFraction(v)}″</strong></li>}
      </ul>
    </div>
  )
}
