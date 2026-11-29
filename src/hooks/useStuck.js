import { useEffect, useRef, useState } from 'react'

// For a `position: sticky; top: 0` element: `stuck` is true while it's pinned
// to the top of the window (scrolled past its place), so it can get a
// background only then. Attach `ref` to the sticky element.
export function useStuck() {
  const ref = useRef(null)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    const check = () => {
      const el = ref.current
      // pinned elements sit at top 0; give it a pixel for rounding, and only
      // once the page has actually scrolled
      setStuck(Boolean(el) && window.scrollY > 0 && el.getBoundingClientRect().top <= 1)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }, [])

  return { ref, stuck }
}
