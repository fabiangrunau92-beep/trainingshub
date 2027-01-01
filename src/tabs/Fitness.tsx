import { FactCard } from '../components/FactCard'
import type { FactTopic } from '../lib/facts'
import { VerseLine } from '../components/Faith'
import { useHasFloors } from '../components/extras/HcCard'
import { Kpi } from '../components/SportParts'
import { AdviceCard } from '../components/extras/Advice'
import { useEffect, useState } from 'react'
import { useBody, useDaily } from '../api/queries'
import { Card } from '../components/Card'
import { onOpenUi } from '../native/bus'
import { Sections } from '../components/Sections'
import { SubTabs } from '../components/SubTabs'
import { WIDGETS } from '../home/widgets'
import { analyse, METRICS } from '../lib/metricDefs'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { stepTarget, type Advice } from '../utils/sport'
import { FitnessAge } from './FitnessAge'
import { LabsCard, VaccineCard } from '../components/extras/Health'
import { WeightClassCard } from '../components/extras/WeightClassCard'
import { KcalView } from '../components/extras/Kcal'
import { Points } from './Points'
import { Records } from './Records'

type Sub = 'points' | 'records' | 'body'
const LABEL: Record<Sub, string> = { points: 'Stand', records: 'Rekorde', body: 'Körper' }

const CHAPTERS = [
  { id: 'age', title: 'Wie jung ist dein Körper?' },
  { id: 'weight', title: 'Was macht dein Gewicht?' },
  { id: 'daily', title: 'Wie aktiv ist dein Alltag?', lead: 'Auch was du neben dem Training tust, zählt.' },
  { id: 'care', title: 'Ist deine Vorsorge aktuell?' },
]
const T_BODY: FactTopic[] = ['body', 'food', 'health', 'supp', 'skin', 'aging']

function StepsView() {
  const date = useUi((s) => s.date)
  const rows = useDaily(date, 30)
  const b = useBody(date)
  const goal = useSettings((s) => s.manual.stepGoal) ?? 10000
  const a = analyse(METRICS.steps, rows)
  const [lo, hi] = stepTarget(b?.age ?? null)
  const vals = rows.map((r) => r.steps).filter((v): v is number => v != null)
  const hit = vals.length ? vals.filter((v) => v >= goal).length / vals.length : null
  const wd = a?.weekday ?? []
  const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
  const weakest = wd.reduce<number | null>((m, v, i) => (v != null && (m == null || v < (wd[m] ?? Infinity)) ? i : m), null)
  const advice: Advice[] = []
  if (a) {
    if (a.mean >= hi) advice.push({ tone: 'good', t: `Ø ${Math.round(a.mean).toLocaleString('de-DE')} Schritte – im Bereich mit dem größten Gesundheitsnutzen (${lo / 1000}–${hi / 1000} Tsd.).` })
    else if (a.mean >= lo) advice.push({ tone: 'good', t: `Ø ${Math.round(a.mean).toLocaleString('de-DE')} – gut. Bis ${hi.toLocaleString('de-DE')} steigt der Nutzen noch.` })
    else advice.push({ tone: 'tip', t: `Ø ${Math.round(a.mean).toLocaleString('de-DE')}. Schon +2000 Schritte am Tag senken das Risiko messbar.` })
    if (weakest != null) advice.push({ tone: 'tip', t: `${WD[weakest]} ist dein schwächster Tag – ein fester Spaziergang hilft.` })
  }
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-2">
        <Kpi k="Ø 30 Tage" v={a?.mean ?? null} />
        <Kpi k="Ziel erreicht" v={hit != null ? hit * 100 : null} unit="%" />
        <Kpi k="Trend pro Woche" v={a?.slopeWeek ?? null} />
      </div>
      <Card title="Nach Wochentag">
        <div className="flex h-20 items-end gap-1.5">
          {wd.map((v, i) => (
            <div key={WD[i]} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-sm" style={{ height: `${v ? Math.max(6, (v / Math.max(...wd.map((x) => x ?? 0), 1)) * 56) : 4}px`, background: i === weakest ? colors.recYellow : colors.strain2 }} />
              <span className="text-[12px] text-label">{WD[i]}</span>
            </div>
          ))}
        </div>
      </Card>
      <AdviceCard list={advice} max={4} />
    </div>
  )
}

/** Fitness-Reiter: Stand (Rang, Verlauf, Ziele) · Rekorde · Körper (Fitness-Alter, Gewicht, Schritte) */
export function Fitness() {
  const [sub, setSub] = useState<Sub>('points')
  const setTab = useUi((s) => s.setTab)
  const hasFloors = useHasFloors()
  useEffect(
    () =>
      onOpenUi('goals', () => {
        setTab('age')
        setSub('points')
        setTimeout(() => document.getElementById('goals')?.scrollIntoView({ block: 'center' }), 400)
      }),
    [setTab],
  )
  useEffect(() => onOpenUi('body', () => (setTab('age'), setSub('body'))), [setTab])
  return (
    <div className="space-y-2.5">
      <SubTabs value={sub} options={(['points', 'records', 'body'] as Sub[]).map((v) => ({ v, t: LABEL[v] }))} onChange={setSub} />
      {sub === 'points' ? (
        <Points />
      ) : sub === 'records' ? (
        <Records />
      ) : (
        <Sections
          page="body"
          chapters={CHAPTERS}
          items={[
          { id: 'age', ch: 'age', title: 'Fitness-Alter', node: <FitnessAge /> },
          { id: 'weight', ch: 'weight', title: 'Gewicht', node: <WIDGETS.weight.Comp /> },
          { id: 'weightClass', ch: 'weight', title: 'Gewicht zur Größe', node: <WeightClassCard /> },
          hasFloors && { id: 'floors', ch: 'daily', title: 'Etagen', node: <WIDGETS.floors.Comp /> },
          { id: 'steps', ch: 'daily', title: 'Schritte', hint: '30 Tage und Wochentage', more: true, node: <StepsView /> },
          { id: 'kcal', ch: 'daily', title: 'Kalorien', hint: 'aktiv, passiv und Durchschnitte', more: true, node: <KcalView /> },
          { id: 'labs', ch: 'care', title: 'Laborwerte', node: <LabsCard /> },
          { id: 'vaccines', ch: 'care', title: 'Impfungen', node: <VaccineCard /> },
          { id: 'fact', title: 'Wissen', node: <FactCard slot="body" topics={T_BODY} /> },
          { id: 'verse', title: 'Vers', last: true, node: <VerseLine th={['body', 'discipline']} /> },
        ]}
        />
      )}
    </div>
  )
}
