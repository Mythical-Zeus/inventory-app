import { useEffect, useState } from 'react'

/** True while the page is being scrolled down (so a floating button gets out of the way), false again on the way up or near the top. */
export function useHideOnScroll(): boolean {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 4
      if (y < 80) setHidden(false)
      else if (atEnd) setHidden(true)
      else if (Math.abs(y - last) > 8) setHidden(y > last)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return hidden
}
