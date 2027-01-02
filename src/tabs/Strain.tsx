import { FactCard } from '../components/FactCard'
import type { FactTopic } from '../lib/facts'
import { DutyCard } from '../components/extras/DutyCard'
import { OutdoorCard } from '../components/extras/OutdoorCard'
import { YearAgoCard } from '../components/extras/YearAgoCard'
import { EffectCard } from '../components/extras/EffectCard'
import { GearCard } from '../components/extras/Smart'
import { StabiCard } from '../components/extras/StabiCard'
import { TrainerCard, TreadmillCard } from '../components/extras/IndoorCard'
import { FitnessFormCard } from '../components/FitnessForm'
import { ZonesCard } from '../components/ZonesCard'
import { TrainingCoach, TrainingFeed } from '../coach/TrainingCoach'
import { WeekStory } from '../coach/WeekStory'
import { CoachList } from '../coach/CoachNote'
import { PageAdvice } from '../components/extras/Advice'
import { StrainRecoveryCard } from '../components/PairCharts'
import { MonthCard } from '../components/Findings'
import { Sections } from '../components/Sections'
import { WeekSummary } from '../components/WeekSummary'
import { useState } from 'react'
import { PeriodView } from '../components/Period'
import { LeagueCard } from '../components/League'
import { SayLine } from '../components/lumo/SayLine'
import { CriticalSpeedCard } from '../components/CriticalSpeedCard'
import { RideAnalysis, RunEconomy, RunTimes } from '../components/SportPredict'
import { SubTabs } from '../components/SubTabs'
import { useIntervals } from '../api/queries'
import { SPORT_RE } from '../utils/sport'
import { SportAdvice, SportForm, SportIntensity, SportJudge, SportPower, SportVolume, useSport } from '../components/SportParts'
import { LoadScience } from '../components/LoadScience'
import { useDayActivities, useDayMetrics, useSportZones, useWellnessDay } from '../api/queries'
import { activityLoad, type Activity } from '../utils/biometricsEngine'
import { ActivityList } from '../components/ActivityList'
import { Card } from '../components/Card'
import { useStop } from '../components/extras/hooks'
import { SuggestionCard } from '../components/extras/SuggestionCard'
import { Aurora } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { TrackMap } from '../components/TrackMap'
import { ZoneBars } from '../components/ZoneBars'
import { de1, typeDe } from '../lib/format'
import { useUi } from '../store/uiStore'
import { useShifts } from '../store/shiftStore'
import { Trends } from './Trends'
import { colors, recoveryColor } from '../theme/tokens'

/** Zeit je Pulszone; Sportarten mit anderen Zonengrenzen bleiben getrennt, sonst stünde die Zeit unter falschen Pulswerten */
function zoneGroups(acts: Activity[]) {
  const out: { key: string; bounds: number[] | null; types: string[]; secs: number[] }[] = []
  for (const a of acts) {
    if (!a.hrZoneSecs?.length) continue
    const key = a.hrZones?.join() ?? ''
    let g = out.find((x) => x.key === key)
    if (!g) out.push((g = { key, bounds: a.hrZones ?? null, types: [], secs: [] }))
    if (!g.types.includes(a.type)) g.types.push(a.type)
    for (let i = 0; i < a.hrZoneSecs.length; i++) g.secs[i] = (g.secs[i] ?? 0) + (a.hrZoneSecs[i] ?? 0)
  }
  return out
}

