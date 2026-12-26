import { motion } from 'framer-motion'
import { useId } from 'react'
import { CountUp } from './CountUp'
import { colors, easeOutExpo } from '../theme/tokens'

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
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className="flex min-w-0 flex-col items-center gap-1.5" aria-label={`${label}: ${value}`}>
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
          </defs>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring-ink)" strokeWidth={stroke + 4} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.line} strokeWidth={stroke} />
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
              stroke={color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={c}
              filter={`url(#g${id})`}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: c * (1 - p) }}
              transition={{ duration: 1.1, ease: easeOutExpo }}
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
