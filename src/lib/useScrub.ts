import type { KeyboardEvent, PointerEvent } from 'react'
import { tick } from './haptics'

/**
 * Antippen oder Ziehen über ein Diagramm wählt eine Stelle, Pfeiltasten gehen eine weiter.
 * `find` bekommt die Stelle als Anteil der Breite (0 bis 1) und liefert den Index.
 */
export function useScrub(n: number, cur: number, set: (i: number) => void, find: (x: number) => number, said: string) {
  const go = (i: number) => {
    const k = Math.max(0, Math.min(n - 1, i))
    if (k !== cur) set(k)
  }
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    go(find((e.clientX - r.left) / r.width))
  }
  return {
    'data-noswipe': true,
    role: 'slider' as const,
    tabIndex: 0,
    'aria-valuemin': 0,
    'aria-valuemax': n - 1,
    'aria-valuenow': cur,
    'aria-valuetext': said,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => (tick(), pick(e)),
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => e.buttons > 0 && pick(e),
    onKeyDown: (e: KeyboardEvent) => {
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (!d) return
      e.preventDefault()
      go(cur + d)
    },
  }
}
