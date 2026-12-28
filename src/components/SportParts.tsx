// oxlint-disable react/only-export-components -- Hook und die Teile, die ihn zeigen, gehören zusammen
import { strideLength } from '../utils/predict'
import { useMemo } from 'react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { isoDay } from '../api/intervals'
import { useBody, useIntervals } from '../api/queries'
import { CoachView } from '../coach/CoachNote'
import { judge } from '../coach/judge'
import { WEEKLY } from '../coach/metrics'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { addDaysIso } from '../utils/biometricsEngine'
import { sportAdvice, sportStats, SPORT_RE, type SportId } from '../utils/sport'
import { Card } from './Card'
import { ChartBox } from './ChartBox'
import { BAR_TIP } from './chartTip'
import { AdviceCard } from './extras/Advice'
import { PowerCurveCard } from './PowerCurve'

const d1 = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('de-DE') : v.toFixed(1).replace('.', ','))

export function Kpi({ k, v, prev, unit = '' }: { k: string; v: number | null; prev?: number | null; unit?: string }) {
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

/** Alle Zahlen einer Sportart, einmal gerechnet und auf die Themen der Seite verteilt */
export function useSport(sport: SportId) {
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
    const j = (k: string, v: number | null, h: (number | null)[], noun: string) => ({ k, j: judge(WEEKLY[k], v, h, noun) })
    return [
      j('wkN', s.perWeek.n, old.map((w) => w.n), 'Wochen'),
      j('wkH', s.perWeek.h, old.map((w) => w.h), 'Wochen'),
      ...(sport !== 'strength'
        ? [
            j('wkKm', s.perWeek.km, old.map((w) => w.km), 'Wochen'),
            j('ef', s.ef, acts.map((a) => a.ef ?? null), 'Einheiten'),
            j('decoupling', s.decoupling, acts.filter((a) => (a.durationSec ?? 0) >= 3600).map((a) => a.decoupling ?? null), 'Einheiten'),
          ]
        : []),
    ]
  }, [data, sport, end, s])
  return { sport, s, b, coach }
}
type D = { d: ReturnType<typeof useSport> }

/** Ausdauerwerte: was du kannst, nicht wie viel du machst */
export function SportForm({ d: { sport, s, b } }: D) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <Kpi k="VO₂max" v={b?.vo2.best ?? null} unit="ml/kg" />
      {sport === 'ride' && <Kpi k="eFTP" v={b?.eftp ?? null} unit="W" />}
      {sport === 'ride' && <Kpi k="W/kg" v={b?.eftp && b.weight ? b.eftp / b.weight : null} />}
      <Kpi k={sport === 'ride' ? 'Effizienz (NP/HF)' : 'Effizienz'} v={s.ef} prev={s.efPrev} />
      {s.decoupling != null && <Kpi k="Entkopplung" v={s.decoupling} unit="%" />}
      {s.cadence != null && <Kpi k={sport === 'ride' ? 'Ø Trittfrequenz' : 'Ø Schrittfrequenz'} v={sport === 'run' ? strideLength(1, s.cadence).spm : s.cadence} unit={sport === 'ride' ? 'U/min' : 'pro min'} />}
    </div>
  )
}

export function SportPower({ d: { b } }: D) {
  return (
    <div className="space-y-3">
      <PowerCurveCard weight={b?.weight ?? null} />
    </div>
  )
}

export function SportVolume({ d: { sport, s } }: D) {
  const weeks = s.weeks.map((w) => ({ l: `${w.start.slice(8, 10)}.${w.start.slice(5, 7)}`, h: Math.round(w.h * 10) / 10 }))
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Kpi k="Einheiten" v={s.perWeek.n} prev={s.prevWeek.n} />
        <Kpi k="Stunden" v={s.perWeek.h} prev={s.prevWeek.h} unit="h" />
        {sport === 'strength' ? <Kpi k="Gesamt" v={s.total} /> : <Kpi k="Kilometer" v={s.perWeek.km} prev={s.prevWeek.km} unit="km" />}
      </div>
      <Card title="Stunden pro Woche">
        <ChartBox h={112} label="Stunden pro Woche">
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
    </div>
  )
}

export function SportJudge({ d: { coach } }: D) {
  return (
    <Card title="Verglichen mit deinem letzten Jahr">
      <div className="space-y-3">
        {coach.map(({ k, j }) =>
          j ? (
            <div key={k}>
              <p className="flex items-baseline justify-between gap-2 text-[13px] font-semibold">
                {WEEKLY[k].label}
                {j.vs && <span className="shrink-0 text-[12px] font-normal text-label">{j.vs}</span>}
              </p>
              <CoachView j={j} compact />
            </div>
          ) : null,
        )}
      </div>
    </Card>
  )
}

export function SportAdvice({ d: { s, sport } }: D) {
  return <AdviceCard list={sportAdvice(s, sport)} max={4} />
}

export function SportIntensity({ d: { s } }: D) {
  if (s.dist.model === 'zu wenig Daten') return null
  return (
    <Card title={`Intensität der letzten 4 Wochen: ${s.dist.model}`}>
      <div className="flex h-2.5 overflow-hidden rounded-full">
        <div style={{ width: `${s.dist.low * 100}%`, background: colors.recGreen }} />
        <div style={{ width: `${s.dist.mid * 100}%`, background: colors.recYellow }} />
        <div style={{ width: `${s.dist.high * 100}%`, background: colors.recRed }} />
      </div>
      <p className="mt-1.5 text-[13px] text-label">
        {Math.round(s.dist.low * 100)} % locker, {Math.round(s.dist.mid * 100)} % mittel, {Math.round(s.dist.high * 100)} % hart
      </p>
    </Card>
  )
}
