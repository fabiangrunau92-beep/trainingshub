// oxlint-disable react/only-export-components -- Ersatz für motion.* ohne Bewegung
import { createElement, type ReactNode } from 'react'

/**
 * Standbild statt Animation: gleiche Schreibweise wie motion.path usw., aber es entsteht ein normales Element.
 * Bei langen Wegen (Schnee, Konfetti) wird eine feste Stelle auf dem Weg gezeigt, damit die Teile verteilt liegen.
 */
type Props = Record<string, unknown> & { children?: ReactNode }

const at = (v: unknown, delay: number) => {
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'number')) return 0
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  return hi - lo < 30 ? 0 : lo + (hi - lo) * ((0.22 + delay * 0.37) % 0.8)
}

function make(tag: string) {
  return function Still({ animate, initial: _i, exit: _e, transition, whileInView: _w, viewport: _v, style, ...rest }: Props) {
    const a = (animate ?? {}) as Record<string, unknown>
    const delay = Number((transition as { delay?: number } | undefined)?.delay ?? 0)
    const x = at(a.x, delay)
    const y = at(a.y, delay)
    const st = { ...(style as object), ...(x || y ? { transform: `translate(${x}px, ${y}px)` } : {}) }
    return createElement(tag, { ...rest, style: st })
  }
}
const TAGS = ['g', 'path', 'circle', 'ellipse', 'rect', 'line', 'text', 'svg', 'div', 'span', 'p'] as const
export const motion = Object.fromEntries(TAGS.map((t) => [t, make(t)])) as unknown as Record<(typeof TAGS)[number], React.ComponentType<Props>>
