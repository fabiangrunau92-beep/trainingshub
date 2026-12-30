import type { ReactNode } from 'react'
import { alpha } from '../theme/tokens'

/** Urteil neben einem Wert: getönte Pille mit feinem Rand in derselben Farbe */
export function Chip({ c, children, className = '' }: { c: string; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-block max-w-full truncate rounded-full px-2 py-0.5 text-[12px] leading-tight font-bold ${className}`} style={{ background: alpha(c, 16), color: c, boxShadow: `inset 0 0 0 1px ${alpha(c, 30)}` }}>
      {children}
    </span>
  )
}
