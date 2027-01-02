import { ClashCard } from '../components/extras/IdeaCards'
import { FactCard } from '../components/FactCard'
import type { FactTopic } from '../lib/facts'
import { CoachList } from '../coach/CoachNote'
import { PageAdvice } from '../components/extras/Advice'
import { EnergyDayCard } from '../components/EnergyCourse'
import { DutyCompareCard } from '../components/extras/DutyCompareCard'
import { HcCard } from '../components/extras/HcCard'
import { LearnCard } from '../components/extras/LearnCard'
import { RecoverySleepCard } from '../components/PairCharts'
import { StressDayCard } from '../components/StressDay'
import { MonthCard } from '../components/Findings'
import { Sections } from '../components/Sections'
import { LeagueCard } from '../components/League'
import { SayLine } from '../components/lumo/SayLine'
import { Sparkline } from '../components/Sparkline'
import { PeriodView } from '../components/Period'
import { BodyAnalysis } from '../components/BodyAnalysis'
import { useState } from 'react'
import { useDaily, useDayMetrics, useSeries } from '../api/queries'
import { METRICS } from '../lib/metricDefs'
import { InfoLine } from '../components/Info'
import { useLastYearRows, yearBefore } from '../lib/useLastYear'
import { toBuckets } from '../utils/buckets'
import { isDevice } from '../utils/eras'
import { Card } from '../components/Card'
import { PatternsCard } from '../components/extras/PatternsCard'
import { InsightsCard, ReadinessCard, RecoveryFactors } from '../components/Readiness'
import { Aurora } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { Segmented } from '../components/Segmented'
import { CALM, CALM_WEEK } from '../utils/dayChart'
import { TrendChart, type TrendPoint } from '../components/TrendChart'
import { useShifts } from '../store/shiftStore'
import { useUi } from '../store/uiStore'
import type { Baseline, DayMetrics } from '../utils/biometricsEngine'
import { colors, recoveryColor } from '../theme/tokens'

const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const band = (b: Baseline | null): [number, number] | null => (b ? [b.mean - b.sd, b.mean + b.sd] : null)
const zTxt = (z: number | null) => (z == null ? '–' : Math.abs(z) < 0.05 ? '± 0\u00a0σ' : `${z >= 0 ? '+' : '−'}${Math.abs(z).toFixed(1).replace('.', ',')}\u00a0σ`)

/** HRV und Ruhepuls der letzten 7 Tage nebeneinander, Band = Normalbereich */
function WeekCurves({ series }: { series: DayMetrics[] }) {
  const open = useUi((s) => s.openAnalysis)
  const last = series.at(-1)
  const cols = [
    { id: 'hrv', t: 'HRV', u: 'ms', c: colors.recGreen, v: series.map((d) => d.hrv), b: band(last?.hrvBase ?? null) },
    { id: 'rhr', t: 'Ruhepuls', u: 'bpm', c: colors.recRed, v: series.map((d) => d.restingHR), b: band(last?.rhrBase ?? null) },
  ] as const
  return (
    <Card title="7 Tage mit Normalbereich">
      <div className="grid grid-cols-2 gap-3">
        {cols.map((k) => {
          const n = k.v.filter((x): x is number => x != null)
          return (
            <button key={k.id} type="button" data-analysis={k.id} onClick={() => open(k.id)} className="min-w-0 text-left active:opacity-80">
              <span className="block text-xs text-label">{k.t}</span>
              <span className="mb-1 block text-xs">Schnitt <span className="num">{n.length ? Math.round(n.reduce((a, b) => a + b, 0) / n.length) : '–'}</span> {k.u}</span>
              <Sparkline values={k.v} color={k.c} height={64} band={k.b} />
            </button>
          )
        })}
      </div>
    </Card>
  )
}