function StrainDay() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const m = useDayMetrics(date)
  const acts = useDayActivities(date)
  const w = useWellnessDay(date)
  const dayLoad = acts.reduce((x, a) => x + (activityLoad(a) ?? 0), 0)
  const sz = useSportZones(acts.find((a) => a.hrZoneSecs)?.type ?? acts[0]?.type)
  const zones = zoneGroups(acts)
  const t = m?.target
  const stop = useStop(date)
  const state = !m || !t ? null : stop ? 'Für heute genug.' : m.strain < t[0] ? `Noch ${de1(t[0] - m.strain)} bis zum Zielbereich.` : m.trainStrain > t[1] ? 'Über dem Ziel – Erholung einplanen.' : m.strain > t[1] ? 'Durch Alltagsschritte über dem Ziel, nicht durch Training.' : 'Im Zielbereich.'
  return (
    <div className="space-y-2.5">
      <Card className="overflow-hidden" onClick={() => openInfo('strain')}>
        <Aurora color={colors.strain} />
        <div className="relative flex flex-col items-center">
          <Ring
            progress={m ? m.strain / 21 : null}
            color={colors.strain}
            value="–"
            count={m ? { n: m.strain, fmt: de1 } : undefined}
            label="Tageslast (0–21)"
            size={180}
            stroke={13}
            band={t ? [t[0] / 21, t[1] / 21] : null}
          />
          {t && m?.recovery != null && (
            <p className="mt-3 text-center text-sm">
              Ziel <span className="num">{de1(t[0])}–{de1(t[1])}</span> bei Erholung{' '}
              <span className="num" style={{ color: recoveryColor(m.recovery) }}>{m.recovery} %</span>
              <br />
              <span className="text-label">{state}</span>
            </p>
          )}
          {m && m.stepLoad >= 0.5 && (
            <p className="mt-2 text-center text-[13px] text-label">
              Last: Training <span className="num">{Math.round(dayLoad)}</span> + Schritte <span className="num">{Math.round(m.stepLoad)}</span>
            </p>
          )}
          {!t && <p className="mt-3 text-sm text-label">Ziel-Tageslast braucht einen Erholungswert.</p>}
        </div>
        <CoachList
          items={[
            { k: 'strain', v: m && m.strain > 0 ? m.strain : null, show: m ? de1(m.strain) : '' },
            { k: 'load', v: dayLoad || null, show: String(Math.round(dayLoad)) },
            { k: 'ctl', v: w?.ctl, show: w?.ctl != null ? String(Math.round(w.ctl)) : '' },
            { k: 'atl', v: w?.atl, show: w?.atl != null ? String(Math.round(w.atl)) : '' },
            { k: 'tsb', v: w?.ctl != null && w?.atl != null ? w.ctl - w.atl : null, show: w?.ctl != null && w?.atl != null ? String(Math.round(w.ctl - w.atl)) : '' },
            { k: 'rampRate', v: w?.rampRate, show: w?.rampRate != null ? de1(w.rampRate) : '' },
            { k: 'eftp', v: w?.eftp, show: w?.eftp != null ? `${Math.round(w.eftp)} W` : '' },
          ]}
        />
      </Card>
      <Card title="Herzfrequenz-Zonen heute">
        {zones.length === 0 && <ZoneBars secs={null} />}
        <div className="space-y-4">
          {zones.map((z) => (
            <div key={z.key}>
              {zones.length > 1 && <p className="mb-1.5 text-[13px] font-semibold">{z.types.map(typeDe).join(', ')}</p>}
              <ZoneBars secs={z.secs} bounds={z.bounds ?? sz?.hrZones} names={sz?.hrZoneNames} unit="bpm" />
            </div>
          ))}
        </div>
      </Card>
      <ActivityList acts={acts} />
    </div>
  )
}

const T_LOAD: FactTopic[] = ['load', 'food', 'weather']
const T_RUN: FactTopic[] = ['run']
const T_RIDE: FactTopic[] = ['ride']
const T_STR: FactTopic[] = ['strength']

