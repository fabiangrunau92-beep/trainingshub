import type { KeyboardEvent } from 'react'

/** Pfeiltasten in einer Auswahlreihe (Radio, Reiter): wechselt zur nächsten Wahl und nimmt den Fokus mit */
export function arrows(e: KeyboardEvent<HTMLElement>, n: number, cur: number, pick: (i: number) => void) {
  const to = { ArrowRight: cur + 1, ArrowDown: cur + 1, ArrowLeft: cur - 1, ArrowUp: cur - 1, Home: 0, End: n - 1 }[e.key]
  if (to == null || !n) return
  e.preventDefault()
  const i = (to + n) % n
  pick(i)
  ;(e.currentTarget.children[i] as HTMLElement | undefined)?.focus()
}
