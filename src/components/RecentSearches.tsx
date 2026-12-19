import { useEffect, useRef, useState } from 'react'
import { clearSearches, noteSearch, recentSearches } from '../lib/recent'
import { Icon } from './Thumb'

/** Chips of the last searches, shown under an empty, focused search box. */
export function RecentSearches({ show, onPick }: { show: boolean; onPick: (q: string) => void }) {
  const [list, setList] = useState(recentSearches)
  useEffect(() => { if (show) setList(recentSearches()) }, [show])
  if (!show || list.length === 0) return null
  return (
    // Pressing a chip must not blur the search box first (that would hide the chips before the tap lands).
    // A drop-down over the page (no height of its own), so nothing below moves when it opens or closes.
    <div className="recent-searches">
      <div className="recent-pop" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
        <div className="recent-head"><span className="home-label">Recent searches</span><button className="link small" onClick={() => { clearSearches(); setList([]) }}>Clear</button></div>
        <div className="chips wrap">
          {list.map((q) => <button key={q} className="chip recent-q" onClick={() => onPick(q)}><Icon name="clock" size={14} /> {q}</button>)}
        </div>
      </div>
    </div>
  )
}

/** Remembers the search when the screen is left with it typed in and it found something (a part was opened, or Parts). */
export function useNoteSearchOnLeave(query: string, found: boolean): void {
  const ref = useRef({ query, found })
  ref.current = { query, found }
  useEffect(() => () => { if (ref.current.found) noteSearch(ref.current.query) }, [])
}