const CHAPTERS = [
  { id: 'today', title: 'Was ist heute drin?' },
  { id: 'week', title: 'Wie läuft deine Woche?' },
  { id: 'duty', title: 'Passt das zu deinem Dienst?', lead: 'Dienst und Training zählen hier zusammen.' },
  { id: 'recent', title: 'Was hast du zuletzt trainiert?' },
  { id: 'effect', title: 'Macht dich das fitter?', lead: 'Training hebt die Fitness langsam und die Ermüdung schnell. Die Form ist der Unterschied.' },
  { id: 'care', title: 'Was hält dich gesund?' },
]
const SPORT_CHAPTERS = [
  { id: 'level', title: 'Wo stehst du?' },
  { id: 'goal', title: 'Was kannst du schaffen?' },
  { id: 'style', title: 'Wie ist dein Laufstil?' },
  { id: 'volume', title: 'Wie viel trainierst du?', lead: 'Die Werte sind ein Schnitt pro Woche aus den letzten vier Wochen, Prozent zeigen den Abstand zu den vier Wochen davor.' },
  { id: 'better', title: 'Was bringt dich weiter?' },
]

/** Laufen, Rad oder Kraft: Stand, Ziel, Umfang, nächster Schritt */
function SportPage({ sport }: { sport: Exclude<Sub, 'all'> }) {
  const d = useSport(sport)
  const run = sport === 'run'
  const endurance = sport !== 'strength'
  return (
    <Sections
      page={sport}
      title={LABEL[sport]}
      chapters={SPORT_CHAPTERS}
      items={[
        endurance && { id: 'lumo', ch: 'level', title: 'Einordnung', node: <Card><SayLine ctx={sport} /></Card> },
        endurance && { id: 'league', ch: 'level', title: `Rang ${LABEL[sport]}`, node: <LeagueCard d={sport} big /> },
        endurance && { id: 'form', ch: 'level', title: 'Ausdauerwerte', node: <SportForm d={d} /> },
        run && { id: 'tempo', ch: 'level', title: 'Dein Dauertempo', node: <CriticalSpeedCard /> },
        endurance && { id: 'predict', ch: 'goal', title: run ? 'Zielzeiten' : 'Fahrzeiten', node: run ? <RunTimes /> : <RideAnalysis /> },
        sport === 'ride' && { id: 'power', ch: 'goal', title: 'Leistungskurve und Bestwerte', node: <SportPower d={d} /> },
        endurance && { id: 'indoor', ch: 'goal', title: run ? 'Laufband-Umrechner' : 'Rollentrainer-Umrechner', hint: run ? 'Tempo und Steigung in draußen umrechnen' : 'Watt in Tempo draußen umrechnen', more: true, node: run ? <TreadmillCard /> : <TrainerCard /> },
        run && { id: 'economy', ch: 'style', title: 'Laufökonomie', node: <RunEconomy /> },
        { id: 'stats', ch: 'volume', title: 'Umfang', node: <SportVolume d={d} /> },
        { id: 'values', ch: 'volume', title: 'Einordnung des Umfangs', node: <SportJudge d={d} /> },
        { id: 'advice', ch: 'better', title: 'Verbessern', node: <SportAdvice d={d} /> },
        endurance && { id: 'dist', ch: 'better', title: 'Intensität', node: <SportIntensity d={d} /> },
        !endurance && { id: 'stabi', ch: 'better', title: 'Stabi und Mobility', node: <StabiCard /> },
        { id: 'fact', title: 'Wissen', node: <FactCard slot={sport} topics={run ? T_RUN : endurance ? T_RIDE : T_STR} /> },
      ]}
    />
  )
}

type Sub = 'all' | 'run' | 'ride' | 'strength'
const LABEL: Record<Sub, string> = { all: 'Übersicht', run: 'Laufen', ride: 'Rad', strength: 'Kraft' }

