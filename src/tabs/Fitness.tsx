import { FactCard } from '../components/FactCard'
import type { FactTopic } from '../lib/facts'
import { VerseLine } from '../components/Faith'
import { useHasFloors } from '../components/extras/HcCard'
import { useEffect, useState } from 'react'
import { onOpenUi } from '../native/bus'
import { Sections } from '../components/Sections'
import { SubTabs } from '../components/SubTabs'
import { WIDGETS } from '../home/widgets'
import { useUi } from '../store/uiStore'
import { FitnessAge } from './FitnessAge'
import { LabsCard, VaccineCard } from '../components/extras/Health'
import { WeightClassCard } from '../components/extras/WeightClassCard'
import { Points } from './Points'
import { Records } from './Records'
import { Report } from './Report'

type Sub = 'points' | 'records' | 'body' | 'report'
const LABEL: Record<Sub, string> = { points: 'Stand', records: 'Rekorde', body: 'Körper', report: 'Bericht' }

const CHAPTERS = [
  { id: 'age', title: 'Wie jung ist dein Körper?' },
  { id: 'weight', title: 'Was macht dein Gewicht?' },
  { id: 'daily', title: 'Wie aktiv ist dein Alltag?', lead: 'Auch was du neben dem Training tust, zählt.' },
  { id: 'care', title: 'Ist deine Vorsorge aktuell?' },
]
const T_BODY: FactTopic[] = ['body', 'food', 'health', 'supp', 'skin', 'aging']

/** Fitness-Reiter: Stand (Rang, Verlauf, Ziele) · Rekorde · Körper (Fitness-Alter, Gewicht, Schritte) · Bericht */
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
  useEffect(() => onOpenUi('report', () => (setTab('age'), setSub('report'))), [setTab])
  useEffect(() => onOpenUi('body', () => (setTab('age'), setSub('body'))), [setTab])
  return (
    <div className="space-y-2.5">
      <SubTabs value={sub} options={(['points', 'records', 'body', 'report'] as Sub[]).map((v) => ({ v, t: LABEL[v] }))} onChange={setSub} />
      {sub === 'points' ? (
        <Points />
      ) : sub === 'records' ? (
        <Records />
      ) : sub === 'report' ? (
        <Report />
      ) : (
        <Sections
          page="body"
          chapters={CHAPTERS}
          items={[
          { id: 'age', ch: 'age', title: 'Fitness-Alter', node: <FitnessAge /> },
          { id: 'weight', ch: 'weight', title: 'Gewicht', node: <WIDGETS.weight.Comp /> },
          { id: 'weightClass', ch: 'weight', title: 'Gewicht zur Größe', node: <WeightClassCard /> },
          hasFloors && { id: 'floors', ch: 'daily', title: 'Etagen', node: <WIDGETS.floors.Comp /> },
          { id: 'steps', ch: 'daily', title: 'Schritte', node: <WIDGETS.steps.Comp /> },
          { id: 'kcal', ch: 'daily', title: 'Kalorien', node: <WIDGETS.kcal.Comp /> },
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
