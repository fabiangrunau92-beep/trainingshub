import { animate, useReducedMotion } from 'framer-motion'
import { useEffect, useRef } from 'react'

/** Zahl zählt beim Erscheinen hoch (Formatierung über `format`) */
export function CountUp({ value, format = (v) => String(Math.round(v)), duration = 1 }: { value: number; format?: (v: number) => string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const from = useRef(0)
  const reduce = useReducedMotion()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (reduce) {
      from.current = value
      el.textContent = format(value)
      return
    }
    const c = animate(from.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        from.current = v
        el.textContent = format(v)
      },
    })
    return () => c.stop()
  }, [value, format, duration, reduce])
  return <span ref={ref}>{format(0)}</span>
}