/** Training: Übersicht (Belastung) · Laufen · Radfahren – je mit eigener Liga */
export function Strain() {
  const { data } = useIntervals()
  const [pick, setSub] = useState<Sub>('all')
  const duty = useShifts((s) => s.shifts.length > 0)
  const acts = data?.activities ?? []
  const subs = (['all', 'run', 'ride', 'strength'] as Sub[]).filter((s) => s === 'all' || acts.some((a) => SPORT_RE[s].test(a.type)))
  // gibt es die Sportart nicht mehr, zurück zur Übersicht
  const sub = subs.includes(pick) ? pick : 'all'
  return (
    <div className="space-y-2.5">
      {subs.length > 1 && <SubTabs value={sub} options={subs.map((v) => ({ v, t: LABEL[v] }))} onChange={setSub} />}
      {sub === 'all' ? (
        <Sections
          page="training"
          title="Training"
          chapters={CHAPTERS}
          items={[
          { id: 'coach', ch: 'today', title: 'Einordnung und Limits', node: <TrainingCoach /> },
          { id: 'advice', ch: 'today', title: 'Verbessern', node: <PageAdvice id="strain" /> },
          { id: 'window', ch: 'today', title: 'Bestes Zeitfenster', node: <OutdoorCard /> },
          { id: 'suggest', ch: 'today', title: 'Trainingsidee für heute', hint: 'passend zu Erholung und Limit', more: true, node: <SuggestionCard /> },
          { id: 'week', ch: 'week', title: 'Diese Woche', node: <WeekSummary /> },
          { id: 'story', ch: 'week', title: 'Wochenrückblick', hint: 'deine Woche als Text', more: true, node: <WeekStory /> },
          duty && { id: 'duty', ch: 'duty', title: 'Dienst und Belastung', node: <DutyCard /> },
          { id: 'feed', ch: 'recent', title: 'Letzte Trainings', node: <TrainingFeed n={3} /> },
          { id: 'all', ch: 'recent', title: 'Alle Trainings', hint: 'die letzten 40 mit Einordnung', more: true, node: <TrainingFeed n={40} /> },
          { id: 'yearago', ch: 'recent', title: 'Heute vor einem Jahr', node: <YearAgoCard /> },
          { id: 'map', ch: 'recent', title: 'Deine Landkarte', hint: 'alle Strecken im Freien', more: true, node: <TrackMap /> },
          { id: 'pair', ch: 'effect', title: 'Belastung und Erholung', hint: 'beides nebeneinander', more: true, node: <StrainRecoveryCard /> },
          { id: 'load', ch: 'effect', title: 'Fitness, Ermüdung und Form', node: <FitnessFormCard /> },
          { id: 'zones', ch: 'effect', title: 'Zeit in Zonen', hint: 'wie viel davon locker war und wie viel hart', more: true, node: <ZonesCard /> },
          { id: 'month', ch: 'effect', title: 'Auswertung der letzten 4 Wochen', hint: 'was sich verändert hat', more: true, node: <MonthCard page="training" /> },
          { id: 'effect', ch: 'effect', title: 'Wirkt dein Training?', hint: '4 Wochen bis 1 Jahr', more: true, node: <EffectCard /> },
          { id: 'main', ch: 'effect', title: 'Belastung und Pulszonen', hint: 'Tag, Woche, Monat', more: true, node: <PeriodView metrics={['strain', 'load', 'ctl', 'tsb', 'steps', 'weight']} day={<StrainDay />} extra={(len) => <><LoadScience len={len} /><Trends /></>} /> },
          { id: 'league', ch: 'effect', title: 'Rang Training', hint: 'deine Stufe von 12', more: true, node: <LeagueCard d="training" /> },
          { id: 'stabi', ch: 'care', title: 'Stabi und Mobility', hint: '15 Minuten ohne Geräte für Knie, Hüfte oder Schulter', more: true, node: <StabiCard /> },
          { id: 'gear', ch: 'care', title: 'Ausrüstung', hint: 'Kilometer und Verschleiß', more: true, node: <GearCard /> },
          { id: 'fact', title: 'Wissen', node: <FactCard slot="training" topics={T_LOAD} /> },
        ]}
        />
      ) : (
        <SportPage key={sub} sport={sub} />
      )}
    </div>
  )
}
