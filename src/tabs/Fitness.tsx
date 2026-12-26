import { FactCard } from '../components/FactCard'
import type { FactTopic } from '../lib/facts'
import { VerseLine } from '../components/Faith'
import { addDaysIso } from '../utils/biometricsEngine'
import { CoachView } from '../coach/CoachNote'
import { judge } from '../coach/judge'
import { WEEKLY } from '../coach/metrics'
import { useHasFloors } from '../components/extras/HcCard'
import { AdviceCard } from '../components/extras/Advice'
import { ChartBox } from '../components/ChartBox'
import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { isoDay } from '../api/intervals'
import { useBody, useDaily, useIntervals } from '../api/queries'
import { Card } from '../components/Card'
import { onOpenUi } from '../native/bus'
import { Sections } from '../components/Sections'
import { SubTabs } from '../components/SubTabs'
import { WIDGETS } from '../home/widgets'
import { BAR_TIP } from '../components/chartTip'
import { analyse, METRICS } from '../lib/metricDefs'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { sportAdvice, sportStats, SPORT_RE, stepTarget, type Advice, type SportId } from '../utils/sport'
import { FitnessAge } from './FitnessAge'
import { KcalView } from '../components/extras/Kcal'
import { Points } from './Points'
import { Records } from './Records'
import { PowerCurveCard } from '../components/PowerCurve'

type Sub = 'points' | 'records' | 'body'
const LABEL: Record<Sub, string> = { points: 'Stand', records: 'Rekorde', body: 'Körper' }
const d1 = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('de-DE') : v.toFixed(1).replace('.', ','))

function AdviceList({ list }: { list: Advice[] }) {
  return <AdviceCard list={list} max={4} />
}

function Kpi({ k, v, prev, unit = '' }: { k: string; v: number | null; prev?: number | null; unit?: string }) {
  const delta = v != null && prev != null && prev > 0 ? (v - prev) / prev : null
  return (
    <div className="rounded-xl border border-line px-2 py-2">
      <p className="text-[12px] leading-tight break-words hyphens-auto text-label">{k}</p>
      <p className="num text-base">
        {v != null ? d1(v) : '–'}
        <span className="ml-0.5 text-[12px] text-label">{unit}</span>
      </p>
      {delta != null && Math.abs(delta) >= 0.01 && (
        <p className="text-[12px]" style={{ color: delta > 0 ? colors.recGreen : colors.recRed }}>
          {delta > 0 ? '+' : '−'}
          {Math.round(Math.abs(delta) * 100)} %
        </p>
      )}
    </div>
  )
}

const T_BODY: FactTopic[] = ['body', 'food']

