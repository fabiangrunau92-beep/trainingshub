import { useMemo, useState } from 'react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CheckCircle2, Lightbulb, TriangleAlert } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useBody, useDaily, useIntervals } from '../api/queries'
import { Card } from '../components/Card'
import { Goals } from '../components/extras/Goals'
import { BAR_TIP } from '../components/chartTip'
import { tick } from '../lib/haptics'
import { analyse, METRICS } from '../lib/metricDefs'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { sportAdvice, sportStats, SPORT_RE, stepTarget, type Advice, type SportId } from '../utils/sport'
import { FitnessAge } from './FitnessAge'
import { Points } from './Points'
import { Records } from './Records'
import { PowerCurveCard } from '../components/PowerCurve'

type Sub = 'age' | 'points' | 'goals' | 'records' | SportId | 'steps'
const LABEL: Record<Sub, string> = { points: 'Liga', goals: 'Ziele', records: 'Bestleistungen', age: 'Fitness-Alter', ride: 'Radfahren', run: 'Laufen', steps: 'Schritte', strength: 'Kraft' }
const d1 = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('de-DE') : v.toFixed(1).replace('.', ','))
const ICON = { good: CheckCircle2, tip: Lightbulb, warn: TriangleAlert }
const ICOL = { good: colors.recGreen, tip: colors.strain2, warn: colors.recYellow }

function AdviceList({ list }: { list: Advice[] }) {
  if (!list.length) return null
  return (
    <Card title="Verbessern">
      <ul className="space-y-2">
        {list.map((a) => {
          const I = ICON[a.tone]
          return (
            <li key={a.t} className="flex gap-2 text-xs leading-snug">
              <I size={14} className="mt-px shrink-0" style={{ color: ICOL[a.tone] }} aria-hidden />
              <span>{a.t}</span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function Kpi({ k, v, prev, unit = '' }: { k: string; v: number | null; prev?: number | null; unit?: string }) {
  const delta = v != null && prev != null && prev > 0 ? (v - prev) / prev : null
  return (
    <div className="rounded-xl border border-line px-2 py-2">
      <p className="text-[11px] text-label">{k}</p>
      <p className="num text-base">
        {v != null ? d1(v) : '–'}
        <span className="ml-0.5 text-[11px] text-label">{unit}</span>
      </p>
      {delta != null && Math.abs(delta) >= 0.01 && (
        <p className="text-[11px]" style={{ color: delta > 0 ? colors.recGreen : colors.recRed }}>
          {delta > 0 ? '+' : '−'}
          {Math.round(Math.abs(delta) * 100)} %
        </p>
      )}
    </div>
  )
}

export function SportView({ sport }: { sport: SportId }) {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const b = useBody(date)
  const end = isoDay(date)
  const s = useMemo(() => sportStats(data?.activities ?? [], sport, end), [data, sport, end])
  const advice = sportAdvice(s, sport)
  const weeks = s.weeks.map((w) => ({ l: `${w.start.slice(8, 10)}.${w.start.slice(5, 7)}`, h: Math.round(w.h * 10) / 10 }))
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Kpi k="Einheiten/Woche" v={s.perWeek.n} prev={s.prevWeek.n} />
        <Kpi k="Stunden/Woche" v={s.perWeek.h} prev={s.prevWeek.h} unit="h" />
        {sport === 'strength' ? <Kpi k="Gesamt" v={s.total} /> : <Kpi k="km/Woche" v={s.perWeek.km} prev={s.prevWeek.km} unit="km" />}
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
      <AdviceList list={advice} />
      {sport === 'ride' && <PowerCurveCard weight={b?.weight ?? null} />}
      <Card title="Umfang pro Woche">
        <div className="h-28">
          <ResponsiveContainer>
            <BarChart data={weeks} margin={{ top: 4, right: 0, bottom: 0, left: -28 }}>
              <XAxis dataKey="l" tick={{ fill: colors.label, fontSize: 9 }} tickLine={false} axisLine={false} interval={2} />
              <YAxis tick={{ fill: colors.label, fontSize: 9 }} tickLine={false} axisLine={false} />
              <Tooltip {...BAR_TIP} formatter={(v) => [`${d1(Number(v))} h`, 'Woche']} />
              <Bar dataKey="h" fill={colors.strain} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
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
        <Kpi k="Trend/Woche" v={a?.slopeWeek ?? null} />
      </div>
      <AdviceList list={advice} />
      <Card title="Nach Wochentag">
        <div className="flex h-20 items-end gap-1.5">
          {wd.map((v, i) => (
            <div key={WD[i]} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-sm" style={{ height: `${v ? Math.max(6, (v / Math.max(...wd.map((x) => x ?? 0), 1)) * 56) : 4}px`, background: i === weakest ? colors.recYellow : colors.strain2 }} />
              <span className="text-[10px] text-label">{WD[i]}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

/** Fitness-Reiter: Fitness-Alter + je Sportart Auswertung und Verbesserungen */
export function Fitness() {
  const { data } = useIntervals()
  const [sub, setSub] = useState<Sub>('points')
  const has = (sp: SportId) => (data?.activities ?? []).some((a) => SPORT_RE[sp].test(a.type))
  const subs: Sub[] = ['points', 'goals', 'records', 'age', 'steps', ...(has('strength') ? (['strength'] as Sub[]) : [])]
  return (
    <div className="space-y-3">
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5" data-noswipe role="tablist" aria-label="Bereich">
        {subs.map((s) => (
          <button
            key={s}
            role="tab"
            type="button"
            aria-selected={sub === s}
            onClick={() => (tick(), setSub(s))}
            className={`min-h-9 shrink-0 rounded-md border px-3.5 text-xs font-semibold ${sub === s ? 'border-text bg-text text-bg' : 'border-line text-label'}`}
          >
            {LABEL[s]}
          </button>
        ))}
      </div>
      {sub === 'points' ? <Points /> : sub === 'goals' ? <Goals /> : sub === 'records' ? <Records /> : sub === 'age' ? <FitnessAge /> : sub === 'steps' ? <StepsView /> : <SportView sport={sub} />}
    </div>
  )
}
