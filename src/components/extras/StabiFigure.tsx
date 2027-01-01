import { useEffect, useId, useMemo, useRef } from 'react'
import { alpha, colors } from '../../theme/tokens'
import { figure, onMat, phase, type Paint } from '../../utils/figure'
import type { Exercise, Kit } from '../../utils/stabi'

/** feste Farben für Haut und Kleidung, das Shirt folgt dem Design */
const TONES: Partial<Record<Paint, [string, string]>> = {
  skin: ['#F3C6A2', '#DB9F76'], skin2: ['#C98F69', '#B27A57'], shirt: [colors.strain, `color-mix(in srgb, ${colors.strain} 74%, #0B1730)`], shirt2: [`color-mix(in srgb, ${colors.strain} 62%, #0B1730)`, `color-mix(in srgb, ${colors.strain} 52%, #0B1730)`],
  shorts: ['#3D4C70', '#27324E'], shorts2: ['#2A3553', '#202942'], shoe: ['#FBFCFE', '#CFD8E6'], shoe2: ['#AEB9CB', '#95A1B5'], hair: ['#5A3D2A', '#3A2619'], block: ['#A58BE0', '#7C61BC'], block2: ['#9AA6BA', '#727E94'], pad: ['#4CB89B', '#2F8C74'],
}
const FLAT: Partial<Record<Paint, string>> = { sole: colors.strain, line: '#8A5138', eye: '#2B1C14', soft: '#BE8059', nail: '#FBE3D3', band: colors.recYellow, pad2: '#74D2B8', hit: colors.recRed }

/** Bewegte Trainingsfigur. Rechnet nur, solange sie zu sehen ist; ohne `move` steht sie in der Endhaltung */
export function StabiFigure({ ex, kit = null, mirror = false, move = false, className = '' }: { ex: Exercise; kit?: Kit | null; mirror?: boolean; move?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '')
  const svg = useRef<SVGSVGElement>(null)
  const still = useMemo(() => figure(ex, 1, { kit, glow: true }), [ex, kit])
  const paint = (c: Paint) => FLAT[c] ?? `url(#${id}${c})`
  useEffect(() => {
    const el = svg.current
    if (!move || !el || document.documentElement.hasAttribute('data-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const parts = [...el.querySelectorAll<SVGPathElement>('[data-part]')], hits = parts.filter((p) => p.dataset.part === 'hit')
    let raf = 0, last = 0, seen = false
    const t0 = performance.now()
    const draw = (now: number) => {
      raf = seen ? requestAnimationFrame(draw) : 0
      if (now - last < 30) return // gut 30 Bilder je Sekunde reichen und schonen den Akku
      last = now
      const { t, swap } = phase(Math.max(0, now - t0) / 1000)
      figure(ex, t, { kit, swap }).forEach((s, i) => parts[i]?.setAttribute('d', s.d))
      hits.forEach((h) => h.setAttribute('opacity', (0.25 + 0.5 * t).toFixed(2)))
    }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(draw) })
    io.observe(el)
    return () => { seen = false; io.disconnect(); cancelAnimationFrame(raf) }
  }, [ex, kit, move])
  return (
    <svg ref={svg} viewBox="6 -14 112 96" className={className} style={mirror ? { transform: 'scaleX(-1)' } : undefined} aria-hidden>
      <defs>
        {Object.entries(TONES).map(([k, [a, b]]) => <linearGradient key={k} id={id + k} x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" style={{ stopColor: a }} /><stop offset="1" style={{ stopColor: b }} /></linearGradient>)}
      </defs>
      {ex.wall != null && <rect x={ex.wall > 60 ? ex.wall : ex.wall - 6} y="-12" width="6" height="90" rx="1" fill={alpha(colors.label, 34)} />}
      {onMat(ex) ? <rect x="10" y="75.6" width="104" height="4" rx="2" fill={alpha(colors.violet, 62)} /> : <ellipse cx="61" cy="77.6" rx="42" ry="3.2" fill={alpha(colors.label, 24)} />}
      {still.map((s, i) => (s.w ? <path key={i} data-part={s.c} d={s.d} fill="none" stroke={paint(s.c)} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" /> : <path key={i} data-part={s.c} d={s.d} fill={paint(s.c)} opacity={s.c === 'hit' ? 0.7 : undefined} />))}
    </svg>
  )
}
