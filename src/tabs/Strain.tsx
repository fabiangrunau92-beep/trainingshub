import { FactCard } from '../components/FactCard'
import type { FactTopic } from '../lib/facts'
import { DutyCard } from '../components/extras/DutyCard'
import { EffectCard } from '../components/extras/EffectCard'
import { GearCard } from '../components/extras/Smart'
import { StabiCard } from '../components/extras/StabiCard'
import { TrainerCard, TreadmillCard } from '../components/extras/IndoorCard'
import { LoadCard, TrainingCoach, TrainingFeed } from '../coach/TrainingCoach'
import { WeekStory } from '../coach/WeekStory'
import { CoachList } from '../coach/CoachNote'
import { PageAdvice } from '../components/extras/Advice'
import { MonthCard } from '../components/Findings'
import { Sections } from '../components/Sections'
import { WeekSummary } from '../components/WeekSummary'
import { useState } from 'react'
import { PeriodView } from '../components/Period'
import { LeagueCard } from '../components/League'
import { SayLine } from '../components/lumo/SayLine'
import { RideAnalysis, RunAnalysis } from '../components/SportPredict'
import { SubTabs } from '../components/SubTabs'
import { useIntervals } from '../api/queries'
import { SPORT_RE } from '../utils/sport'
import { SportView } from './Fitness'
import { LoadScience } from '../components/LoadScience'
import { useDayActivities, useDayMetrics, useSportZones, useWellnessDay } from '../api/queries'
import { activityLoad } from '../utils/biometricsEngine'
import { ActivityList } from '../components/ActivityList'
import { Card } from '../components/Card'
import { useStop } from '../components/extras/hooks'
import { SuggestionCard } from '../components/extras/SuggestionCard'
import { Aurora } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { JourneyCard } from '../components/JourneyCard'
import { TrackMap } from '../components/TrackMap'
import { ZoneBars } from '../components/ZoneBars'
import { de1 } from '../lib/format'
import { useUi } from '../store/uiStore'
import { useShifts } from '../store/shiftStore'
import { Trends } from './Trends'
import { colors, recoveryColor } from '../theme/tokens'

function StrainDay() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const m = useDayMetrics(date)
  const acts = useDayActivities(date)
  const w = useWellnessDay(date)
  const dayLoad = acts.reduce((x, a) => x + (activityLoad(a) ?? 0), 0)
  const zones = acts.reduce<number[]>((z, a) => {
    a.hrZoneSecs?.forEach((s, i) => (z[i] = (z[i] ?? 0) + s))
    return z
  }, [])
  const sz = useSportZones(acts.find((a) => a.hrZoneSecs)?.type ?? acts[0]?.type)
  const t = m?.target
  const stop = useStop(date)
  const state = !m || !t ? null : stop ? 'Für heute genug.' : m.strain < t[0] ? `Noch ${de1(t[0] - m.strain)} bis zum Zielbereich.` : m.trainStrain > t[1] ? 'Über dem Ziel – Erholung einplanen.' : 'Im Zielbereich.'
  return (
    <div className="space-y-3">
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
        <ZoneBars secs={zones.length ? Array.from(zones, (x) => x ?? 0) : null} bounds={acts.find((a) => a.hrZones)?.hrZones ?? sz?.hrZones} names={sz?.hrZoneNames} unit="bpm" />
      </Card>
      <ActivityList acts={acts} />
    </div>
  )
}

const T_LOAD: FactTopic[] = ['load', 'food', 'weather']
const T_RUN: FactTopic[] = ['run']
const T_RIDE: FactTopic[] = ['ride']
const T_STR: FactTopic[] = ['strength']

type Sub = 'all' | 'run' | 'ride' | 'strength'
const LABEL: Record<Sub, string> = { all: 'Übersicht', run: 'Laufen', ride: 'Rad', strength: 'Kraft' }

