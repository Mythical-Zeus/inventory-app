import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'list' }
  | { name: 'part'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'new'; cage?: string; loc?: string; fill?: boolean; machine?: string; pn?: string }
  | { name: 'equipment' }
  | { name: 'converter' }
  | { name: 'lube' }
  | { name: 'shelflife' }
  | { name: 'shop'; tab?: string }
  | { name: 'plan' }
  | { name: 'findphoto'; machine?: string }
  | { name: 'tidy'; mode: 'cat' | 'desc' }
  | { name: 'sizes'; q?: string; tab?: string }
  | { name: 'machine'; id: string }
  | { name: 'machineEdit'; id?: string }
  | { name: 'settings' }
  | { name: 'count' }
  | { name: 'run'; id: string }
  | { name: 'loc'; id: string; loc: string }
  | { name: 'runSummary'; id: string }
  | { name: 'labels'; ids?: string[]; machines?: string[]; reprint?: boolean }
  | { name: 'data' }
  | { name: 'scan'; streak?: boolean; link?: string }
  | { name: 'trash' }
  | { name: 'lent' }
  | { name: 'inbox' }
  | { name: 'compare'; a?: string; b?: string }
  | { name: 'more' }
  | { name: 'cleanup' }
  | { name: 'dupes' }
  | { name: 'photowalk'; retake?: boolean; cage?: string; loc?: string }
  | { name: 'photocheck' }
  | { name: 'due'; days?: number; crit?: boolean; ghost?: boolean }
  | { name: 'todo'; partId?: string }
  | { name: 'changes' }
  | { name: 'measure' }
  | { name: 'share' }
  | { name: 'drill' }
  | { name: 'vendors' }
  | { name: 'vendor'; name2: string }
  | { name: 'shelf'; cage: string; loc: string; count?: boolean }
  | { name: 'putaway'; cage?: string }
  | { name: 'mccheck' }
  | { name: 'sync' }
  | { name: 'loctidy' }

function parse(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const q = new URLSearchParams(query)
  // A bad % in a typed or scanned link must not take the whole app down.
  const dec = (x: string) => { try { return decodeURIComponent(x) } catch { return x } }
  const [, a, b, c, d] = path.split('/').map(dec)
  if (a === 'part' && b) return { name: 'part', id: b }
  if (a === 'edit' && b) return { name: 'edit', id: b }
  if (a === 'new') return { name: 'new', cage: q.get('cage') ?? undefined, loc: q.get('loc') ?? undefined, fill: q.get('fill') === '1', machine: q.get('machine') ?? undefined, pn: q.get('pn') ?? undefined }
  if (a === 'tidy' && b === 'loc') return { name: 'loctidy' }
  if (a === 'mccheck') return { name: 'mccheck' }
  if (a === 'sync') return { name: 'sync' }
  if (a === 'putaway') return { name: 'putaway', cage: q.get('cage') ?? undefined }
  if (a === 'parts') return { name: 'list' }
  if (a === 'equipment') return { name: 'equipment' }
  if (a === 'converter') return { name: 'converter' }
  if (a === 'lube') return { name: 'lube' }
  if (a === 'shelflife') return { name: 'shelflife' }
  if (a === 'shop') return { name: 'shop', tab: q.get('tab') ?? undefined }
  if (a === 'plan') return { name: 'plan' }
  if (a === 'findphoto') return { name: 'findphoto', machine: q.get('machine') ?? undefined }
  if (a === 'tidy') return { name: 'tidy', mode: b === 'desc' ? 'desc' : 'cat' }
  if (a === 'sizes') return { name: 'sizes', q: q.get('q') ?? undefined, tab: q.get('tab') ?? undefined }
  if (a === 'machine' && b === 'new') return { name: 'machineEdit' }
  if (a === 'machine' && b && c === 'edit') return { name: 'machineEdit', id: b }
  if (a === 'machine' && b) return { name: 'machine', id: b }
  if (a === 'settings') return { name: 'settings' }
  if (a === 'data') return { name: 'data' }
  if (a === 'scan') return { name: 'scan', streak: q.get('streak') === '1', link: q.get('link') ?? undefined }
  if (a === 'trash') return { name: 'trash' }
  if (a === 'lent') return { name: 'lent' }
  if (a === 'inbox') return { name: 'inbox' }
  if (a === 'compare') return { name: 'compare', a: q.get('a') ?? undefined, b: q.get('b') ?? undefined }
  if (a === 'more') return { name: 'more' }
  if (a === 'cleanup') return { name: 'cleanup' }
  if (a === 'dupes') return { name: 'dupes' }
  if (a === 'photowalk') return { name: 'photowalk', retake: q.get('retake') === '1', cage: q.get('cage') ?? undefined, loc: q.get('loc') ?? undefined }
  if (a === 'photocheck') return { name: 'photocheck' }
  if (a === 'due') return { name: 'due', days: Number(q.get('days')) || undefined, crit: q.get('crit') === '1', ghost: q.get('ghost') === '1' }
  if (a === 'changes') return { name: 'changes' }
  if (a === 'measure') return { name: 'measure' }
  if (a === 'share') return { name: 'share' }
  if (a === 'drill') return { name: 'drill' }
  if (a === 'todo') return { name: 'todo', partId: q.get('part') ?? undefined }
  if (a === 'vendors') return { name: 'vendors' }
  if (a === 'vendor' && b) return { name: 'vendor', name2: b }
  if (a === 'shelf' && b && c !== undefined) return { name: 'shelf', cage: b, loc: c, count: q.get('count') === 'voice' }
  if (a === 'count' && b && c === 'done') return { name: 'runSummary', id: b }
  if (a === 'count' && b && c === 'loc' && d !== undefined) return { name: 'loc', id: b, loc: d }
  if (a === 'count' && b) return { name: 'run', id: b }
  if (a === 'count') return { name: 'count' }
  if (a === 'labels') return { name: 'labels', ids: q.get('ids')?.split(',').filter(Boolean), machines: q.get('machines')?.split(',').filter(Boolean), reprint: q.get('reprint') === '1' }
  return { name: 'home' }
}

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l)
  return () => window.removeEventListener('hashchange', l)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  return parse(hash)
}

export const enc = encodeURIComponent

export function go(path: string, replace = false): void {
  if (replace) location.replace('#' + path)
  else location.hash = path
}

export function back(fallback = '/'): void {
  if (history.length > 1) history.back()
  else go(fallback, true)
}
