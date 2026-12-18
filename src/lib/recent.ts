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
