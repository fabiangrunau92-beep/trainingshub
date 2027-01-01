import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { CountUp } from '../components/CountUp'
import { openValue, type Goal } from '../lib/go'
import { tick } from '../lib/haptics'
import { METRICS } from '../lib/metricDefs'
import { colors, fadeY } from '../theme/tokens'

/** Halbe Kachel: Name mit Zeichen, Zahl, kleiner Verlauf, ein kurzes Urteil. Antippen öffnet alles zum Wert. */
export function MiniTile({ title, icon: I, color, value, unit, fmt, chart, foot, to, onOpen, art }: { title: string; icon?: LucideIcon; color: string; value: number | null | undefined; unit?: string; fmt: (v: number) => string; chart?: ReactNode; foot?: ReactNode; to?: Goal; onOpen?: () => void; art?: ReactNode }) {
  return (
    <button type="button" data-go={to ?? ''} data-analysis={to && to in METRICS ? to : undefined} data-kcal={to === 'kcal' || undefined} data-info={to && !(to in METRICS) && to !== 'kcal' ? to : undefined} onClick={() => (tick(), onOpen ? onOpen() : to && openValue(to))} className="card flex h-full min-h-[124px] w-full flex-col overflow-hidden px-3 py-2.5 text-left active:opacity-90" aria-label={`${title}: alles dazu öffnen`}>
      {/* passt beides nicht in eine Zeile, rutscht das Zeichen nach oben weg und der Name bleibt ganz */}
      <span className="flex h-5 flex-wrap content-end items-center gap-x-1.5 overflow-hidden">
        {I && <I size={15} className="shrink-0" style={{ color }} aria-hidden />}
        <span className="label min-w-0 truncate leading-5">{title}</span>
      </span>
      <span className="mt-1 flex items-center justify-between gap-1">
        <span className="flex items-baseline gap-1 whitespace-nowrap">
          <span className="num text-[24px] leading-none">{value == null ? '–' : <CountUp value={value} format={fmt} />}</span>
          {value != null && unit && <span className="text-xs text-label">{unit}</span>}
        </span>
        {art}
      </span>
      <span className="mt-auto block pt-1.5">{chart}</span>
      <span className="mt-1.5 flex min-h-5 items-center text-[12px] leading-tight text-label">{foot}</span>
    </button>
  )
}

/** Sieben kleine Säulen, der letzte Tag kräftig; gestrichelt das Ziel */
export function MiniBars({ values, color, goal, height = 28 }: { values: (number | null)[]; color: string; goal?: number | null; height?: number }) {
  const max = Math.max(goal ?? 0, 1e-9, ...values.map((v) => v ?? 0))
  return (
    <span className="relative flex items-end gap-[3px]" style={{ height }} aria-hidden>
      {goal ? <span className="absolute inset-x-0 border-t border-dashed border-label/70" style={{ bottom: `${(goal / max) * 100}%` }} /> : null}
      {values.map((v, i) => (
        <span key={i} className="tone flex-1 rounded-t-[1.5px]" style={{ height: v ? `${Math.max(7, (v / max) * 100)}%` : 2, background: v ? fadeY(color) : colors.line, opacity: i === values.length - 1 ? 1 : 0.5 }} />
      ))}
    </span>
  )
}
