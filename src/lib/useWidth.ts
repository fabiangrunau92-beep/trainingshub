import { useLayoutEffect, useRef, useState } from 'react'

/** Breite eines Elements in px; vor der ersten Messung (oder ausgeblendet) ein üblicher Handywert */
export function useWidth<T extends HTMLElement>(start = 300) {
  const ref = useRef<T>(null)
  const [w, setW] = useState(start)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const set = () => el.clientWidth > 0 && setW(el.clientWidth)
    set()
    if (typeof ResizeObserver === 'undefined') return
    const o = new ResizeObserver(set)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, w] as const
}
