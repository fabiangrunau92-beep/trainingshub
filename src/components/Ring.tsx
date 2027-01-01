import { motion } from 'framer-motion'
import { useId } from 'react'
import { CountUp } from './CountUp'
import { alpha, colors, easeOutExpo } from '../theme/tokens'

interface Props {
  /** 0..1, null = keine Daten */
  progress: number | null
  color: string
  value: string
  label: string
  sub?: string
  size?: number
  stroke?: number
  /** optionaler Zielbereich als Bogen (0..1) */
  band?: [number, number] | null
  onClick?: () => void
  /** hochzählender Zahlenwert statt `value` */
  count?: { n: number; fmt: (v: number) => string }
}

/** Fortschrittsring mit Glow, animiert beim Laden */
export function Ring({ progress, color, value, label, sub, size = 104, stroke = 8, band, onClick, count }: Props) {
  const id = useId()
  const r = (size - stroke) / 2 - 3
  const c = 2 * Math.PI * r
  const p = progress == null ? 0 : Math.max(0, Math.min(1, progress))
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className="flex min-w-0 flex-col items-center gap-1.5" aria-label={`${label}: ${count ? count.fmt(count.n) : value}`}>
      <div data-ring className="relative aspect-square max-w-full" style={{ width: size }}>
        <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
          <defs>
            <filter id={`g${id}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            {/* Lichtkante oben links, volle Farbe unten rechts (die Grafik ist um 90 Grad gedreht) */}
            <linearGradient id={`c${id}`} x1="1" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={`color-mix(in oklab, ${color} 76%, white)`} />
              <stop offset="0.55" stopColor={color} />
            </linearGradient>
          </defs>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring-ink)" strokeWidth={stroke + 4} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={progress == null ? alpha(colors.label, 60) : colors.line} strokeWidth={progress == null ? 2.5 : stroke} strokeDasharray={progress == null ? '0.1 7.5' : undefined} strokeLinecap="round" />
          {band && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r + stroke / 2 + 2}
              fill="none"
              stroke="var(--ring-band)"
              strokeWidth={2}
              strokeDasharray={`${(band[1] - band[0]) * 2 * Math.PI * (r + stroke / 2 + 2)} 9999`}
              strokeDashoffset={-band[0] * 2 * Math.PI * (r + stroke / 2 + 2)}
            />
          )}
          {progress != null && (
            <motion.circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={`url(#c${id})`}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={c}
              filter={`url(#g${id})`}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: c * (1 - p) }}
              transition={{ duration: 1.1, ease: easeOutExpo }}
            />
          )}
          {/* heller Kern in der Spitze: zeigt genau, wo der Wert steht */}
          {p > 0.03 && (
            <motion.circle
              cx={size / 2 + r * Math.cos(2 * Math.PI * p)}
              cy={size / 2 + r * Math.sin(2 * Math.PI * p)}
              r={stroke * 0.2}
              fill="#fff"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.9 }}
              transition={{ delay: 0.9, duration: 0.3 }}
            />
          )}
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="num text-xl leading-none" style={{ color: progress == null ? colors.label : colors.text }}>
            {count ? <CountUp value={count.n} format={count.fmt} /> : value}
          </span>
        </div>
      </div>
      <span className="label" style={{ letterSpacing: 0, fontSize: 12 }}>{label}</span>
      {sub && <span className="-mt-1 text-[12px] text-label">{sub}</span>}
    </Tag>
  )
}
