import { motion, useReducedMotion, type Transition } from 'framer-motion'
import { useId } from 'react'
import { colors } from '../theme/tokens'

/** Eigene, animierte SVG-Illustrationen (keine fremden Assets) */

type P = { size?: number; className?: string }

const loop = (reduce: boolean | null, t: Transition): Transition => (reduce ? { duration: 0 } : { repeat: Infinity, ease: 'easeInOut', ...t })

/** Nachthimmel mit Mond und funkelnden Sternen */
export function MoonScene({ size = 120, className = '' }: P) {
  const id = useId()
  const r = useReducedMotion()
  const stars = [
    [18, 22, 1.4, 0],
    [96, 16, 1.8, 0.6],
    [104, 60, 1.2, 1.2],
    [28, 78, 1.6, 0.3],
    [70, 12, 1, 0.9],
    [12, 50, 1, 1.5],
  ]
  return (
    <svg viewBox="0 0 120 100" width={size} height={(size * 100) / 120} className={className} aria-hidden>
      <defs>
        <radialGradient id={`m${id}`} cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor={colors.sleep} />
        </radialGradient>
        <radialGradient id={`h${id}`}>
          <stop offset="0" stopColor={colors.sleep} stopOpacity=".45" />
          <stop offset="1" stopColor={colors.sleep} stopOpacity="0" />
        </radialGradient>
        <mask id={`c${id}`}>
          <rect width="120" height="100" fill="#fff" />
          <circle cx="72" cy="40" r="22" fill="#000" />
        </mask>
      </defs>
      <motion.circle cx="60" cy="50" r="44" fill={`url(#h${id})`} animate={{ scale: [1, 1.08, 1] }} transition={loop(r, { duration: 5 })} style={{ originX: '60px', originY: '50px' }} />
      <motion.g animate={{ y: [0, -3, 0] }} transition={loop(r, { duration: 6 })}>
        <circle cx="60" cy="50" r="26" fill={`url(#m${id})`} mask={`url(#c${id})`} />
      </motion.g>
      {stars.map(([x, y, s, d]) => (
        <motion.path
          key={`${x}-${y}`}
          d={`M${x} ${y - s * 3}L${x + s} ${y - s}L${x + s * 3} ${y}L${x + s} ${y + s}L${x} ${y + s * 3}L${x - s} ${y + s}L${x - s * 3} ${y}L${x - s} ${y - s}Z`}
          fill="#fff"
          animate={{ opacity: [0.2, 1, 0.2], scale: [0.8, 1.15, 0.8] }}
          transition={loop(r, { duration: 2.4, delay: d })}
          style={{ originX: `${x}px`, originY: `${y}px` }}
        />
      ))}
      <path d="M0 92 Q30 80 60 90 T120 86 V100 H0Z" fill={colors.card} opacity=".9" />
    </svg>
  )
}

/** Schlagendes Herz mit laufender EKG-Linie */
export function HeartScene({ size = 120, color = colors.recGreen, className = '' }: P & { color?: string }) {
  const id = useId()
  const r = useReducedMotion()
  return (
    <svg viewBox="0 0 120 100" width={size} height={(size * 100) / 120} className={className} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} />
          <stop offset="1" stopColor={color} stopOpacity=".55" />
        </linearGradient>
        <filter id={`f${id}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <motion.g animate={{ scale: [1, 1.12, 1, 1.06, 1] }} transition={loop(r, { duration: 1.2, times: [0, 0.15, 0.3, 0.45, 1] })} style={{ originX: '60px', originY: '48px' }}>
        <path d="M60 80 C20 56 22 22 44 22 C53 22 58 28 60 33 C62 28 67 22 76 22 C98 22 100 56 60 80Z" fill={color} opacity=".45" filter={`url(#f${id})`} />
        <path d="M60 80 C20 56 22 22 44 22 C53 22 58 28 60 33 C62 28 67 22 76 22 C98 22 100 56 60 80Z" fill={`url(#g${id})`} />
      </motion.g>
      <motion.path
        d="M4 52 H38 L44 40 L50 64 L56 30 L62 58 L66 52 H116"
        fill="none"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0.9 }}
        animate={{ pathLength: [0, 1, 1], opacity: [0.9, 0.9, 0] }}
        transition={loop(r, { duration: 2.2, times: [0, 0.6, 1] })}
      />
    </svg>
  )
}

