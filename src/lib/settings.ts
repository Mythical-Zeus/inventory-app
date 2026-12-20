import { useSyncExternalStore } from 'react'
import { CAGES, type Cage } from './db'
import { DEFAULT_SUPPLIERS, type SupplierLink } from './suppliers'

export interface Settings {
  /** 'auto': light from 7 am to 7 pm, dark the rest of the day. */
  theme: 'dark' | 'light' | 'auto'
  /** Which parts-list layout this phone has switched to (2 = the calmer list, grouped by shelf). */
  listV?: number
  /** The part page's "swipe for the next part on this shelf" tip has done its job. */
  shelfSwipeHint?: boolean
  /** The one-time "swipe a part left" hint on Parts has been dismissed. */
  swipeHint?: boolean
  /** Show ALL-CAPS descriptions in normal case (display only). */
  normalCase?: boolean
  /** Beep and buzz on a scan match or a saved count; on unless set to false. */
  feedback?: boolean
  /** The colour of buttons and links (one job: "tap here"). */
  accent?: Accent
  /** Sunlight mode: the light theme at full contrast, a little bigger, for bright docks and yards. */
  sun?: boolean
  cageNames: Record<Cage, string>
  /** Cage names once written to a CSV (lower case → cage), so files made before a rename still read. */
  cageAliases?: Record<string, Cage>
  lastCage: Cage | 'all'
  lastExportAt?: number
  listSort: 'pn' | 'shelf' | 'qty' | 'recent'
  backupNagUntil?: number
  /** Last backup check-up (password remembered, newest backup opens); asked for twice a year. */
  drillAt?: number
  /** Label print nudge in inches (+ = right / down). */
  labelDx: number
  labelDy: number
  /** Print labels for a label printer roll of this size (lib/labels ROLLS) instead of Avery sheets. */
  labelRoll?: string
  /** Home's search box sits at the bottom, by the thumb. */
  searchBottom?: boolean
  glove: boolean
  lastBackupAt?: number
  /** Count critical parts at least this often (days). */
  criticalDays: number
  /** Search buttons on each part. */
  suppliers: SupplierLink[]
  /** Fingerprint lock: the registered credential, and minutes away before it locks again. */
  lockCred?: string
  lockAfterMin: number
  /** Hide the expected quantity while counting. */
  blindCount: boolean
  /** Search shorthand of the user's own, one group per line: "BRG = bearing, bearings". */
  shorthand?: string
  /** Bigger text everywhere: 1 normal, 1.15 large, 1.3 larger. */
  textScale?: number
  /** Google Drive sync of the master CSV. */
  driveOn?: boolean
  driveFileId?: string
  driveEmail?: string
  /** Drive's version stamp of the file as of the last sync (to spot edits made on the PC). */
  driveModified?: string
  lastSyncAt?: number
  /** Weekly backup with photos into Drive (Inventory App › Backups), on Wi-Fi. */
  driveBackup?: boolean
  /** When the last backup went to Drive. */
  driveBackupAt?: number
  /** Password that locks backup files (Drive and Back up now). Kept on this phone only, never put in a backup. */
  backupPass?: string
  /** The user's own columns in the Drive CSV, in order (written after the app's columns). */
  extraColumns?: string[]
  /** Ask for a second count when off by more than this % (0 = any difference, -1 = never). */
  recountOver: number
  /** Count every shelf in these cages by a date (see lib/plan). */
  countPlan?: CountPlan
  /** Maintenance Connection StockRoomID for each cage (blank = the cage name). */
  mcStockrooms?: Partial<Record<Cage, string>>
  /** When the last Maintenance Connection file was made (for "only changes"). */
  lastMcExportAt?: number
}

import type { CountPlan } from './plan'

/** Tap colours checked for contrast on both themes; none is red, amber or the OK green. */
export const ACCENTS = [
  { key: 'blue', label: 'Blue', dark: '#3b82f6', light: '#2563eb' },
  { key: 'teal', label: 'Teal', dark: '#0d9488', light: '#0f766e' },
  { key: 'green', label: 'Forest', dark: '#16a34a', light: '#15803d' },
  { key: 'purple', label: 'Purple', dark: '#8b5cf6', light: '#7c3aed' },
  { key: 'slate', label: 'Slate', dark: '#64748b', light: '#475569' },
] as const
export type Accent = (typeof ACCENTS)[number]['key']

const KEY = 'inv.settings'
const defaults: Settings = {
  theme: 'dark',
  cageNames: { '1': 'Cage 1', '2': 'Cage 2', '3': 'Cage 3' },
  lastCage: 'all',
  listSort: 'shelf',
  labelDx: 0,
  labelDy: 0,
  glove: false,
  criticalDays: 30,
  suppliers: DEFAULT_SUPPLIERS,
  lockAfterMin: 5,
  blindCount: false,
  recountOver: 10,
}

/** True when a count is far enough off the record to ask for a second count. */
export function needsRecount(s: Pick<Settings, 'recountOver'>, expected: number, counted: number): boolean {
  if (s.recountOver < 0 || counted === expected) return false
  return Math.abs(counted - expected) > (expected * s.recountOver) / 100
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

/** The theme showing now: 'auto' follows the time of day. */
export function shownTheme(s: Settings = current, at = new Date()): 'dark' | 'light' {
  if (s.theme !== 'auto') return s.theme
  const h = at.getHours()
  return h >= 7 && h < 19 ? 'light' : 'dark'
}

let themeTimer: ReturnType<typeof setInterval> | undefined
export function applyTheme(): void {
  // Sunlight mode is always the light theme.
  const theme = current.sun ? 'light' : shownTheme()
  // Auto: look again every few minutes and when the app comes back to the front.
  if (current.theme === 'auto' && !themeTimer) {
    themeTimer = setInterval(applyTheme, 5 * 60_000)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') applyTheme() })
  }
  document.documentElement.dataset.theme = theme
  document.documentElement.dataset.glove = current.glove ? '1' : ''
  document.documentElement.dataset.sun = current.sun ? '1' : ''
  document.documentElement.dataset.accent = current.accent && current.accent !== 'blue' ? current.accent : ''
  // Text size, glove mode and sunlight mode multiply: the whole page scales, so tap targets grow with the text.
  document.documentElement.style.setProperty('--zoom', String(Math.min(1.3, (current.textScale || 1) * (current.glove ? 1.18 : 1) * (current.sun ? 1.1 : 1))))
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#0f1115' : current.sun ? '#ffffff' : '#f5f6f8')
}

export { CAGES }