export function SportView({ sport }: { sport: SportId }) {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const b = useBody(date)
  const end = isoDay(date)
  const s = useMemo(() => sportStats(data?.activities ?? [], sport, end), [data, sport, end])
  const coach = useMemo(() => {
    const y = sportStats(data?.activities ?? [], sport, end, 52)
    const old = y.weeks.slice(0, -4)
    const from = addDaysIso(end, -365)
    const acts = (data?.activities ?? []).filter((a) => SPORT_RE[sport].test(a.type) && a.date >= from && a.date < addDaysIso(end, -28))
    const j = (k: string, v: number | null, h: (number | null)[]) => ({ k, j: judge(WEEKLY[k], v, h) })
    return [
      j('wkN', s.perWeek.n, old.map((w) => w.n)),
      j('wkH', s.perWeek.h, old.map((w) => w.h)),
      ...(sport !== 'strength' ? [j('wkKm', s.perWeek.km, old.map((w) => w.km))] : []),
      ...(sport !== 'strength' ? [j('ef', s.ef, acts.map((a) => a.ef ?? null))] : []),
      ...(sport !== 'strength' ? [j('decoupling', s.decoupling, acts.filter((a) => (a.durationSec ?? 0) >= 3600).map((a) => a.decoupling ?? null))] : []),
    ]
  }, [data, sport, end, s])
  const advice = sportAdvice(s, sport)
  const weeks = s.weeks.map((w) => ({ l: `${w.start.slice(8, 10)}.${w.start.slice(5, 7)}`, h: Math.round(w.h * 10) / 10 }))
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Kpi k="Einheiten" v={s.perWeek.n} prev={s.prevWeek.n} />
        <Kpi k="Stunden" v={s.perWeek.h} prev={s.prevWeek.h} unit="h" />
        {sport === 'strength' ? <Kpi k="Gesamt" v={s.total} /> : <Kpi k="Kilometer" v={s.perWeek.km} prev={s.prevWeek.km} unit="km" />}
        {sport === 'ride' && (
          <>
            <Kpi k="eFTP" v={b?.eftp ?? null} unit="W" />
            <Kpi k="W/kg" v={b?.eftp && b.weight ? b.eftp / b.weight : null} />
          </>
        )}
        {sport !== 'strength' && <Kpi k={sport === 'ride' ? 'Effizienz (NP/HF)' : 'Effizienz'} v={s.ef} prev={s.efPrev} />}
        {sport !== 'strength' && <Kpi k="VO₂max" v={b?.vo2.best ?? null} unit="ml/kg" />}
        {sport !== 'strength' && s.decoupling != null && <Kpi k="Entkopplung" v={s.decoupling} unit="%" />}
        {sport !== 'strength' && s.cadence != null && <Kpi k={sport === 'ride' ? 'Ø Trittfrequenz' : 'Ø Schrittfrequenz'} v={s.cadence} unit={sport === 'ride' ? 'U/min' : 'spm'} />}
      </div>
      <p className="paper -mt-1 text-[12px] text-label">Einheiten, Stunden und Kilometer: Schnitt pro Woche der letzten 4 Wochen, Prozent im Vergleich zu den 4 Wochen davor.</p>
      <AdviceList list={advice} />
      <Card title="Analyse">
        <div className="space-y-2.5">
          {coach.map(({ k, j }) =>
            j ? (
              <div key={k}>
                <p className="text-[13px] font-semibold">{WEEKLY[k].label}</p>
                <CoachView j={j} compact />
              </div>
            ) : null,
          )}
        </div>
        <p className="mt-2 text-[12px] text-label">Letzte 4 Wochen im Vergleich mit deinen Wochen im Jahr davor</p>
      </Card>
      {sport === 'ride' && <PowerCurveCard weight={b?.weight ?? null} />}
      <Card title="Umfang pro Woche">
        <ChartBox h={112} label="Umfang pro Woche">
          <ResponsiveContainer>
            <BarChart data={weeks} margin={{ top: 4, right: 0, bottom: 0, left: -28 }}>
              <XAxis dataKey="l" tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} interval={2} />
              <YAxis tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip {...BAR_TIP} formatter={(v) => [`${d1(Number(v))} h`, 'Woche']} />
              <Bar dataKey="h" fill={colors.strain} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
      </Card>
      {sport !== 'strength' && s.dist.model !== 'zu wenig Daten' && (
        <Card title={`Intensität 4 Wochen · ${s.dist.model}`}>
          <div className="flex h-2.5 overflow-hidden rounded-full">
            <div style={{ width: `${s.dist.low * 100}%`, background: colors.recGreen }} />
            <div style={{ width: `${s.dist.mid * 100}%`, background: colors.recYellow }} />
            <div style={{ width: `${s.dist.high * 100}%`, background: colors.recRed }} />
          </div>
          <p className="mt-1 text-xs text-label">
            locker {Math.round(s.dist.low * 100)} % · mittel {Math.round(s.dist.mid * 100)} % · hart {Math.round(s.dist.high * 100)} %
          </p>
        </Card>
      )}
    </div>
  )
}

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
    <div className="space-y-3">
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
  return (
    <div className="space-y-3">
      <SubTabs value={sub} options={(['points', 'records', 'body'] as Sub[]).map((v) => ({ v, t: LABEL[v] }))} onChange={setSub} />
      {sub === 'points' ? (
        <Points />
      ) : sub === 'records' ? (
        <Records />
      ) : (
        <Sections
          page="body"
          items={[
            { id: 'weight', title: 'Gewicht', node: <WIDGETS.weight.Comp /> },
            hasFloors && { id: 'floors', title: 'Etagen', node: <WIDGETS.floors.Comp /> },
            { id: 'age', title: 'Fitness-Alter', node: <FitnessAge /> },
            { id: 'fact', title: 'Wissen', node: <FactCard slot="body" topics={T_BODY} /> },
            { id: 'kcal', title: 'Kalorien', hint: 'aktiv, passiv und Durchschnitte', more: true, node: <KcalView /> },
            { id: 'steps', title: 'Schritte', hint: '30 Tage und Wochentage', more: true, node: <StepsView /> },
            { id: 'verse', title: 'Vers', last: true, node: <VerseLine th={['body', 'discipline']} /> },
          ]}
        />
      )}
    </div>
  )
}
