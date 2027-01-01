import { AlertTriangle, Sparkles, ThumbsUp } from 'lucide-react'
import { useDayMetrics, useInsights, useReadiness } from '../api/queries'
import { useUi } from '../store/uiStore'
import { alpha, colors, fadeX } from '../theme/tokens'
import { LEVEL_LABEL, type ReadinessLevel } from '../utils/readiness'
import { Card } from './Card'

const LEVEL_COLOR: Record<ReadinessLevel, string> = { high: colors.recGreen, normal: colors.strain, reduced: colors.recYellow, rest: colors.recRed }

/** Trainingsbereitschaft mit Teilwerten */
export function ReadinessCard() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const r = useReadiness(date)
  const m = useDayMetrics(date)
  const col = r ? LEVEL_COLOR[r.level] : colors.label
  return (
    <Card title="Trainingsbereitschaft" onClick={() => openInfo('readiness')} help="readiness">
      {r ? (
        <>
          <div className="flex items-baseline gap-2">
            <span className="num text-3xl" style={{ color: col }}>{r.score}</span>
            <span className="text-sm font-semibold" style={{ color: col }}>{LEVEL_LABEL[r.level]}</span>
          </div>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-line" aria-hidden>
            {r.parts.map((p, i) => (
              <div key={p.key} style={{ width: `${p.weight * 100}%`, background: col, opacity: 0.35 + (p.score / 100) * 0.65, marginLeft: i ? 2 : 0 }} />
            ))}
          </div>
        </>
      ) : (
        <p className="text-xs text-label">{m?.hrv != null || m?.restingHR != null ? 'Werte sind da, es fehlen noch Vergleichstage.' : 'Ohne HRV oder Ruhepuls nicht bestimmbar.'}</p>
      )}
    </Card>
  )
}

/** Was die Erholung heute hebt oder senkt */
export function RecoveryFactors() {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  if (!m || m.factors.length === 0) return null
  const max = Math.max(0.5, ...m.factors.map((f) => Math.abs(f.contribution)))
  return (
    <Card title="Einfluss der Werte">
      <ul className="space-y-2.5">
        {m.factors.map((f) => {
          const pos = f.contribution >= 0
          const w = (Math.abs(f.contribution) / max) * 50
          return (
            <li key={f.key} className="text-sm">
              <div className="mb-1 flex justify-between">
                <span>{f.label} <span className="text-xs text-label">({Math.round(f.weight * 100)} %)</span></span>
                <span className="num text-xs" style={{ color: Math.abs(f.contribution) < 0.15 ? colors.label : pos ? colors.recGreen : colors.recRed }}>{Math.abs(f.contribution) < 0.15 ? 'kaum Einfluss' : `${Math.abs(f.contribution) < 0.5 ? 'leicht' : 'deutlich'} ${pos ? 'positiv' : 'negativ'}`}</span>
              </div>
              <div className="relative h-2 rounded-full bg-line" aria-hidden>
                <div className="absolute top-0 h-full w-px bg-label" style={{ left: '50%' }} />
                <div className="tone absolute top-0 h-full rounded-full" style={{ background: pos ? fadeX(colors.recGreen) : `linear-gradient(270deg, ${alpha(colors.recRed, 62)}, ${colors.recRed})`, width: `${w}%`, left: pos ? '50%' : `${50 - w}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
      {m.quality.recovery.reasons.length > 0 && <p className="mt-3 text-xs text-label">{m.quality.recovery.reasons.join(' · ')}</p>}
    </Card>
  )
}

const TONE = {
  warn: { Icon: AlertTriangle, color: colors.recYellow },
  good: { Icon: ThumbsUp, color: colors.recGreen },
  info: { Icon: Sparkles, color: colors.strain2 },
}

/** Hinweise aus Zusammenhängen; leer → nichts */
export function InsightsCard({ empty = false }: { empty?: boolean }) {
  const date = useUi((s) => s.date)
  const list = useInsights(date)
  if (!list.length && !empty) return null
  return (
    <Card title="Hinweise">
      {list.length ? (
        <ul className="space-y-2">
          {list.map(({ id, tone, title, text }) => {
            const { Icon, color } = TONE[tone]
            return (
              <li key={id} className="flex gap-2">
                <Icon size={14} className="mt-0.5 shrink-0" style={{ color }} aria-hidden />
                <div>
                  <p className="text-[13px] font-semibold leading-tight">{title}</p>
                  <p className="text-xs leading-snug text-text/75">{text}</p>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-xs text-label">Keine Auffälligkeiten.</p>
      )}
    </Card>
  )
}
