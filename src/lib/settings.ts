import { useSyncExternalStore } from 'react'
import { CAGES, type Cage } from './db'

export interface Settings {
  theme: 'dark' | 'light'
  cageNames: Record<Cage, string>
  lastCage: Cage | 'all'
  lastExportAt?: number
  listSort: 'pn' | 'shelf' | 'qty' | 'recent'
  backupNagUntil?: number
  lastBackupAt?: number
}

const KEY = 'inv.settings'
const defaults: Settings = {
  theme: 'dark',
  cageNames: { '1': 'Cage 1', '2': 'Cage 2', '3': 'Cage 3' },
  lastCage: 'all',
  listSort: 'pn',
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

export function cageName(s: Settings, c: Cage): string {
  return s.cageNames[c]?.trim() || `Cage ${c}`
}

export function applyTheme(): void {
  document.documentElement.dataset.theme = current.theme
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', current.theme === 'dark' ? '#0f1115' : '#f5f6f8')
}

export { CAGES }