function RecoveryDay() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const m = useDayMetrics(date)
  const duty = useShifts((s) => s.shifts.length > 0)
  const [range, setRange] = useState(7)
  const series = useSeries(date, range)
  const series7 = useSeries(date, 7)
  const rows = useDaily(date, range)
  const lastRows = useLastYearRows(range)
  const long = range > 45
  const calm = long ? CALM_WEEK : CALM
  /** Tageswerte, ab 90 Tagen Wochenschnitt; Werte einer früheren Uhr sind grau */
  const pts = (id: 'hrv' | 'rhr' | 'respiration' | 'spO2', b: (d: DayMetrics) => Baseline | null): TrendPoint[] => {
    const era = rows.at(-1)?.era
    const by = new Map(series.map((d) => [d.date, band(b(d))]))
    const unit = long ? 'week' : 'day'
    const list = toBuckets(rows.map((r) => ({ date: r.date, v: METRICS[id].get(r), old: isDevice(id) && r.era !== era })), unit, 'avg', long)
    const prev = yearBefore(METRICS[id], lastRows, era, list, unit).v
    return list.map((x, i) => ({ label: short(x.from), full: long ? x.full.replace('Woche vom ', '') : undefined, value: x.v, old: x.old, band: by.get(x.to) ?? null, prev: prev?.[i] ?? null }))
  }
  // wie die Kurven, mit den Werten aus Health Connect
  const hasResp = rows.some((d) => d.respiration != null)
  const hasSpo2 = rows.some((d) => d.spO2 != null)
  const resp = rows.at(-1)?.respiration ?? null
  const spo2 = rows.at(-1)?.spO2 ?? null
  const col = m?.recovery != null ? recoveryColor(m.recovery) : colors.label

  return (
    <div className="space-y-2.5">
      <Sections
        page="recovery"
        title="Erholung"
        chapters={CHAPTERS}
        items={[
          { id: 'ring', ch: 'now', title: 'Erholung', node: (
      <Card className="overflow-hidden" onClick={() => openInfo('recovery')}>
        <Aurora color={col} />
        <div className="relative flex items-center gap-4">
          <Ring progress={m?.recovery != null ? m.recovery / 100 : null} color={col} value="–" count={m?.recovery != null ? { n: m.recovery, fmt: (v) => `${Math.round(v)}%` } : undefined} label="Erholung" size={128} stroke={10} />
          <div className="space-y-2 text-sm">
            <p><span className="label block">HRV</span><span className="num text-lg">{m?.hrv != null ? Math.round(m.hrv) : '–'} ms</span> <span className="text-xs text-label">{zTxt(m?.hrvZ ?? null)}</span></p>
            <p><span className="label block">Ruhepuls</span><span className="num text-lg">{m?.restingHR != null ? Math.round(m.restingHR) : '–'} bpm</span> <span className="text-xs text-label">{zTxt(m?.rhrZ ?? null)}</span></p>
          </div>
        </div>
        <SayLine ctx="recovery" className="relative mt-3" />
      </Card>
          ) },
          { id: 'values', ch: 'now', title: 'Analyse', node: (
      <Card title="Einordnung">
        <CoachList
          items={[
            { k: 'recovery', v: m?.recovery, show: m?.recovery != null ? `${Math.round(m.recovery)} %` : '' },
            { k: 'hrv', v: m?.hrv, show: m?.hrv != null ? `${Math.round(m.hrv)} ms` : '' },
            { k: 'rhr', v: m?.restingHR, show: m?.restingHR != null ? `${Math.round(m.restingHR)} bpm` : '' },
            { k: 'respiration', v: m?.respiration, show: m?.respiration != null ? `${m.respiration.toFixed(1).replace('.', ',')} /min` : '' },
            { k: 'spO2', v: m?.spO2, show: m?.spO2 != null ? `${Math.round(m.spO2)} %` : '' },
          ]}
        />
      </Card>
          ) },
          { id: 'clash', ch: 'why', title: 'Zwei Werte widersprechen sich', node: <ClashCard /> },
          { id: 'factors', ch: 'why', title: 'Was heute zählt', node: <RecoveryFactors /> },
          { id: 'mini', ch: 'why', title: '7 Tage', node: <WeekCurves series={series7} /> },
          { id: 'pair', ch: 'why', title: 'Erholung und Schlaf', hint: 'beides nebeneinander, 7 Tage', more: true, node: <RecoverySleepCard /> },
          { id: 'trends', ch: 'why', title: 'Kurven', hint: 'HRV und Ruhepuls, 7 Tage bis 1 Jahr', more: true, node: (
            <div className="space-y-2.5">
      <div className="flex justify-end">
        <Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ v: 7, t: '7 T' }, { v: 30, t: '30 T' }, { v: 90, t: '90 T' }, { v: 365, t: '1 J' }]} />
      </div>
      {long && <p className="text-right text-[12px] text-label">Gezeigt ist der Schnitt je Woche.</p>}
      {lastRows.some((r) => r.hrv != null || r.rhr != null) && (
        <InfoLine of="Vorjahr" line="Blasse Linie: Vorjahr">
          <p>{lastRows.some((r) => r.era !== rows.at(-1)?.era) ? 'Im Vorjahr hat eine andere Uhr gemessen. Jede Uhr misst etwas anders, deshalb sagt der Verlauf mehr als der genaue Abstand.' : 'Derselbe Zeitraum vor einem Jahr, gemessen mit derselben Uhr.'}</p>
        </InfoLine>
      )}

      <Card title="HRV mit Normalbereich" help="hrv">
        {m?.hrvTrend && (
          <p className="mb-2 text-xs text-label">
            7-Tage-Schnitt <span className="num text-text">{Math.round(m.hrvTrend.avg7)} ms</span> ·{' '}
            <span style={{ color: m.hrvTrend.status === 'below' ? colors.recRed : m.hrvTrend.status === 'above' ? colors.recGreen : colors.text }}>
              {m.hrvTrend.status === 'below' ? 'unter' : m.hrvTrend.status === 'above' ? 'über' : 'im'} Normalbereich
            </span>{' '}
            ({Math.round(m.hrvTrend.low)}–{Math.round(m.hrvTrend.high)} ms){m.hrvMethod === 'sdnn' ? ' · SDNN' : ' · rMSSD'}
          </p>
        )}
        <TrendChart bridge={long ? 0 : undefined} data={pts('hrv', (d) => d.hrvBase)} color={colors.recGreen} unit="ms" span={calm.hrv} />
      </Card>
      <Card title="Ruhepuls mit Normalbereich" help="rhr">
        <TrendChart bridge={long ? 0 : undefined} data={pts('rhr', (d) => d.rhrBase)} color={colors.recRed} unit="bpm" span={calm.rhr} />
      </Card>
      <div className={`grid grid-cols-2 gap-3 ${hasResp || hasSpo2 ? '' : 'hidden'}`}>
        <Card title="Atemfrequenz" help="resp">
          <p className="num text-2xl">{resp != null ? resp.toFixed(1).replace('.', ',') : '–'}<span className="ml-1 text-xs font-normal text-label">/min</span></p>
          <TrendChart bridge={long ? 0 : undefined} data={pts('respiration', () => null)} color={colors.strain2} unit="/min" span={6} height={110} />
        </Card>
        <Card title="SpO2" help="spo2">
          <p className="num text-2xl">{spo2 != null ? Math.round(spo2) : '–'}<span className="ml-1 text-xs font-normal text-label">%</span></p>
          <TrendChart bridge={long ? 0 : undefined} data={pts('spO2', () => null)} color={colors.sleep} unit="%" span={8} top={100} height={110} />
        </Card>
      </div>
            </div>
          ) },
          { id: 'hc', ch: 'why', title: 'Vom Handy', hint: 'Atmung, Sauerstoff, Puls', more: true, node: <HcCard /> },
          { id: 'energy', ch: 'do', title: 'Energie im Tagesverlauf', node: <EnergyDayCard /> },
          { id: 'stress', ch: 'do', title: 'Stress im Tagesverlauf', node: <StressDayCard /> },
          { id: 'advice', ch: 'do', title: 'Verbessern', node: <PageAdvice id="recovery" /> },
          { id: 'insights', ch: 'do', title: 'Hinweise', node: <InsightsCard /> },
          { id: 'readiness', ch: 'do', title: 'Trainingsbereitschaft', hint: 'Erholung und Form zusammen', more: true, node: <ReadinessCard /> },
          duty && { id: 'duty', ch: 'duty', title: 'Dienste im Vergleich', node: <DutyCompareCard /> },
          { id: 'month', ch: 'trend', title: 'Auswertung der letzten 4 Wochen', hint: 'was sich verändert hat', more: true, node: <MonthCard page="recovery" /> },
          { id: 'patterns', ch: 'trend', title: 'Deine Muster', hint: 'was dir guttut und was bremst', more: true, node: <PatternsCard /> },
          { id: 'learn', ch: 'trend', title: 'Lernt dich kennen', hint: 'wie gut der Wert zu dir passt', more: true, node: <LearnCard /> },
          { id: 'league', ch: 'trend', title: 'Rang Erholung', hint: 'deine Stufe von 12', more: true, node: <LeagueCard d="recovery" /> },
          { id: 'fact', title: 'Wissen', node: <FactCard slot="recovery" topics={T_REC} /> },
        ]}
      />
    </div>
  )
}

const CHAPTERS = [
  { id: 'now', title: 'Wie hoch ist dein Erholungswert?' },
  { id: 'why', title: 'Woran liegt das?', lead: 'Der Wert entsteht aus HRV, Ruhepuls und Schlaf, verglichen mit deinem Normalbereich.' },
  { id: 'do', title: 'Was heißt das für heute?' },
  { id: 'duty', title: 'Welche Rolle spielt der Dienst?' },
  { id: 'trend', title: 'Wohin geht der Trend?', lead: 'Ein einzelner Tag schwankt, vier Wochen zeigen die Richtung.' },
]
const T_REC: FactTopic[] = ['recovery', 'mind', 'mental', 'watch']

export function Recovery() {
  return <PeriodView metrics={['recovery', 'hrv', 'rhr', 'sleepPct']} day={<RecoveryDay />} extra={() => (<><BodyAnalysis /><InsightsCard empty /></>)} />
}
