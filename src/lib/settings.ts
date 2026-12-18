import { useSyncExternalStore } from 'react'
import { CAGES, type Cage } from './db'
import { DEFAULT_SUPPLIERS, type SupplierLink } from './suppliers'

export interface Settings {
  theme: 'dark' | 'light'
  cageNames: Record<Cage, string>
  lastCage: Cage | 'all'
  lastExportAt?: number
  listSort: 'pn' | 'shelf' | 'qty' | 'recent'
  backupNagUntil?: number
  /** Label print nudge in inches (+ = right / down). */
  labelDx: number
  labelDy: number
  glove: boolean
  lastBackupAt?: number
  /** Count critical parts at least this often (days). */
  criticalDays: number
  /** Search buttons on each part. */
  suppliers: SupplierLink[]
  /** Fingerprint lock: the registered credential, and minutes away before it locks again. */
  lockCred?: string
  lockAfterMin: number
}

const KEY = 'inv.settings'
const defaults: Settings = {
  theme: 'dark',
  cageNames: { '1': 'Cage 1', '2': 'Cage 2', '3': 'Cage 3' },
  lastCage: 'all',
  listSort: 'pn',
  labelDx: 0,
  labelDy: 0,
  glove: false,
  criticalDays: 30,
  suppliers: DEFAULT_SUPPLIERS,
  lockAfterMin: 5,
}

let current: Settings = load()
const listeners = new Set<() => void>()

function load(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { ...defaults, ...s, cageNames: { ...defaults.cageNames, ...s.cageNames } }
  } catch {
    return defaults
  }
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch }
  localStorage.setItem(KEY, JSON.stringify(current))
  applyTheme()
  listeners.forEach((l) => l())
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
  )
}

export function getSettings(): Settings {
  return current
}

export function cageName(s: Settings, c: Cage): string {
  return s.cageNames[c]?.trim() || `Cage ${c}`
}

export function applyTheme(): void {
  document.documentElement.dataset.theme = current.theme
  document.documentElement.dataset.glove = current.glove ? '1' : ''
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', current.theme === 'dark' ? '#0f1115' : '#f5f6f8')
}

export { CAGES }
