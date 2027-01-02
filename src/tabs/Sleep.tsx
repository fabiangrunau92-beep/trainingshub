import { FactCard } from '../components/FactCard'
import type { FactTopic } from '../lib/facts'
import { CoachList } from '../coach/CoachNote'
import { PageAdvice } from '../components/extras/Advice'
import { ChartBox } from '../components/ChartBox'
import { MonthCard } from '../components/Findings'
import { Sections } from '../components/Sections'
import { LeagueCard } from '../components/League'
import { SayLine } from '../components/lumo/SayLine'
import { useSettings } from '../store/settingsStore'
import { wisdomFor } from '../lib/lumoWisdom'
import { isoDay } from '../api/intervals'
import { PeriodView } from '../components/Period'
import { BAR_TIP } from '../components/chartTip'
import { useMemo, useState } from 'react'
import { Bar, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { METRICS } from '../lib/metricDefs'
import { useLastYearRows, yearBefore } from '../lib/useLastYear'
import { useDaily, useDayMetrics, useIntervals, useSeries, useWellnessDay } from '../api/queries'
import { bankMonth, type BankMonth, type SleepBank } from '../utils/sleepBank'
import { SLEEP_BASE_H } from '../utils/biometricsEngine'
import { DayChart } from '../components/DayChart'
import { SleepPerfCard, SleepRhythmCard } from '../components/SleepRhythm'
import { SleepPlanCard } from '../components/SleepPlan'
import { PINK, useTonight } from '../lib/useTonight'
import { Card } from '../components/Card'
import { Aurora } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { Segmented } from '../components/Segmented'
import { toBuckets } from '../utils/buckets'
import { hm } from '../lib/format'
import { useUi } from '../store/uiStore'
import { LINE_S, MITER, alpha, colors, ui } from '../theme/tokens'

/** Saldo in Stunden; ausgeglichen ist 0:00, kein fehlender Wert */
const bal = (h: number) => (Math.round(h * 60) ? hm(h * 3600) : '0:00')
const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const LVL_COL = { gut: colors.recGreen, leicht: ui('#F0A6C8'), deutlich: ui('#E886B4'), hoch: PINK }

/** Schlafkonto über 30 Nächte: Summe, Schnitt gegen Bedarf und das 7-Nächte-Konto im Verlauf */
function BankMonthView({ b }: { b: BankMonth }) {
  const minus = b.sumH < 0
  const known = b.trend.filter((t) => t.v != null)
  const low = known.reduce<(typeof known)[number] | null>((m, t) => (!m || t.v! < m.v! ? t : m), null)
  return (
    <>
      <p className="num text-4xl leading-none" style={{ color: minus ? colors.recYellow : colors.recGreen }}>
        {minus ? '−' : '+'}
        {bal(Math.abs(b.sumH))}
        <span className="ml-1 text-base text-label">h</span>
      </p>
      <p className="mt-1.5 text-xs text-label">Letzte 30 Nächte · {b.span}</p>
      {b.measured < 30 && <p className="mt-0.5 text-xs" style={{ color: colors.recYellow }}>{b.measured} von 30 Nächten gemessen, nur diese zählen</p>}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          ['Schlaf im Schnitt', `${hm(b.avgSleepH * 3600)} h`],
          ['Bedarf im Schnitt', `${hm(b.avgNeedH * 3600)} h`],
          ['Nächte im Soll', `${b.ok}/${b.measured}`],
        ].map(([t, v]) => (
          <div key={t} className="rounded-md bg-line/50 px-1 py-1.5">
            <p className="num text-lg">{v}</p>
            <p className="text-[12px] leading-tight text-label">{t}</p>
          </div>
        ))}
      </div>
      {known.length >= 2 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[12px] text-label">7-Nächte-Konto an jedem Tag, in Stunden</p>
          <DayChart points={b.trend} color={colors.sleep} minSpan={4} height={84} />
          {low && low.v! <= -1 && <p className="mt-2 text-[13px] leading-snug text-label">Am tiefsten stand es am {short(low.date)} mit −{hm(-low.v! * 3600)} h.</p>}
        </div>
      )}
    </>
  )
}

