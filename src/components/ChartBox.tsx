import type { ReactNode } from 'react'
import { useWide } from '../lib/useWide'

/** Diagramm-Container: im Quermodus / Fold automatisch höher und detailreicher */
export function ChartBox({ h, label, children }: { h: number; label: string; children: ReactNode }) {
  const wide = useWide()
  return (
    <div style={{ height: wide ? Math.round(h * 1.6) : h }} role="img" aria-label={label}>
      {children}
    </div>
  )
}
