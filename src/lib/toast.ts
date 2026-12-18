import { useSyncExternalStore } from 'react'

export interface Toast { id: number; text: string; action?: { label: string; run: () => void }; ms: number }
let current: Toast | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(text: string, action?: Toast['action'], ms = 3500): void {
  clearTimeout(timer)
  current = { id: Date.now(), text, action, ms }
  emit()
  timer = setTimeout(dismissToast, ms)
}
export function dismissToast(): void {
  current = null
  emit()
}
export const useToast = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => current)
