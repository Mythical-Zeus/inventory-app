import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Icon } from '../components/Thumb'
import { CAGES, db, requestPersistentStorage, type Cage } from '../lib/db'
import { shareOrDownload } from '../lib/files'
import { DEFAULT_SUPPLIERS } from '../lib/suppliers'
import { buildAlignmentPdf } from '../lib/labels'
import { back, go } from '../lib/router'
import { ACCENTS, cageName, shownTheme, updateSettings, useSettings } from '../lib/settings'
import { disableLock, enableLock, lockSupported } from '../lib/lock'
import { toast } from '../lib/toast'
import { spaceByKind, type SpaceUse } from '../lib/space'

function mb(n: number) {
  if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(n < 10 * 1024 ** 3 ? 1 : 0) + ' GB'
  return (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + ' MB'
}

export function Settings() {
  const s = useSettings()
  const counts = useLiveQuery(async () => ({ parts: await db.parts.count(), photos: await db.photos.count() }), [])
  const [storage, setStorage] = useState<{ persisted: boolean; usage?: number; quota?: number }>()
  const [space, setSpace] = useState<SpaceUse[] | 'busy'>()

  useEffect(() => {
    ;(async () => {
      const persisted = (await navigator.storage?.persisted?.()) ?? false
      const est = await navigator.storage?.estimate?.()
      setStorage({ persisted, usage: est?.usage, quota: est?.quota })
    })()
  }, [counts])

  const setCageName = (c: Cage, v: string) => updateSettings({ cageNames: { ...s.cageNames, [c]: v } })

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>Settings</h1>
      </header>

      <h2 className="section-title">Your data</h2>
      <button className="row simple" onClick={() => go('/data')}>
        <Icon name="file" />
        <div className="row-main">
          <div className="row-title">Import & export</div>
          <div className="row-sub">CSV export: {s.lastExportAt ? new Date(s.lastExportAt).toLocaleDateString() : 'never'} · Backup: {s.lastBackupAt ? new Date(s.lastBackupAt).toLocaleDateString() : 'never'}</div>
        </div>
        <Icon name="chevron" />
      </button>

      <h2 className="section-title">Appearance</h2>
      <div className="card">
        <div className="seg">
          <button className={s.theme === 'dark' ? 'on' : ''} onClick={() => updateSettings({ theme: 'dark' })}>Dark</button>
          <button className={s.theme === 'light' ? 'on' : ''} onClick={() => updateSettings({ theme: 'light' })}>Light</button>
          <button className={s.theme === 'auto' ? 'on' : ''} onClick={() => updateSettings({ theme: 'auto' })}>Auto</button>
        </div>
        {s.theme === 'auto' && <p className="muted small theme-hint">Light from 7 am to 7 pm, dark the rest of the day.</p>}
      </div>

      <div className="card stack">
        <strong>Button colour</strong>
        <div className="accent-row" role="radiogroup" aria-label="Button colour">
          {ACCENTS.map((a) => {
            const on = (s.accent ?? 'blue') === a.key
            return (
              <button key={a.key} role="radio" aria-checked={on} aria-label={a.label} className={`accent-swatch ${on ? 'on' : ''}`} onClick={() => updateSettings({ accent: a.key })}>
                <i style={{ background: shownTheme(s) === 'dark' && !s.sun ? a.dark : a.light }} />
                <span>{a.label}</span>
              </button>
            )
          })}
        </div>
        <span className="muted small">Used only for things you tap. Red, amber and green stay for out of stock, critical and OK.</span>
      </div>

      <div className="card toggle-row">
        <div>
          <strong>Search at the bottom</strong>
          <span className="muted small block">Home’s search box sits just above the tabs, where your thumb is.</span>
        </div>
        <button className={`switch ${s.searchBottom ? 'on' : ''}`} role="switch" aria-checked={!!s.searchBottom} aria-label="Search at the bottom" onClick={() => updateSettings({ searchBottom: !s.searchBottom })}><span /></button>
      </div>

      <div className="card toggle-row">
        <div>
          <strong>Sunlight mode</strong>
          <span className="muted small block">Strongest contrast and a little bigger, for bright docks and yards. Also on the sun button on Home.</span>
        </div>
        <button className={`switch ${s.sun ? 'on' : ''}`} role="switch" aria-checked={!!s.sun} aria-label="Sunlight mode" onClick={() => updateSettings({ sun: !s.sun })}><span /></button>
      </div>

      <div className="card toggle-row">
        <div>
          <strong>Glove mode</strong>
          <span className="muted small block">Bigger text and buttons everywhere</span>
        </div>
        <button className={`switch ${s.glove ? 'on' : ''}`} role="switch" aria-checked={s.glove} aria-label="Glove mode" onClick={() => updateSettings({ glove: !s.glove })}><span /></button>
      </div>

      <div className="card toggle-row">
        <div>
          <strong>Normal case</strong>
          <span className="muted small block">Show ALL-CAPS descriptions as “Bearing, ball 6205-2RS”. Only the display changes; MC files stay as they are.</span>
        </div>
        <button className={`switch ${s.normalCase ? 'on' : ''}`} role="switch" aria-checked={!!s.normalCase} aria-label="Normal case" onClick={() => updateSettings({ normalCase: !s.normalCase })}><span /></button>
      </div>

      <div className="card toggle-row">
        <div>
          <strong>Beep and buzz</strong>
          <span className="muted small block">When a scan finds a part or a count saves. A low double buzz means the count was different.</span>
        </div>
        <button className={`switch ${s.feedback !== false ? 'on' : ''}`} role="switch" aria-checked={s.feedback !== false} aria-label="Beep and buzz" onClick={() => updateSettings({ feedback: s.feedback === false })}><span /></button>
      </div>

      <div className="card stack">
        <strong>Text size</strong>
        <div className="seg text-size">
          {([[1, 'Normal'], [1.12, 'Large'], [1.25, 'Larger']] as const).map(([v, label]) => (
            <button key={v} className={(s.textScale || 1) === v ? 'on' : ''} onClick={() => updateSettings({ textScale: v })}>{label}</button>
          ))}
        </div>
        <span className="muted small">Works with glove mode (together they top out a little above Larger, so screens still fit).</span>
      </div>

      <h2 className="section-title">Search shorthand</h2>
      <div className="card stack">
        <p className="muted small">Search already knows common ones (BRG = bearing, SS = stainless, ASSY, CPLG, VLV…). Add your own, one per line: <span className="mono">PB = pillow block</span>. Either side finds the other.</p>
        <textarea className="shorthand" aria-label="Search shorthand" rows={4} defaultValue={s.shorthand ?? ''} placeholder={'PB = pillow block\nGM = gearmotor, gear motor'} onChange={(e) => updateSettings({ shorthand: e.target.value })} />
      </div>

      <h2 className="section-title">Counting</h2>
      <div className="card toggle-row">
        <div>
          <strong>Count critical parts every</strong>
          <span className="muted small block">Shows a reminder on the Count tab when one is overdue</span>
        </div>
        <select className="days-select" value={s.criticalDays} onChange={(e) => updateSettings({ criticalDays: Number(e.target.value) })} aria-label="Critical count interval">
          {[7, 14, 30, 60, 90].map((d) => <option key={d} value={d}>{d} days</option>)}
        </select>
      </div>

      <div className="card toggle-row">
        <div>
          <strong>Blind count</strong>
          <span className="muted small block">Hide the expected quantity while counting, so you count what's really there</span>
        </div>
        <button className={`switch ${s.blindCount ? 'on' : ''}`} role="switch" aria-checked={s.blindCount} aria-label="Blind count" onClick={() => updateSettings({ blindCount: !s.blindCount })}><span /></button>
      </div>
      <div className="card toggle-row">
        <div>
          <strong>Ask for a recount when off by</strong>
          <span className="muted small block">The first count isn't saved; count again and the second one is</span>
        </div>
        <select className="days-select" value={s.recountOver} onChange={(e) => updateSettings({ recountOver: Number(e.target.value) })} aria-label="Recount when off by">
          <option value={-1}>Never</option>
          <option value={0}>Any amount</option>
          <option value={5}>Over 5%</option>
          <option value={10}>Over 10%</option>
          <option value={25}>Over 25%</option>
        </select>
      </div>

      <LockSettings />

      <h2 className="section-title">Supplier search buttons</h2>
      <div className="card stack">
        <p className="muted small">Shown on every part. In the link, <span className="mono">{'{q}'}</span> becomes the maker's part # (or part #) and <span className="mono">{'{mfr}'}</span> the manufacturer.</p>
        {s.suppliers.map((l, i) => (
          <div key={i} className="supplier-row">
            <input value={l.name} aria-label="Name" onChange={(e) => updateSettings({ suppliers: s.suppliers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
            <input value={l.url} aria-label="Search link" inputMode="url" autoCapitalize="off" spellCheck={false} onChange={(e) => updateSettings({ suppliers: s.suppliers.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
            <button className="icon-btn small" aria-label={`Remove ${l.name}`} onClick={() => updateSettings({ suppliers: s.suppliers.filter((_, j) => j !== i) })}><Icon name="trash" size={18} /></button>
          </div>
        ))}
        <div className="row-btns">
          <button className="btn" onClick={() => updateSettings({ suppliers: [...s.suppliers, { name: 'New', url: 'https://www.example.com/search?q={q}' }] })}><Icon name="plus" size={18} /> Add</button>
          <button className="btn ghost" onClick={() => updateSettings({ suppliers: DEFAULT_SUPPLIERS })}>Reset to defaults</button>
        </div>
      </div>

      <h2 className="section-title">Label printing</h2>
      <div className="card stack">
        <p className="muted small">If labels print slightly off the Avery sheet, nudge them here (1/32" steps). Print the test sheet on plain paper and hold it against a label sheet up to the light.</p>
        <Nudge label="Right / left" value={s.labelDx} onChange={(v) => updateSettings({ labelDx: v })} plus="right" minus="left" />
        <Nudge label="Down / up" value={s.labelDy} onChange={(v) => updateSettings({ labelDy: v })} plus="down" minus="up" />
        <button className="btn wide" onClick={async () => shareOrDownload(await buildAlignmentPdf({ dx: s.labelDx, dy: s.labelDy }), 'label-alignment-test.pdf', 'Alignment test')}>
          Print alignment test sheet
        </button>
      </div>

      <h2 className="section-title">Cage names</h2>
      <div className="card form">
        {CAGES.map((c) => (
          <label key={c}>Cage {c}
            <input value={s.cageNames[c]} onChange={(e) => setCageName(c, e.target.value)} placeholder={`Cage ${c}`} />
          </label>
        ))}
      </div>

      <h2 className="section-title">Maintenance Connection</h2>
      <div className="card form">
        <p className="muted small">The StockRoomID each cage exports as (InventoryStockrooms tab). Leave blank to use the cage name.</p>
        {CAGES.map((c) => (
          <label key={c}>{cageName(s, c)} stockroom ID
            <input value={s.mcStockrooms?.[c] ?? ''} onChange={(e) => updateSettings({ mcStockrooms: { ...s.mcStockrooms, [c]: e.target.value } })} placeholder={cageName(s, c)} autoCapitalize="characters" autoCorrect="off" aria-label={`MC stockroom ID for ${cageName(s, c)}`} />
          </label>
        ))}
      </div>

      <h2 className="section-title">Storage on this phone</h2>
      <div className="card fields">
        <div className="field-row"><span className="muted">Parts</span><span>{counts?.parts.toLocaleString() ?? '…'}</span></div>
        <div className="field-row"><span className="muted">Photos</span><span>{counts?.photos.toLocaleString() ?? '…'}</span></div>
        {storage?.usage !== undefined && (
          <div className="field-row"><span className="muted">Space used</span><span>{mb(storage.usage)}{storage.quota ? ` of ${mb(storage.quota)}` : ''}</span></div>
        )}
        {storage?.usage !== undefined && storage.quota ? (
          <div className="space-bar" role="img" aria-label={`${Math.round((storage.usage / storage.quota) * 100)}% of the space Chrome allows`}><span style={{ width: `${Math.max(1, Math.min(100, (storage.usage / storage.quota) * 100))}%` }} /></div>
        ) : null}
        {Array.isArray(space) ? (
          <div className="space-list">
            {space.map((x) => <div key={x.label} className="field-row"><span className="muted">{x.label} ({x.count.toLocaleString()})</span><span>{mb(x.bytes)}</span></div>)}
            {storage?.usage !== undefined && (
              <div className="field-row"><span className="muted">App &amp; part data</span><span>{mb(Math.max(0, storage.usage - space.reduce((n, x) => n + x.bytes, 0)))}</span></div>
            )}
          </div>
        ) : (
          <button className="btn small ghost" disabled={space === 'busy'} onClick={async () => {
            setSpace('busy')
            try { setSpace(await spaceByKind()) } catch { setSpace(undefined); toast("Couldn't measure space on this device") }
          }}>{space === 'busy' ? 'Measuring…' : 'What’s using space?'}</button>
        )}
        <div className="field-row">
          <span className="muted">Protected from clearing</span>
          {storage?.persisted ? (
            <span className="ok">Yes</span>
          ) : (
            <button className="btn small" onClick={async () => {
              const ok = await requestPersistentStorage()
              setStorage((st) => (st ? { ...st, persisted: ok } : st))
              if (!ok) alert('Chrome declined. Install the app to your home screen, then try again.')
            }}>Protect</button>
          )}
        </div>
      </div>
      <p className="footnote">Version {__APP_VERSION__}</p>
    </div>
  )
}

const STEP = 1 / 32
function Nudge({ label, value, onChange, plus, minus }: { label: string; value: number; onChange: (v: number) => void; plus: string; minus: string }) {
  const n = Math.round(value / STEP)
  const text = n === 0 ? 'No change' : `${Math.abs(n)}/32" ${n > 0 ? plus : minus}`
  const set = (k: number) => onChange(Math.max(-8, Math.min(8, k)) * STEP)
  return (
    <div className="nudge">
      <span className="muted">{label}</span>
      <div className="nudge-ctl">
        <button className="qty-btn small" onClick={() => set(n - 1)} aria-label={`Move ${minus}`}><Icon name="minus" size={20} /></button>
        <span className="nudge-val">{text}</span>
        <button className="qty-btn small" onClick={() => set(n + 1)} aria-label={`Move ${plus}`}><Icon name="plus" size={20} /></button>
      </div>
    </div>
  )
}

function LockSettings() {
  const s = useSettings()
  const [ok, setOk] = useState<boolean>()
  useEffect(() => { lockSupported().then(setOk) }, [])
  if (ok === undefined) return null
  const on = !!s.lockCred
  const toggle = async () => {
    if (on) { disableLock(); toast('Fingerprint lock off'); return }
    if (await enableLock()) toast('Fingerprint lock on')
    else toast('Fingerprint lock not turned on')
  }
  return (
    <>
      <h2 className="section-title">Lock</h2>
      <div className="card toggle-row">
        <div>
          <strong>Fingerprint lock</strong>
          <span className="muted small block">
            {ok ? 'Asks for your fingerprint or phone PIN when the app opens. Keeps people out of the app; it does not encrypt the data.' : 'This phone has no screen lock set up, so the app can’t use it.'}
          </span>
        </div>
        <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label="Fingerprint lock" disabled={!ok && !on} onClick={toggle}><span /></button>
      </div>
      {on && (
        <div className="card">
          <label className="muted small" htmlFor="lock-after">Lock again after the app is in the background for</label>
          <select id="lock-after" className="days-select" value={s.lockAfterMin} onChange={(e) => updateSettings({ lockAfterMin: Number(e.target.value) })}>
            <option value={0}>Right away</option>
            <option value={1}>1 minute</option>
            <option value={5}>5 minutes</option>
            <option value={15}>15 minutes</option>
            <option value={60}>1 hour</option>
          </select>
        </div>
      )}
    </>
  )
}
