import { go, type Goal } from '../lib/go'
// oxlint-disable react/only-export-components -- Hook und die Teile, die ihn zeigen, gehören zusammen
import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { isoDay } from '../api/intervals'
import { useBody, useIntervals } from '../api/queries'
import { CoachView } from '../coach/CoachNote'
import { judge } from '../coach/judge'
import { WEEKLY } from '../coach/metrics'
import { useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { addDaysIso } from '../utils/biometricsEngine'
import { sportAdvice, sportStats, SPORT_RE, type SportId } from '../utils/sport'
import { Card } from './Card'
import { ChartBox } from './ChartBox'
import { BAR_TIP } from './chartTip'
import { AdviceCard } from './extras/Advice'
import { useAdvise } from './extras/useAdvise'
import { PowerCurveCard } from './PowerCurve'

const d1 = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('de-DE') : v.toFixed(1).replace('.', ','))

export function Kpi({ k, v, prev, unit = '', to }: { k: string; v: number | null; prev?: number | null; unit?: string; to?: Goal }) {
  const delta = v != null && prev != null && prev > 0 ? (v - prev) / prev : null
  return (
    <div {...(to ? go(to) : {})} className={`rounded-xl border border-line bg-line/20 px-2.5 py-1.5 ${to ? 'cursor-pointer active:bg-line' : ''}`}>
      <p className="text-[12px] leading-tight break-words hyphens-auto text-label">{k}</p>
      <p className="flex flex-wrap items-baseline gap-x-1.5 text-[12px]">
        <span className="num text-base leading-snug">
          {v != null ? d1(v) : '–'}
          <span className="ml-0.5 inline-block text-[12px] text-label">{unit}</span>
        </span>
        {delta != null && Math.abs(delta) >= 0.01 && (
          <span className="whitespace-nowrap" style={{ color: delta > 0 ? colors.recGreen : colors.recRed }}>
            {delta > 0 ? '+' : '−'}
            {Math.round(Math.abs(delta) * 100)} %
          </span>
        )}
      </p>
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
      <Kpi to="vo2" k="VO₂max" v={b?.vo2.list.some((e) => e.key === 'watch' || e.key === 'train') ? b.vo2.best : null} unit="ml/kg/min" />
      {sport === 'ride' && <Kpi to="eftp" k="eFTP" v={b?.eftp ?? null} unit="W" />}
      {sport === 'ride' && <Kpi to="power" k="W/kg" v={b?.eftp && b.weight ? b.eftp / b.weight : null} />}
      <Kpi to={sport === 'ride' ? 'power' : 'pace'} k={sport === 'ride' ? 'Effizienz (NP/HF)' : 'Effizienz'} v={s.ef} prev={s.efPrev} />
      {s.decoupling != null && <Kpi to={sport === 'ride' ? 'power' : 'pace'} k="Entkopplung" v={s.decoupling} unit="%" />}
      {s.cadence != null && <Kpi to={sport === 'ride' ? 'ride' : 'pace'} k={sport === 'ride' ? 'Trittfrequenz' : 'Schritte'} v={s.cadence} unit={sport === 'ride' ? 'U/min' : '/min'} />}
    </div>
  )
}

export function SportPower({ d: { b } }: D) {
  return (
    <div className="space-y-2.5">
      <PowerCurveCard weight={b?.weight ?? null} />
    </div>
  )
}

export function SportVolume({ d: { sport, s } }: D) {
  const weeks = s.weeks.map((w) => ({ l: `${w.start.slice(8, 10)}.${w.start.slice(5, 7)}`, h: Math.round(w.h * 10) / 10 }))
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-2">
        <Kpi to={sport} k="Einheiten" v={s.perWeek.n} prev={s.prevWeek.n} />
        <Kpi to={sport} k="Stunden" v={s.perWeek.h} prev={s.prevWeek.h} unit="h" />
        {sport === 'strength' ? <Kpi to={sport} k="Gesamt" v={s.total} /> : <Kpi to={sport} k="Kilometer" v={s.perWeek.km} prev={s.prevWeek.km} unit="km" />}
      </div>
      <Card to={sport} title="Stunden pro Woche">
        <ChartBox h={112} label="Stunden pro Woche">
          <ResponsiveContainer>
            <BarChart data={weeks} margin={{ top: 4, right: 0, bottom: 0, left: -28 }}>
              <XAxis dataKey="l" tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} interval={2} />
              <CartesianGrid stroke={colors.line} vertical={false} strokeDasharray="2 4" />
              <YAxis tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => String(v).replace('.', ',')} />
              <Tooltip {...BAR_TIP} formatter={(v) => [`${d1(Number(v))} h`, 'Woche']} />
              {/* laufende Woche kräftig, frühere heller */}
              <Bar dataKey="h" radius={[1.5, 1.5, 0, 0]}>
                {weeks.map((w, i) => (
                  <Cell key={w.l} fill={i === weeks.length - 1 ? colors.strain : alpha(colors.strain, 48)} />
                ))}
              </Bar>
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
      <div className="space-y-2.5">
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
  // in einer Pause, am Tageslimit und beim Zurückblättern bleiben nur die Feststellungen
  const advise = useAdvise(useUi((x) => x.date))
  return <AdviceCard list={sportAdvice(s, sport).filter((a) => advise || a.tone !== 'tip')} max={4} />
}

export function SportIntensity({ d: { s } }: D) {
  if (s.dist.model === 'zu wenig Daten') return null
  return (
    <Card to="zones" title={`Intensität der letzten 4 Wochen: ${s.dist.model}`}>
      <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full" aria-hidden>
        <div style={{ width: `${s.dist.low * 100}%`, background: colors.recGreen }} />
        <div style={{ width: `${s.dist.mid * 100}%`, background: colors.recYellow }} />
        <div style={{ width: `${s.dist.high * 100}%`, background: colors.recRed }} />
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-label">
        {([['locker', s.dist.low, colors.recGreen], ['mittel', s.dist.mid, colors.recYellow], ['hart', s.dist.high, colors.recRed]] as const).map(([t, v, c]) => (
          <span key={t} className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full" style={{ background: c }} aria-hidden />
            {t} <span className="num text-text">{Math.round(v * 100)} %</span>
          </span>
        ))}
      </p>
    </Card>
  )
}
