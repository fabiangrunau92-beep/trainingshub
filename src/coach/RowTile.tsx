import { useMemo, type ReactNode } from 'react'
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

/**
 * Quer-Kachel (volle Breite): links Name, Zahl und Urteil des Datentrainers, rechts 30-Tage-Kurve mit Normalbereich.
 * Ampelstreifen am linken Rand. Antippen öffnet die Analyse (Datentrainer zuerst), sonst die Erklärung.
 */
export function RowTile({ title, value, unit, fmt, k, series, color, analysis, info, extra }: { title: string; value: number | null | undefined; unit?: string; fmt?: (v: number) => string; k?: string; series: (number | null)[]; color: string; analysis?: MetricId; info?: InfoKey; extra?: ReactNode }) {
  const openAnalysis = useUi((s) => s.openAnalysis)
  const openInfo = useUi((s) => s.openInfo)
  const j = useJudge(k ?? '', value)
  const st = useMemo(() => stats(series), [series])
  const tone = j ? TONE_COLOR[LEVEL_TONE[j.level]] : colors.line
  const fm = fmt ?? ((v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE'))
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
          <span className="self-start truncate rounded-sm px-1.5 py-px text-[11.5px] font-bold" style={{ background: `color-mix(in srgb, ${tone} 22%, transparent)`, color: tone }}>
            {j.chip}
          </span>
        ) : (
          extra ?? <span className="text-[11.5px] text-label">&nbsp;</span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-end">
        {j && extra && <div className="mb-1 truncate text-right text-[11px] text-label">{extra}</div>}
        <Sparkline values={series} color={color} height={50} band={st?.band} />
        <p className="mt-1 truncate text-right text-[10.5px] text-label">30 Tage{st ? ` · Ø ${fm(st.m)}` : ''}</p>
      </div>
    </button>
  )
}
