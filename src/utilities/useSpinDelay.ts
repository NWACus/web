'use client'

import { useEffect, useRef, useState } from 'react'

type SpinDelayOptions = {
  /** How long `loading` must last before the loading state shows. */
  delay?: number
  /** Once shown, the least time it stays, so it never flashes. */
  minDuration?: number
}

/**
 * Whether to show a loading state: only once loading has lasted `delay`, and then for at least
 * `minDuration`. The pattern of the `spin-delay` package Kent C. Dodds recommends.
 */
export function useSpinDelay(
  loading: boolean,
  { delay = 300, minDuration = 400 }: SpinDelayOptions = {},
): boolean {
  const [shown, setShown] = useState(false)
  const shownAtRef = useRef(0)

  useEffect(() => {
    if (loading && !shown) {
      const timer = setTimeout(() => {
        shownAtRef.current = Date.now()
        setShown(true)
      }, delay)
      return () => clearTimeout(timer)
    }
    if (!loading && shown) {
      const remaining = minDuration - (Date.now() - shownAtRef.current)
      const timer = setTimeout(() => setShown(false), Math.max(0, remaining))
      return () => clearTimeout(timer)
    }
  }, [loading, shown, delay, minDuration])

  return shown
}
