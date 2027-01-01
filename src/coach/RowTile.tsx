import { Activity, BatteryCharging, Droplets, Footprints, HeartPulse, Scale, Sparkles, TrendingUp, Trophy, Wind, type LucideIcon } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { MiniBars, MiniTile } from '../home/MiniTile'
import { useTileSize } from '../home/tileSize'
import { Chip } from '../components/Chip'
import { CountUp } from '../components/CountUp'
import { Sparkline } from '../components/Sparkline'
import { tick } from '../lib/haptics'
import type { MetricId } from '../lib/metricDefs'
import { useUi, type InfoKey } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { LEVEL_TONE } from './judge'
import { useJudge } from './useCoach'

export const TONE_COLOR = { good: colors.recGreen, ok: colors.strain2, warn: colors.recYellow, bad: colors.recRed, info: colors.label } as const

const stats = (v: (number | null)[]) => {
  const l = v.filter((x): x is number => x != null)
  if (l.length < 5) return null
  const m = l.reduce((a, b) => a + b, 0) / l.length
  const sd = Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / l.length)
  return { m, band: [m - sd, m + sd] as [number, number] }
}

const ICON: Record<string, LucideIcon> = { steps: Footprints, hrv: HeartPulse, rhr: HeartPulse, weight: Scale, ctl: Trophy, tsb: Sparkles, recovery: BatteryCharging, respiration: Wind, spO2: Droplets, floors: TrendingUp }

/**
 * Quer-Kachel (volle Breite): links Name, Zahl und Urteil des Datentrainers, rechts 30-Tage-Kurve mit Normalbereich.
 * Auf der Startseite als halbe Kachel in der knappen Form (MiniTile).
 * Ampelstreifen am linken Rand. Antippen öffnet die Analyse (Datentrainer zuerst), sonst die Erklärung.
 */
export function RowTile({ title, value, unit, fmt, k, series, color, analysis, info, extra, goal, bars }: { title: string; value: number | null | undefined; unit?: string; fmt?: (v: number) => string; k?: string; series: (number | null)[]; color: string; analysis?: MetricId; info?: InfoKey; extra?: ReactNode; goal?: number; bars?: boolean }) {
  const openAnalysis = useUi((s) => s.openAnalysis)
  const openInfo = useUi((s) => s.openInfo)
  const j = useJudge(k ?? '', value)
  const st = useMemo(() => stats(series), [series])
  const tone = j ? TONE_COLOR[LEVEL_TONE[j.level]] : colors.line
  const fm = fmt ?? ((v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE'))
  const size = useTileSize()
  if (size === 'half')
    return (
      <MiniTile
        title={title}
        icon={ICON[k ?? ''] ?? Activity}
        color={color}
        value={value}
        unit={unit}
        fmt={fm}
        to={analysis ?? info}
        chart={bars ? <MiniBars values={series.slice(-7)} color={color} goal={goal} /> : <Sparkline values={series} color={color} height={28} band={st?.band} />}
        foot={k === 'steps' ? extra : extra ?? (j ? <Chip c={tone}>{j.chip}</Chip> : st ? `Ø ${fm(st.m)}` : null)}
      />
    )
  const open = () => (tick(), analysis ? openAnalysis(analysis) : info && openInfo(info))
  return (
    <button type="button" data-analysis={analysis} onClick={open} className="card relative flex h-full min-h-[96px] w-full items-stretch gap-3 overflow-hidden py-3 pr-3 pl-4 text-left active:opacity-90" aria-label={`${title}: Analyse öffnen`}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: tone }} aria-hidden />
      <div className="flex min-w-0 flex-[0_0_46%] flex-col justify-between gap-1">
        <p className="label truncate">{title}</p>
        <p className="flex items-baseline gap-1 whitespace-nowrap">
          <span className="num text-[26px] leading-none">{value == null ? '–' : <CountUp value={value} format={fm} />}</span>
          {value != null && unit && <span className="text-xs text-label">{unit}</span>}
        </p>
        {j ? (
          <Chip c={tone} className="self-start">{j.chip}</Chip>
        ) : (
          extra ?? <span className="text-[12px] text-label">&nbsp;</span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-end">
        {j && extra && <div className="mb-1 truncate text-right text-[12px] text-label">{extra}</div>}
        <Sparkline values={series} color={color} height={50} band={st?.band} />
        <p className="mt-1 truncate text-right text-[12px] text-label">30 Tage{st ? ` · Ø ${fm(st.m)}` : ''}</p>
      </div>
    </button>
  )
}
