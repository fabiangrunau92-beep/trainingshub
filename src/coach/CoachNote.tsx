import { ChevronRight } from 'lucide-react'
import { METRICS as ANALYSABLE, type MetricId } from '../lib/metricDefs'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { nb } from '../utils/nb'
import { colors } from '../theme/tokens'
import { LEVEL_TONE, type Judgement } from './judge'
import { useJudge } from './useCoach'
import { METRICS } from './metrics'

const TONE = { good: colors.recGreen, ok: colors.strain2, warn: colors.recYellow, bad: colors.recRed, info: colors.label } as const

/** Einordnung direkt unter einem Wert: Urteil und 1–2 Sätze */
export function CoachView({ j }: { j: Judgement | null; compact?: boolean }) {
  if (!j) return null
  const tone = LEVEL_TONE[j.level]
  const c = TONE[tone]
  return (
    <div className="mt-1">
      <p className="text-[13px] font-semibold" style={{ color: c }}>{j.chip}</p>
      <p className="min-w-0 text-[13.5px] leading-snug">{nb(j.text)}</p>
    </div>
  )
}

export function CoachNote({ k, v, compact }: { k: string; v: number | null | undefined; compact?: boolean }) {
  return <CoachView j={useJudge(k, v)} compact={compact} />
}

/** Mehrere Werte untereinander, jeder mit Einordnung */
export function CoachList({ items }: { items: { k: string; v: number | null | undefined; show?: string }[] }) {
  const list = items.filter((i) => i.v != null)
  if (!list.length) return null
  return (
    <div className="space-y-2.5" onClick={(e) => e.stopPropagation()}>
      {list.map((i) => (
        <CoachRow key={i.k} {...i} />
      ))}
    </div>
  )
}

function CoachRow({ k, v, show }: { k: string; v: number | null | undefined; show?: string }) {
  const j = useJudge(k, v)
  const open = useUi((s) => s.openAnalysis)
  if (!j) return null
  const a = k in ANALYSABLE ? (k as MetricId) : null
  return (
    <button type="button" data-analysis={a ?? undefined} disabled={!a} onClick={() => a && (tick(), open(a))} className="block w-full rounded-md px-1 py-1 text-left enabled:active:bg-line/50">
      <p className="flex items-center gap-1 text-[14px] font-semibold">
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2">
          <span>
            {METRICS[k]?.label ?? k} <span className="num whitespace-nowrap">{show}</span>
          </span>
          {j.vs && <span className="text-[12px] font-normal text-label">{j.vs}</span>}
        </span>
        {a && <ChevronRight size={14} className="shrink-0 text-label" aria-hidden />}
      </p>
      <CoachView j={j} compact />
    </button>
  )
}
