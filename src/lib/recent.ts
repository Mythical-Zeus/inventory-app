const KEY = 'inv.recent'
const MAX = 10

export function noteViewed(id: string): void {
  const ids = recentIds().filter((x) => x !== id)
  ids.unshift(id)
  localStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX)))
}

export function recentIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

// ---------- Recent searches: the last 10, newest first ----------

const SKEY = 'inv.searches'

export function recentSearches(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SKEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function noteSearch(q: string): void {
  const t = q.trim().replace(/\s+/g, ' ')
  if (t.length < 2) return
  const list = recentSearches().filter((x) => x.toLowerCase() !== t.toLowerCase())
  list.unshift(t)
  localStorage.setItem(SKEY, JSON.stringify(list.slice(0, MAX)))
}

export function clearSearches(): void {
  localStorage.removeItem(SKEY)
}
