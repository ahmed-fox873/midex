import { useEffect, useRef, useState } from 'react'

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Counts a number up when it first becomes visible. With reduced motion it renders the final value at once. */
export function useCountUp(value: number | null | undefined, durationMs = 900) {
  const [shown, setShown] = useState<number | null>(value ?? null)
  const ref = useRef<HTMLElement | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (value === null || value === undefined) { setShown(null); return }
    if (reduced() || started.current) { setShown(value); return }
    const node = ref.current
    if (!node) { setShown(value); return }

    const run = () => {
      started.current = true
      const start = performance.now()
      const from = 0
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / durationMs)
        const eased = 1 - Math.pow(1 - t, 3)
        setShown(from + (value - from) * eased)
        if (t < 1) requestAnimationFrame(step)
        else setShown(value)
      }
      requestAnimationFrame(step)
    }

    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { io.disconnect(); run() }
    }, { threshold: 0.4 })
    io.observe(node)
    return () => io.disconnect()
  }, [value, durationMs])

  return { shown, ref }
}