/** Flackernde Flamme */
export function FlameScene({ size = 120, className = '' }: P) {
  const id = useId()
  const r = useReducedMotion()
  return (
    <svg viewBox="0 0 120 100" width={size} height={(size * 100) / 120} className={className} aria-hidden>
      <defs>
        <linearGradient id={`o${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={colors.strain} />
          <stop offset="1" stopColor={colors.strain2} />
        </linearGradient>
        <linearGradient id={`i${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor={colors.strain2} stopOpacity=".2" />
        </linearGradient>
        <filter id={`b${id}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <ellipse cx="60" cy="90" rx="30" ry="5" fill={colors.strain} opacity=".25" />
      <motion.g animate={{ scaleY: [1, 1.06, 0.97, 1.04, 1], skewX: [0, 2, -2, 1, 0] }} transition={loop(r, { duration: 1.6 })} style={{ originX: '60px', originY: '90px' }}>
        <path d="M60 10 C72 30 88 40 84 62 C81 80 70 90 60 90 C48 90 36 80 36 64 C36 50 46 44 48 30 C54 40 56 44 58 46 C60 34 58 22 60 10Z" fill={colors.strain} filter={`url(#b${id})`} opacity=".6" />
        <path d="M60 10 C72 30 88 40 84 62 C81 80 70 90 60 90 C48 90 36 80 36 64 C36 50 46 44 48 30 C54 40 56 44 58 46 C60 34 58 22 60 10Z" fill={`url(#o${id})`} />
        <motion.path
          d="M60 44 C66 54 72 60 70 72 C68 82 64 86 60 86 C54 86 49 80 50 72 C51 64 57 60 60 44Z"
          fill={`url(#i${id})`}
          animate={{ scale: [1, 1.1, 0.95, 1] }}
          transition={loop(r, { duration: 1.1 })}
          style={{ originX: '60px', originY: '86px' }}
        />
      </motion.g>
    </svg>
  )
}

/** Akku mit animierter Füllung */
export function BatteryScene({ level, size = 64, className = '' }: P & { level: number | null }) {
  const r = useReducedMotion()
  const v = level == null ? 0 : Math.max(0, Math.min(100, level))
  const col = v >= 67 ? colors.recGreen : v >= 34 ? colors.recYellow : colors.recRed
  return (
    <svg viewBox="0 0 64 34" width={size} height={(size * 34) / 64} className={className} aria-hidden>
      <rect x="1" y="1" width="56" height="32" rx="7" fill="none" stroke={colors.label} strokeWidth="2" />
      <rect x="58" y="11" width="5" height="12" rx="2" fill={colors.label} />
      <motion.rect x="5" y="5" height="24" rx="4" fill={col} initial={{ width: 0 }} animate={{ width: (48 * v) / 100 }} transition={{ duration: r ? 0 : 1.2, ease: [0.22, 1, 0.36, 1] }} />
      {level != null && v < 100 && (
        <motion.path d="M30 7 L24 18 H31 L28 27 L36 15 H29 Z" fill="#fff" animate={{ opacity: [0.5, 1, 0.5] }} transition={loop(r, { duration: 2 })} />
      )}
    </svg>
  )
}

/** Berg mit Fahne: Fitnesspunkte */
export function SummitScene({ size = 96, progress = 0.7, className = '' }: P & { progress?: number }) {
  const id = useId()
  const r = useReducedMotion()
  const p = Math.max(0.1, Math.min(1, progress))
  return (
    <svg viewBox="0 0 120 80" width={size} height={(size * 80) / 120} className={className} aria-hidden>
      <defs>
        <linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colors.strain2} />
          <stop offset="1" stopColor={colors.strain} stopOpacity=".2" />
        </linearGradient>
      </defs>
      <path d="M0 78 L30 40 L46 56 L72 18 L120 78Z" fill={`url(#s${id})`} opacity=".85" />
      <path d="M64 30 L72 18 L80 30 L75 27 L72 31 L68 27Z" fill="#fff" opacity=".9" />
      <motion.g initial={{ y: 40 * (1 - 0) }} animate={{ y: 40 * (1 - p) }} transition={{ duration: r ? 0 : 1.4, ease: [0.22, 1, 0.36, 1] }}>
        <line x1="72" y1="18" x2="72" y2="2" stroke="#fff" strokeWidth="1.6" />
        <motion.path d="M72 2 L88 6 L72 10Z" fill={colors.recYellow} animate={{ skewY: [0, -6, 0] }} transition={loop(r, { duration: 1.8 })} style={{ originX: '72px', originY: '6px' }} />
      </motion.g>
    </svg>
  )
}

/** Fitness-Alter: Doppelhelix (DNA) in einem Verlaufsring, Helix dreht sich langsam */
export function AgeBadge({ size = 72, className = '' }: P) {
  const id = useId()
  const r = useReducedMotion()
  // Stränge als Sinuskurven, Sprossen dazwischen
  const pts = (phase: number) =>
    Array.from({ length: 25 }, (_, i) => {
      const y = 16 + i * (40 / 24)
      const x = 36 + 11 * Math.sin((i / 24) * Math.PI * 2.2 + phase)
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
    }).join(' ')
  const rungs = Array.from({ length: 8 }, (_, i) => {
    const t = (i + 0.5) / 8
    const y = 16 + t * 40
    const x1 = 36 + 11 * Math.sin(t * Math.PI * 2.2)
    const x2 = 36 + 11 * Math.sin(t * Math.PI * 2.2 + Math.PI)
    return { y, x1, x2, i }
  })
  return (
    <svg viewBox="0 0 72 72" width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id={`a${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={colors.recGreen} />
          <stop offset="1" stopColor={colors.strain} />
        </linearGradient>
        <clipPath id={`c${id}`}>
          <circle cx="36" cy="36" r="29" />
        </clipPath>
      </defs>
      <circle cx="36" cy="36" r="33" fill="none" stroke={colors.line} strokeWidth="3" />
      <motion.circle
        cx="36"
        cy="36"
        r="33"
        fill="none"
        stroke={`url(#a${id})`}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={2 * Math.PI * 33}
        initial={{ strokeDashoffset: 2 * Math.PI * 33 }}
        animate={{ strokeDashoffset: 2 * Math.PI * 33 * 0.28 }}
        transition={{ duration: r ? 0 : 1.4, ease: [0.22, 1, 0.36, 1] }}
        style={{ rotate: -90, originX: '36px', originY: '36px' }}
      />
      <g clipPath={`url(#c${id})`}>
        <motion.g animate={r ? undefined : { y: [0, -5.5, 0] }} transition={loop(r, { duration: 4 })}>
          {rungs.map((g) => (
            <motion.line key={g.i} x1={g.x1} y1={g.y} x2={g.x2} y2={g.y} stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" strokeLinecap="round" animate={{ strokeOpacity: [0.2, 0.6, 0.2] }} transition={loop(r, { duration: 2.4, delay: g.i * 0.15 })} />
          ))}
          <path d={pts(0)} fill="none" stroke={colors.recGreen} strokeWidth="2.6" strokeLinecap="round" />
          <path d={pts(Math.PI)} fill="none" stroke={colors.strain} strokeWidth="2.6" strokeLinecap="round" />
        </motion.g>
      </g>
    </svg>
  )
}

/** Weicher, langsam wandernder Farbschein hinter dem Hero-Bereich */
export function Aurora({ color }: { color: string }) {
  const r = useReducedMotion()
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden>
      <motion.div
        className="absolute -top-1/2 -left-1/4 h-[140%] w-[80%] rounded-full blur-3xl"
        style={{ background: color, opacity: 0.11 }}
        animate={r ? undefined : { x: ['0%', '40%', '0%'], y: ['0%', '10%', '0%'] }}
        transition={{ repeat: Infinity, duration: 14, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute -right-1/4 -bottom-1/2 h-[120%] w-[70%] rounded-full blur-3xl"
        style={{ background: colors.strain, opacity: 0.07 }}
        animate={r ? undefined : { x: ['0%', '-30%', '0%'] }}
        transition={{ repeat: Infinity, duration: 18, ease: 'easeInOut' }}
      />
    </div>
  )
}