function useBankMonth(): BankMonth | null {
  const day = isoDay(useUi((s) => s.date))
  const { data } = useIntervals()
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? SLEEP_BASE_H
  return useMemo(() => (data ? bankMonth(data.wellness, data.activities, day, goal) : null), [data, day, goal])
}

function SleepBankCard({ b, month }: { b: SleepBank; month: BankMonth | null }) {
  const [pick, setRange] = useState<7 | 30 | null>(null)
  // ohne eine gemessene Nacht in dieser Woche gleich den Monat zeigen
  const range = pick ?? (b.measured ? 7 : 30)
  return (
    <Card title="Schlafkonto" to="sleepH" className="overflow-hidden">
      <div className="mb-3 empty:hidden">
        {month && <Segmented label="Zeitraum Schlafkonto" value={range} onChange={setRange} options={[{ v: 7, t: '7 Nächte' }, { v: 30, t: '30 Nächte' }]} />}
      </div>
      {range === 30 && month ? <BankMonthView b={month} /> : <BankWeekView b={b} />}
    </Card>
  )
}

function BankWeekView({ b }: { b: SleepBank }) {
  const debt = Math.max(0, -b.balanceH)
  const col = LVL_COL[b.level]
  const last7 = b.nights.slice(-7)
  const okN = last7.filter((n) => n.deltaH != null && n.deltaH >= -0.25).length
  const WDS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <p className="num text-4xl leading-none" style={{ color: debt >= 0.1 ? col : colors.recGreen }}>
            {debt >= 0.1 ? '−' : '+'}
            {bal(debt >= 0.1 ? debt : Math.max(0, b.balanceH))}
            <span className="ml-1 text-base text-label">h</span>
          </p>
          <p className="mt-1 text-xs text-label">{debt >= 0.1 ? (debt < 1 ? 'fast ausgeglichen' : debt < 3 ? 'leicht im Minus' : debt < 6 ? 'deutlich im Minus' : 'stark im Minus') : b.balanceH < 0.1 ? 'ausgeglichen' : 'im Plus'}</p>
          <p className="mt-0.5 text-xs text-label">Letzte 7 Nächte · {b.span}</p>
          {b.measured < 7 && (
            <p className="mt-0.5 text-xs" style={{ color: colors.recYellow }}>
              Gemessen: {b.measured} von 7 Nächten, das Konto ist unvollständig
            </p>
          )}
        </div>
        <svg width="74" height="74" viewBox="0 0 74 74" aria-hidden>
          <circle cx="37" cy="37" r="31" fill="none" stroke="var(--color-line)" strokeWidth="7" />
          <circle cx="37" cy="37" r="31" fill="none" stroke={debt >= 0.1 ? col : colors.recGreen} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${Math.max(4, (okN / 7) * 195)} 195`} transform="rotate(-90 37 37)" />
          <text x="37" y="38" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--color-text)">{okN}/7</text>
          <text x="37" y="51" textAnchor="middle" fontSize="11" fill="var(--color-label)">im Soll</text>
        </svg>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center">
        {last7.map((n) => {
          const ok = n.deltaH != null && n.deltaH >= -0.25
          return (
            <div key={n.date} className="flex flex-col items-center gap-1">
              <div className="grid h-8 w-8 place-items-center rounded-full text-[12px] font-semibold" style={{ background: n.deltaH == null ? 'var(--color-line)' : ok ? alpha(colors.recGreen, 20) : alpha(PINK, 20), color: n.deltaH == null ? undefined : ok ? colors.recGreen : PINK }}>
                {n.sleepH != null ? hm(n.sleepH * 3600) : '–'}
              </div>
              <span className="text-[12px] text-label">{WDS[new Date(n.date + 'T12:00:00Z').getUTCDay()]}</span>
            </div>
          )
        })}
      </div>
      {b.payback > 0 && <p className="mt-3 rounded-xl bg-line px-3 py-2 text-xs">Ausgleichen kannst du das mit {b.payback} {b.payback === 1 ? 'Nacht' : 'Nächten'}, in denen du 1 h länger schläfst, oder mit {Math.ceil(debt / 0.5)} Nächten, in denen du 30 Minuten früher ins Bett gehst.</p>}
    </>
  )
}

function SleepDay() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const m = useDayMetrics(date)
  const w = useWellnessDay(date)
  const bank = useTonight()?.bank ?? null
  const month = useBankMonth()
  const line = useSettings((s) => s.manual.sleepGoalH) ?? SLEEP_BASE_H
  const [range, setRange] = useState(7)
  const series = useSeries(date, range)
  const long = range > 45
  const rows = useDaily(date, range)
  const lastRows = useLastYearRows(range)
  const unit = long ? 'week' : 'day'
  // ab 90 Tagen je Säule der Schnitt einer Woche
  const list = toBuckets(series.map((d) => ({ date: d.date, v: d.sleepSecs != null ? d.sleepSecs / 3600 : null })), unit, 'avg', long)
  const pct = new Map(toBuckets(series.map((d) => ({ date: d.date, v: d.sleepPct })), unit, 'avg', long).map((b) => [b.from, b.v]))
  const before = yearBefore(METRICS.sleepH, lastRows, rows.at(-1)?.era, list, unit)
  const bars = list.map((b, i) => ({ label: short(b.from), full: long ? b.full : short(b.from), h: b.v ?? 0, pct: pct.get(b.from) ?? null, prev: before.v?.[i] ?? null }))
  const avgH = (() => {
    const v = series.map((d) => d.sleepSecs).filter((x): x is number => x != null)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length / 3600 : null
  })()

  const versesOn = useSettings((s) => s.verses)
  const nv = wisdomFor(isoDay(date), ['night', 'rest'])
  return (
    <div className="space-y-2.5">
      <Sections
        page="sleep"
        title="Schlaf"
        chapters={CHAPTERS}
        items={[
          { id: 'ring', ch: 'night', title: 'Letzte Nacht', node: (
      <Card className="overflow-hidden" onClick={() => openInfo('sleep')} >
        <Aurora color={colors.sleep} />
        <div className="relative flex items-center gap-4">
          <Ring progress={m?.sleepPct != null ? m.sleepPct / 100 : null} color={colors.sleep} value="–" count={m?.sleepPct != null ? { n: m.sleepPct, fmt: (v) => `${Math.round(v)}%` } : undefined} label="Schlafleistung" size={128} stroke={10} />
          <div className="space-y-2 text-sm">
            <p>
              <span className="label block">Geschlafen</span>
              <span className="num text-lg">{hm(m?.sleepSecs)} h</span>
            </p>
            <p>
              <span className="label block">Bedarf</span>
              <span className="num text-lg">{m ? hm(m.need.totalH * 3600) : '–'} h</span>
            </p>
            {w?.sleepScore != null && (
              <p>
                <span className="label block">Score Uhr</span>
                <span className="num text-lg">{Math.round(w.sleepScore)}</span>
              </p>
            )}
          </div>
        </div>
        <SayLine ctx="sleep" className="relative mt-3" />
      </Card>
          ) },
          { id: 'values', ch: 'night', title: 'Analyse', node: (
      <Card title="Einordnung">
        <CoachList
          items={[
            { k: 'sleepPct', v: m?.sleepPct, show: m?.sleepPct != null ? `${Math.round(m.sleepPct)} %` : '' },
            { k: 'sleepH', v: m?.sleepSecs != null ? m.sleepSecs / 3600 : null, show: `${hm(m?.sleepSecs)} h` },
            { k: 'sleepScore', v: w?.sleepScore, show: w?.sleepScore != null ? String(Math.round(w.sleepScore)) : '' },
            { k: 'avgSleepingHR', v: w?.avgSleepingHR, show: w?.avgSleepingHR != null ? `${Math.round(w.avgSleepingHR)} bpm` : '' },
          ]}
        />
      </Card>
          ) },
          { id: 'plan', ch: 'tonight', title: 'Heute Nacht', node: <SleepPlanCard /> },
          { id: 'advice', ch: 'tonight', title: 'Verbessern', node: <PageAdvice id="sleep" /> },
          bank && (bank.measured > 0 || month) && { id: 'bank', ch: 'account', title: 'Schlafkonto', node: <SleepBankCard b={bank} month={month} /> },
          { id: 'chart', ch: 'account', title: 'Verlauf', hint: '7 Tage bis 1 Jahr', more: true, node: (
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="label">Verlauf · Ø {avgH != null ? hm(avgH * 3600) : '–'} h</h2>
          <Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ v: 7, t: '7 T' }, { v: 30, t: '30 T' }, { v: 90, t: '90 T' }, { v: 365, t: '1 J' }]} />
        </div>
        <ChartBox h={170} label={`Schlafdauer je Nacht mit Linie bei deinem Schlafziel von ${hm(line * 3600)} Stunden`}>
          <ResponsiveContainer>
            <ComposedChart data={bars} margin={{ top: 6, right: 6, bottom: 0, left: -24 }}>
              <XAxis dataKey="label" tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
              <YAxis tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} domain={[0, 10]} ticks={[0, 4, 8, 10]} />
              <Tooltip
                {...BAR_TIP}
                formatter={(v, n) => [v == null ? '–' : `${hm(Number(v) * 3600)} h`, n === 'prev' ? 'Vorjahr' : long ? 'Schlaf im Schnitt' : 'Schlaf']}
                labelFormatter={(l, p) => p?.[0]?.payload?.full ?? l}
              />
              <ReferenceLine y={line} stroke={colors.label} strokeDasharray="3 3" />
              <Bar dataKey="h" radius={[1.5, 1.5, 0, 0]}>
                {bars.map((b) => (
                  <Cell key={b.label} fill={b.pct != null && b.pct >= 85 ? colors.sleep : alpha(colors.sleep, 47)} />
                ))}
              </Bar>
              {before.v && <Line dataKey="prev" stroke={alpha(colors.text, 70)} strokeWidth={LINE_S} strokeLinejoin="miter" strokeMiterlimit={MITER} dot={false} activeDot={false} isAnimationActive={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </ChartBox>
        <p className="mt-2 text-[12px] text-label">Gestrichelt: dein Schlafziel, {hm(line * 3600)} h.{long && ' Jede Säule ist der Schnitt einer Woche.'}{before.v && ' Helle Linie: Vorjahr.'}{before.v && before.other && ' Damals hat eine andere Uhr gemessen.'}</p>
      </Card>
          ) },
          { id: 'rhythm', ch: 'rhythm', title: 'Schlafrhythmus', node: <SleepRhythmCard /> },
          { id: 'month', ch: 'effect', title: 'Auswertung der letzten 4 Wochen', hint: 'was sich verändert hat', more: true, node: <MonthCard page="sleep" /> },
          { id: 'perf', ch: 'effect', title: 'Schlaf und Leistung', hint: 'wie du nach kurzen und langen Nächten trainierst', more: true, node: <SleepPerfCard /> },
          { id: 'league', ch: 'effect', title: 'Rang Schlaf', hint: 'deine Stufe von 12', more: true, node: <LeagueCard d="sleep" /> },
          { id: 'fact', title: 'Wissen', node: <FactCard slot="sleep" topics={T_SLEEP} /> },
          versesOn && { id: 'verse', title: 'Nachtgedanke', last: true, node: (
        <p className="paper mx-auto px-2 pt-1 text-center font-serif text-xs italic text-label">
          „{nv.t}“ <span className="not-italic">frei nach {nv.ref}</span>
        </p>
          ) },
        ]}
      />
    </div>
  )
}

const CHAPTERS = [
  { id: 'night', title: 'Wie war die letzte Nacht?' },
  { id: 'tonight', title: 'Was hilft heute Nacht?' },
  { id: 'account', title: 'Schläfst du genug?', lead: 'Eine kurze Nacht macht wenig aus, entscheidend ist die Summe.' },
  { id: 'rhythm', title: 'Schläfst du regelmäßig?', lead: 'Neben der Dauer zählt, ob die Zeiten zueinander passen.' },
  { id: 'effect', title: 'Was macht das mit dir?', lead: 'So hängen Schlaf, Erholung und Leistung bei dir zusammen.' },
]
const T_SLEEP: FactTopic[] = ['sleep', 'shift']

export function Sleep() {
  return <PeriodView metrics={['sleepH', 'sleepPct', 'sleepScore', 'rhr']} day={<SleepDay />} />
}
