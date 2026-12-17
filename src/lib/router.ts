import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'list' }
  | { name: 'part'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'new' }
  | { name: 'settings' }

function parse(hash: string): Route {
  const [, a, b] = hash.replace(/^#/, '').split('/')
  if (a === 'part' && b) return { name: 'part', id: decodeURIComponent(b) }
  if (a === 'edit' && b) return { name: 'edit', id: decodeURIComponent(b) }
  if (a === 'new') return { name: 'new' }
  if (a === 'settings') return { name: 'settings' }
  return { name: 'list' }
}

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l)
  return () => window.removeEventListener('hashchange', l)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  return parse(hash)
}

export function go(path: string, replace = false): void {
  if (replace) location.replace('#' + path)
  else location.hash = path
}

export function back(fallback = '/'): void {
  if (history.length > 1) history.back()
  else go(fallback, true)
}