/** Training: Übersicht (Belastung) · Laufen · Radfahren – je mit eigener Liga */
export function Strain() {
  const { data } = useIntervals()
  const [sub, setSub] = useState<Sub>('all')
  const duty = useShifts((s) => s.shifts.length > 0)
  const acts = data?.activities ?? []
  const subs = (['all', 'run', 'ride', 'strength'] as Sub[]).filter((s) => s === 'all' || acts.some((a) => SPORT_RE[s].test(a.type)))
  return (
    <div className="space-y-3">
      {subs.length > 1 && <SubTabs value={sub} options={subs.map((v) => ({ v, t: LABEL[v] }))} onChange={setSub} />}
      {sub === 'all' ? (
        <Sections
          page="training"
          title="Training"
          items={[
            { id: 'coach', title: 'Einordnung und Limits', node: <TrainingCoach /> },
            { id: 'advice', title: 'Verbessern', node: <PageAdvice id="strain" /> },
            ...(duty ? [{ id: 'duty', title: 'Dienst und Belastung', node: <DutyCard /> }] : []),
            { id: 'week', title: 'Diese Woche', node: <WeekSummary /> },
            { id: 'journey', title: 'Dein Jahr', node: <JourneyCard /> },
            { id: 'story', title: 'Wochenrückblick', node: <WeekStory /> },
            { id: 'month', title: 'Auswertung der letzten 4 Wochen', node: <MonthCard page="training" /> },
            { id: 'fact', title: 'Wissen', node: <FactCard slot="training" topics={T_LOAD} /> },
            { id: 'feed', title: 'Letzte Trainings', node: <TrainingFeed n={3} /> },
            { id: 'load', title: 'Belastung', node: <LoadCard /> },
            { id: 'all', title: 'Alle Trainings', hint: 'die letzten 40 mit Einordnung', more: true, node: <TrainingFeed n={40} /> },
            { id: 'map', title: 'Deine Landkarte', hint: 'alle Strecken im Freien', more: true, node: <TrackMap /> },
            { id: 'effect', title: 'Wirkt dein Training?', hint: '4 und 12 Wochen', more: true, node: <EffectCard /> },
            { id: 'main', title: 'Belastung und Pulszonen', hint: 'Tag, Woche, Monat', more: true, node: <PeriodView metrics={['strain', 'load', 'ctl', 'tsb', 'steps', 'weight']} day={<StrainDay />} extra={(len) => <><LoadScience len={len} /><Trends /></>} /> },
            { id: 'suggest', title: 'Trainingsidee für heute', hint: 'passend zu Erholung und Limit', more: true, node: <SuggestionCard /> },
            { id: 'stabi', title: 'Stabi und Mobility', hint: '15 Minuten ohne Geräte für Knie, Hüfte oder Schulter', more: true, node: <StabiCard /> },
            { id: 'gear', title: 'Ausrüstung', hint: 'Kilometer und Verschleiß', more: true, node: <GearCard /> },
            { id: 'league', title: 'Rang Training', hint: 'deine Stufe von 12', more: true, node: <LeagueCard d="training" /> },
          ]}
        />
      ) : sub === 'strength' ? (
        <div className="space-y-3">
          <SportView sport="strength" />
          <StabiCard />
          <FactCard slot="strength" topics={T_STR} />
        </div>
      ) : (
        <Sections
          key={sub}
          page={sub}
          title={LABEL[sub]}
          items={[
            { id: 'lumo', title: 'Einordnung', node: <Card><SayLine ctx={sub} /></Card> },
            { id: 'fact', title: 'Wissen', node: <FactCard slot={sub} topics={sub === 'run' ? T_RUN : T_RIDE} /> },
            { id: 'league', title: `Rang ${LABEL[sub]}`, node: <LeagueCard d={sub} big /> },
            { id: 'predict', title: sub === 'run' ? 'Zielzeiten & Laufökonomie' : 'Fahrzeiten', node: <div className="space-y-3">{sub === 'run' ? <RunAnalysis /> : <RideAnalysis />}</div> },
            { id: 'stats', title: 'Kennzahlen & Umfang', node: <SportView sport={sub} /> },
            sub === 'run'
              ? { id: 'indoor', title: 'Laufband-Umrechner', hint: 'Tempo und Steigung in draußen umrechnen', more: true, node: <TreadmillCard /> }
              : { id: 'indoor', title: 'Rollentrainer-Umrechner', hint: 'Watt in Tempo draußen umrechnen', more: true, node: <TrainerCard /> },
          ]}
        />
      )}
    </div>
  )
}
