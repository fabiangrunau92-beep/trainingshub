/** Themenseiten für Werte, die kein einzelner Messwert sind: alles dazu an einem Ort, aus den vorhandenen Karten */
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useBody } from '../api/queries'
import { openValue, type Goal } from '../lib/go'
import { tick } from '../lib/haptics'
import { METRICS, type MetricId } from '../lib/metricDefs'
import { useUi, type Topic } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { Here } from './Card'
import { CriticalSpeedCard } from './CriticalSpeedCard'
import { EnergyCourse } from './EnergyCourse'
import { DutyCard } from './extras/DutyCard'
import { DutyCompareCard } from './extras/DutyCompareCard'
import { KcalView } from './extras/Kcal'
import { LimitCard } from './extras/LimitCard'
import { CausesCard, CourseCard, ProfilesCard } from './feel/Patterns'
import { useFeelBrain } from './feel/useFeel'
import { LoadScience } from './LoadScience'
import { PowerCurveCard } from './PowerCurve'
import { ProfileCard } from './ProfileCard'
import { Sheet } from './Sheet'
import { SleepPlanCard } from './SleepPlan'
import { SleepPerfCard, SleepRhythmCard } from './SleepRhythm'
import { RideAnalysis, RunEconomy, RunTimes } from './SportPredict'
import { StressDayCard } from './StressDay'
import { TrainView } from './TrainView'
import { ZonesCard } from './ZonesCard'

function Power() {
  const b = useBody(useUi((s) => s.date))
  return <PowerCurveCard weight={b?.weight ?? null} />
}
function Feeling() {
  const b = useFeelBrain()
  return b && <><CausesCard b={b} /><CourseCard b={b} /><ProfilesCard b={b} /></>
}
const EnergyToday = () => <EnergyCourse date={useUi((s) => s.date)} full />

const LABEL: Partial<Record<Goal, string>> = { kcal: 'Kalorien', train: 'Alle Trainings', run: 'Lauftraining', ride: 'Radtraining', strength: 'Krafttraining', zones: 'Zeit in Zonen', pace: 'Lauftempo und Zielzeiten', power: 'Radleistung', bed: 'Bettzeit und Schlafrhythmus', duty: 'Dienst und Belastung', stress: 'Stress im Tagesverlauf', limit: 'Tageslimit', feel: 'Dein Gefühl', energy: 'Energie', vo2: 'VO₂max', readiness: 'Bereitschaft', fitAge: 'Fitness-Alter' }

const TOPIC: Record<Topic, { color: string; body: () => ReactNode; see: Goal[] }> = {
  kcal: { color: colors.strain, body: () => <KcalView />, see: ['steps', 'load', 'weight'] },
  train: { color: colors.strain, body: () => <TrainView />, see: ['ctl', 'tsb', 'load', 'zones'] },
  run: { color: colors.strain, body: () => <TrainView sport="run" />, see: ['pace', 'zones', 'vo2', 'ctl'] },
  ride: { color: colors.strain, body: () => <TrainView sport="ride" />, see: ['power', 'zones', 'eftp', 'vo2'] },
  strength: { color: colors.strain, body: () => <TrainView sport="strength" />, see: ['load', 'strain'] },
  zones: { color: colors.recYellow, body: () => <><ZonesCard /><LoadScience len={28} /></>, see: ['load', 'strain', 'ctl'] },
  pace: { color: colors.strain2, body: () => <><RunTimes /><CriticalSpeedCard /><RunEconomy /><ProfileCard sport="run" /></>, see: ['run', 'vo2', 'weight'] },
  power: { color: colors.strain2, body: () => <><Power /><RideAnalysis /><ProfileCard sport="ride" /></>, see: ['eftp', 'ride', 'vo2', 'weight'] },
  bed: { color: colors.sleep, body: () => <><SleepPlanCard /><SleepRhythmCard /><SleepPerfCard /></>, see: ['sleepH', 'sleepPct', 'duty'] },
  duty: { color: colors.strain, body: () => <><DutyCard /><DutyCompareCard /></>, see: ['recovery', 'sleepH', 'strain'] },
  stress: { color: colors.recYellow, body: () => <><StressDayCard /><EnergyToday /></>, see: ['energy', 'hrv', 'rhr'] },
  limit: { color: colors.recYellow, body: () => <><LimitCard /><LoadScience len={28} /></>, see: ['recovery', 'load', 'tsb'] },
  feel: { color: colors.recYellow, body: () => <Feeling />, see: ['stress', 'sleepH', 'duty', 'recovery'] },
}

const nameOf = (g: Goal) => (g in METRICS ? METRICS[g as MetricId].label : (LABEL[g] ?? g))

export function TopicSheet() {
  const t = useUi((s) => s.topic)
  const open = useUi((s) => s.openTopic)
  const d = t && TOPIC[t]
  return (
    <Sheet open={!!t} onClose={() => open(null)} title={t ? nameOf(t) : ''} tint={d?.color}>
      {t && d && (
        <Here.Provider value={t}>
          <div data-topic={t} className="space-y-2.5">
            <div key={t} className="space-y-2.5 [&:not(:has(>:nth-child(2)))>p]:block">
              {d.body()}
              <p className="hidden text-sm text-label">Dafür fehlen noch Daten.</p>
            </div>
            <div>
              <p className="label mb-1.5 px-1 pt-1.5">Dazu passt</p>
              <div className="grid grid-cols-2 gap-2">
                {d.see.map((g) => (
                  <button key={g} type="button" onClick={() => (tick(), openValue(g))} className="flex min-h-11 items-center justify-between gap-1 rounded-lg border border-line px-3 text-left text-[13px] leading-tight font-semibold active:bg-line">
                    <span className="min-w-0 hyphens-auto">{nameOf(g)}</span>
                    <ChevronRight size={15} className="shrink-0 text-label" aria-hidden />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Here.Provider>
      )}
    </Sheet>
  )
}
