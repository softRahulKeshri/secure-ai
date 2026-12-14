import { useEffect, useState } from 'react'
import { useReducedMotion } from './useReducedMotion'

const DURATION = 900

// Counts up to a number once when it first shows (and again when the number changes).
// With reduced motion the number simply appears.
export function CountUp({ to, format }: { to: number; format: (n: number) => string }) {
  const reduced = useReducedMotion()
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (reduced) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION)
      setValue(to * (1 - (1 - t) ** 3)) // ease-out: fast, then settles
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [to, reduced])
  return <span aria-label={format(to)}>{format(reduced ? to : value)}</span>
}
