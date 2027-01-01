import { isoDay } from '../api/intervals'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useDaily, useIntervals, type DailyRow } from '../api/queries'
import { drivers, solid, percentileOfLast, periodCompare } from '../utils/drivers'
import type { Link, Target } from '../utils/brain'
import { expectedPoint, forecastPoint, linkText, linkValue, thanOf, worth } from '../utils/brainText'
import { useLate, useLinks, useOutlook } from '../lib/useBrain'
import { analyse, METRICS, periodStat, type MetricId } from '../lib/metricDefs'
import { useUi, type InfoKey, type Period } from '../store/uiStore'
import { useJudge } from '../coach/useCoach'
import { LEVEL_TONE } from '../coach/judge'
import { LumoFace } from './lumo/LumoFace'
import { AdviceCard, usePageAdvice } from './extras/Advice'
import { StepsCard } from './StepsCard'
import { WeightClassCard } from './extras/WeightClassCard'
import type { HeroKey } from './lumo/HeroScene'
import { alpha, colors, fadeY, recoveryColor } from '../theme/tokens'
import { nb } from '../utils/nb'
import { InfoButton } from './Info'
import { Card } from './Card'
import { Chip } from './Chip'
import { Segmented } from './Segmented'
import { Sheet } from './Sheet'
import { SubTabs } from './SubTabs'
import { FindingList, Fold, Rows } from './Findings'
import { metricMore, metricPatterns } from '../utils/details'
import { metricPoints, reasonsFor } from '../utils/metricInsights'
import { alignEras, isDevice, mixed } from '../utils/eras'
import { firstValue } from '../coach/useCoach'
import { tick } from '../lib/haptics'
import { MetricHistory, WeekdayCard } from './MetricHistory'
import { EndDot } from './Sparkline'

const LEN: Record<Exclude<Period, 'day'>, number> = { week: 7, month: 30 }
const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`

/** Umschalter Tag / Woche / Monat (gilt für alle Reiter) */
export function PeriodSwitch() {
  const period = useUi((s) => s.period)
  const setPeriod = useUi((s) => s.setPeriod)
  return (
    <div className="flex justify-center">
      <Segmented label="Zeitraum" value={period} onChange={setPeriod} options={[{ v: 'day', t: 'Tag' }, { v: 'week', t: 'Woche' }, { v: 'month', t: 'Monat' }]} />
    </div>
  )
}

/** Mini-Säulen ohne Achsen */
function Bars({ values, color, rel }: { values: (number | null)[]; color: string; rel: boolean }) {
  const nums = values.filter((v): v is number => v != null)
  const lo = rel && nums.length ? Math.min(...nums) * 0.85 : 0
  const max = Math.max(1e-9, ...nums.map((v) => Math.abs(v - lo)))
  return (
    <div className="mt-2 flex h-7 items-end gap-[2px]" aria-hidden>
      {values.map((v, i) => (
        <div key={i} className="tone flex-1 rounded-t-[1.5px]" style={{ height: `${v == null ? 6 : Math.max(8, (Math.abs(v - lo) / max) * 100)}%`, background: v == null ? colors.line : fadeY(color) }} />
      ))}
    </div>
  )
}

/** Kachel einer Metrik für Woche/Monat mit Vergleich zur Vorperiode */
function StatTile({ id, len }: { id: MetricId; len: number }) {
  const date = useUi((s) => s.date)
  const open = useUi((s) => s.openAnalysis)
  const rows = useDaily(date, len * 2)
  const def = METRICS[id]
  const st = periodStat(def, rows, len)
  const delta = st.value != null && st.prev != null ? st.value - st.prev : null
  const other = isDevice(id) && mixed(rows, def.get)
  const good = delta == null || other || def.better == null || Math.abs(delta) < 1e-9 ? null : (delta > 0) === (def.better === 'up')
  return (
    <button type="button" onClick={() => open(id)} className="card p-3 text-left active:scale-[0.98] transition-transform">
      <span className="label block leading-tight break-words hyphens-auto">{def.label}{def.agg === 'sum' ? ' Σ' : ' Ø'}</span>
      <span className="num text-xl">{st.value != null ? def.fmt(st.value) : '–'}</span>
      {def.unit && <span className="ml-1 text-xs text-label">{def.unit}</span>}
      <span className="block text-xs" style={{ color: good == null ? colors.label : good ? colors.recGreen : colors.recRed }}>
        {delta == null ? '–' : `${delta >= 0 ? '+' : '−'}${def.fmt(Math.abs(delta))} ${other ? 'zur alten Uhr' : 'gegenüber vorher'}`}
      </span>
      <Bars values={rows.slice(-len).map(def.get)} color={def.color} rel={def.agg === 'avg' && def.id !== 'strain'} />
    </button>
  )
}

/** Tag → Kinder; Woche/Monat → Kacheln der Metriken */
export function PeriodView({ metrics, day, extra }: { metrics: MetricId[]; day: ReactNode; extra?: (len: number) => ReactNode }) {
  const period = useUi((s) => s.period)
  return (
    <div className="space-y-2.5">
      <PeriodSwitch />
      {period === 'day' ? (
        day
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {metrics.map((id) => (
              <StatTile key={id} id={id} len={LEN[period]} />
            ))}
          </div>
          {extra?.(LEN[period])}
        </>
      )}
    </div>
  )
}

/** Tiefenanalyse einer Metrik */
export function AnalysisSheet() {
  const id = useUi((s) => s.analysis)
  const open = useUi((s) => s.openAnalysis)
  return (
    <Sheet open={!!id} onClose={() => open(null)} title={id ? METRICS[id].label : ''} tint={id ? METRICS[id].color : undefined}>
      {id && <AnalysisBody key={id} id={id} />}
    </Sheet>
  )
}

const PINK = colors.recRed

/** Kleinster bis größter Wert mit üblichem Bereich und dem letzten Wert, dazu Schwankung, Entwicklung, Anzahl */
function RangeBar({ a, f, color, cur, title, src }: { a: NonNullable<ReturnType<typeof analyse>>; f: (v: number) => string; color: string; cur: number | null; title: string; src: string }) {
  const lo = Math.max(a.min, a.mean - a.sd)
  const hi = Math.min(a.max, a.mean + a.sd)
  const flat = f(Math.abs(a.slopeWeek)) === f(0)
  return (
    <Card title={title} info={<p>Der helle Bereich reicht vom Schnitt aus eine übliche Schwankung (Standardabweichung) nach unten und oben. Bei einer gleichmäßigen Verteilung liegen dort etwa zwei von drei Tagen. Quelle der Werte: {src}.</p>}>
      <Scale min={a.min} max={a.max} lo={lo} hi={hi} mean={a.mean} cur={cur} color={color} f={f} />
      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-2.5 text-center">
        <div>
          <p className="num text-sm">±{nb(f(a.sd))}</p>
          <p className="text-[12px] text-label">Schwankung</p>
        </div>
        <div>
          <p className="num text-sm">{flat ? '±' : a.slopeWeek > 0 ? '+' : '−'}{nb(f(Math.abs(a.slopeWeek)))}</p>
          <p className="text-[12px] text-label">pro Woche</p>
        </div>
        <div>
          <p className="num text-sm">{a.n}</p>
          <p className="text-[12px] text-label">Tage mit Wert</p>
        </div>
      </div>
    </Card>
  )
}

/** Skala vom kleinsten zum größten Wert: üblicher Bereich getönt, Strich = Schnitt, Punkt = aktueller Wert */
function Scale({ min, max, lo, hi, mean, cur, color, f }: { min: number; max: number; lo: number; hi: number; mean: number; cur: number | null; color: string; f: (v: number) => string }) {
  const p = (v: number) => Math.min(100, Math.max(0, ((v - min) / (max - min || 1)) * 100))
  return (
    <div>
      <div className="relative mx-1.5 my-2 h-2.5 rounded-full bg-line" role="img" aria-label={`Von ${f(min)} bis ${f(max)}, üblich ${f(lo)} bis ${f(hi)}${cur != null ? `, aktuell ${f(cur)}` : ''}`}>
        <span className="tone absolute inset-y-0 rounded-full" style={{ left: `${p(lo)}%`, right: `${100 - p(hi)}%`, background: alpha(color, 42) }} />
        <span className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded bg-label" style={{ left: `${p(mean)}%` }} />
        {cur != null && <EndDot x={p(cur)} y={50} color={color} size={12} />}
      </div>
      <div className="flex items-baseline justify-between gap-2 text-[12px] text-label">
        <span className="num whitespace-nowrap">{f(min)}</span>
        <span className="text-center">üblich <span className="num text-text">{f(lo)}</span> bis <span className="num text-text">{f(hi)}</span></span>
        <span className="num whitespace-nowrap">{f(max)}</span>
      </div>
    </div>
  )
}

/** Zeiträume gegeneinander + Lage des letzten Werts */
function Compare({ id, rows }: { id: MetricId; rows: DailyRow[] }) {
  const def = METRICS[id]
  const items = [
    { t: '7 Tage im Vergleich zur Woche davor', len: 7 },
    { t: '30 Tage im Vergleich zum Monat davor', len: 30 },
    { t: '90 Tage im Vergleich zu davor', len: 90 },
  ].filter((x) => rows.length >= x.len * 2)
  const dev = isDevice(id)
  const era = rows.at(-1)?.era
  const pct = percentileOfLast(dev ? rows.filter((r) => r.era === era) : rows, def.get)
  const res = items.map((x) => ({ ...x, ...periodCompare(rows, def.get, x.len), other: dev && mixed(rows.slice(-2 * x.len), def.get) })).filter((x) => x.now != null && x.prev != null)
  if (!res.length && pct == null) return null
  const good = (d: number) => (def.better === 'down' ? d < 0 : d > 0)
  return (
    <Card title="Vergleich">
      <ul className="space-y-2">
        {res.map((x) => {
          const d = x.now! - x.prev!
          const rel = x.prev ? d / Math.abs(x.prev) : 0
          const c = x.other || Math.abs(rel) < 0.01 || def.better == null ? colors.label : good(d) ? colors.recGreen : PINK
          return (
            <li key={x.t} className="grid grid-cols-[1fr_auto_56px] items-center gap-2 text-xs">
              <span className="text-label">
                {x.t}
                {x.other && ' (mit alter Uhr)'}
              </span>
              <span className="num whitespace-nowrap">
                {def.fmt(x.prev!)} → {def.fmt(x.now!)}
              </span>
              <span className="num rounded px-1.5 py-0.5 text-center text-xs whitespace-nowrap" style={{ background: alpha(c, 13), color: c }}>
                {!x.prev && d ? 'neu' : `${d >= 0 ? '+' : '−'}${Math.abs(rel * 100).toFixed(0)} %`}
              </span>
            </li>
          )
        })}
      </ul>
      {pct != null && (
        <div className="mt-3 border-t border-line pt-2">
          <div className="flex justify-between text-xs">
            <span className="text-label">Letzter Wert im Zeitraum</span>
            <span className="num">{def.better == null ? 'höher' : 'besser'} als {def.better === 'down' ? 100 - pct : pct} % der Tage</span>
          </div>
          <div className={`relative mt-1.5 h-1.5 rounded ${def.better == null ? 'bg-line' : 'bg-gradient-to-r from-rec-red via-rec-yellow to-rec-green'}`}>
            <div className="absolute -top-1 h-3.5 w-1 rounded bg-text" style={{ left: `calc(${def.better === 'down' ? 100 - pct : pct}% - 2px)` }} />
          </div>
        </div>
      )}
    </Card>
  )
}

/** Faktoren, die im Zielwert schon stecken (Schlaf in der Erholung, Last in der Fitness): sonst Zirkelschluss */
const SKIP: Partial<Record<MetricId, string[]>> = { recovery: ['sleep'], load: ['load', 'load2', 'tsb'], strain: ['load', 'load2', 'tsb'], ctl: ['load', 'load2', 'tsb'], tsb: ['tsb', 'load', 'load2'], atl: ['load', 'load2', 'tsb'], rampRate: ['load', 'load2', 'tsb'], eftp: ['load', 'load2'], sleepH: ['sleep'], steps: ['steps'] }

/** Werte, die sich über Wochen aufbauen: Vortag und Wochentag sagen darüber nichts aus */
const SLOW: MetricId[] = ['ctl', 'atl', 'tsb', 'eftp', 'rampRate']

const TARGETS: Partial<Record<MetricId, Target[]>> = { recovery: ['recovery'], hrv: ['hrv'], rhr: ['rhr'], sleepH: ['sleepH'] }

/** Alle Quellen gegen diesen Wert, jeweils bereinigt um Schlaf, Training und den Vortag (utils/brain) */
function LinkCard({ id, rows }: { id: MetricId; rows: DailyRow[] }) {
  const def = METRICS[id]
  const list = useLinks(rows, TARGETS[id])
  const [open, setOpen] = useState<string | null>(null)
  const shown = [...list.filter(worth), ...list.filter((l) => !worth(l) && Math.abs(l.r) >= 0.08)].slice(0, 7)
  if (!shown.length) return null
  const max = Math.max(...shown.map((l) => Math.abs(l.diff)), 1e-9)
  const strength = (l: Link) => (!worth(l) ? 'noch nicht eindeutig' : Math.abs(l.r) >= 0.5 ? 'stark' : Math.abs(l.r) >= 0.3 ? 'mittel' : 'schwach, aber gesichert')
  return (
    <Card title={`Was beeinflusst ${def.label}?`} info={<p>{list.length === 1 ? 'Ein möglicher Einfluss' : `${list.length} mögliche Einflüsse`} geprüft, gesichert {list.filter(worth).length === 1 ? 'ist einer' : `sind ${list.filter(worth).length}`}. Ein Zusammenhang ist noch keine Ursache.</p>}>
      <ul className="space-y-1">
        {shown.map((l) => {
          const c = !worth(l) ? colors.label : (def.better === 'down' ? l.diff < 0 : l.diff > 0) ? colors.recGreen : PINK
          const w = (Math.abs(l.diff) / max) * 50
          const on = open === l.key
          return (
            <li key={l.key}>
              <button type="button" aria-expanded={on} data-value={l.key} onClick={() => (tick(), setOpen(on ? null : l.key))} className="block min-h-11 w-full py-1 text-left active:opacity-80">
                <span className="flex justify-between gap-2 text-[13px]">
                  <span>{l.name}</span>
                  <span className="num whitespace-nowrap" style={{ color: c }}>{linkValue(l)}</span>
                </span>
                <span className="relative mt-1 block h-1.5 rounded bg-line">
                  <span className="absolute top-0 left-1/2 h-full w-px bg-label/60" />
                  <span className="absolute inset-y-0 rounded" style={{ background: c, width: `${w}%`, left: l.diff >= 0 ? '50%' : `${50 - w}%` }} />
                </span>
                <span className="mt-0.5 block text-[12px] text-label">Zusammenhang {strength(l)}, {l.n} Tage</span>
              </button>
              {on && (
                <div className="mb-1 rounded-md bg-line/40 px-2.5 py-2 text-[13px] leading-snug">
                  {worth(l) ? linkText(l) : `Der Unterschied ist zu klein oder zu unregelmäßig. Er kann Zufall sein, deshalb nutzt die App ihn nicht.`}
                  <span className="mt-1 block text-[12px] text-label">Verglichen mit Werten {thanOf(l.key)}. Schlaf, Training, Nachtdienste und der Wert vom Vortag sind herausgerechnet.</span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

/** Einflussfaktoren: wie stark hängt die Metrik an Training, Schlaf, Form, Schritten */
function Drivers({ id, rows }: { id: MetricId; rows: DailyRow[] }) {
  const def = METRICS[id]
  const list = useMemo(() => drivers(alignEras(rows, isDevice(id) ? ['sleepH', 'steps', id as keyof DailyRow] : ['sleepH', 'steps']), def.get, SKIP[id]), [rows, def, id])
  const shown = list.filter((d) => Math.abs(d.r) >= 0.1 && solid(d)).slice(0, 4)
  if (!shown.length) return null
  const max = Math.max(...shown.map((d) => Math.abs(d.diff)), 1e-9)
  const good = (d: number) => (def.better === 'down' ? d < 0 : d > 0)
  return (
    <Card title={`Was beeinflusst ${def.label}?`} info={<p>Verglichen wird jeweils das obere mit dem unteren Drittel deiner Tage. Ein Zusammenhang ist noch keine Ursache.</p>}>
      <ul className="space-y-2.5">
        {shown.map((d) => {
          const c = def.better == null ? colors.strain : good(d.diff) ? colors.recGreen : PINK
          const w = (Math.abs(d.diff) / max) * 50
          return (
            <li key={d.key}>
              <div className="flex justify-between text-xs">
                <span>{d.label}</span>
                <span className="num whitespace-nowrap" style={{ color: c }}>
                  {d.diff >= 0 ? '+' : '−'}
                  {def.fmt(Math.abs(d.diff))}
                  {def.unit ? ` ${def.unit}` : ''}
                </span>
              </div>
              <div className="relative mt-1 h-1.5 rounded bg-line">
                <div className="absolute top-0 left-1/2 h-full w-px bg-label/60" />
                <div className="absolute inset-y-0 rounded" style={{ background: c, width: `${w}%`, left: d.diff >= 0 ? '50%' : `${50 - w}%` }} />
              </div>
              <p className="mt-0.5 text-[12px] text-label">
                {d.hiLabel} gegenüber {d.key === 'sleep' ? 'kurzen Nächten' : 'ruhigen Tagen'} · Zusammenhang {Math.abs(d.r) < 2 / Math.sqrt(d.n) ? 'noch nicht eindeutig' : Math.abs(d.r) >= 0.5 ? 'stark' : Math.abs(d.r) >= 0.3 ? 'mittel' : 'schwach'} ({d.n} Tage)
              </p>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

const INFO_OF: Partial<Record<MetricId, InfoKey>> = { recovery: 'recovery', sleepPct: 'sleep', strain: 'strain', hrv: 'hrv', rhr: 'rhr', sleepH: 'sleepDur', weight: 'weight', ctl: 'points', respiration: 'resp', spO2: 'spo2' }
const ADVICE_OF: Partial<Record<MetricId, HeroKey>> = { recovery: 'recovery', hrv: 'recovery', rhr: 'recovery', sleepH: 'sleep', sleepPct: 'sleep', sleepScore: 'sleep', strain: 'strain', load: 'strain', ctl: 'strain', tsb: 'strain', atl: 'strain', rampRate: 'strain', eftp: 'strain', avgSleepingHR: 'recovery', respiration: 'recovery', spO2: 'recovery' }
const TONE_C = { good: colors.recGreen, ok: colors.strain2, warn: colors.recYellow, bad: colors.recRed, info: colors.label } as const
const MOOD_OF = { good: 'cheer', ok: 'happy', warn: 'think', bad: 'tired', info: 'calm' } as const

/** Ein Jahr bis zum gewählten Tag; fehlt dessen Wert (Uhr noch nicht übertragen), bis zum letzten Tag mit Wert (höchstens 7 Tage zurück) */
function useYearTo(id: MetricId): { year: DailyRow[]; late: string | null } {
  const rows = useDaily(useUi((s) => s.date), 366)
  return useMemo(() => {
    const get = METRICS[id].get
    for (let k = 0; k <= 7 && k < rows.length; k++) if (get(rows[rows.length - 1 - k]) != null) return k ? { year: rows.slice(0, -k), late: rows[rows.length - 1 - k].date } : { year: rows, late: null }
    return { year: rows, late: null }
  }, [rows, id])
}

/** Datentrainer zuerst: Urteil, Fazit in Sätzen, Kennzahlen wie bei Strava, dann Tipps */
function CoachTop({ id }: { id: MetricId }) {
  const openInfoDirect = useUi((s) => s.openInfoDirect)
  const { year, late } = useYearTo(id)
  const def = METRICS[id]
  const f = (v: number) => `${def.fmt(v)}${def.unit ? ' ' + def.unit : ''}`
  const v = year.length ? def.get(year[year.length - 1]) : null
  const j = useJudge(id, v, late ?? undefined)
  const x = useMemo(() => {
    // Körperwerte nur mit derselben Uhr vergleichen
    const era = year.at(-1)?.era
    const vals = (isDevice(id) ? year.filter((r) => r.era === era) : year).map((r) => ({ d: r.date, v: def.get(r) }))
    // Schritte sammeln sich über den Tag: der laufende Tag zählt im gezeigten Schnitt noch nicht mit
    const done = id === 'steps' && vals.at(-1)?.d === isoDay(new Date()) ? vals.slice(0, -1) : vals
    const avgOf = (n: number, of = vals) => {
      const l = of.slice(-n).map((r) => r.v).filter((q): q is number => q != null)
      // ein Schnitt über 90 Tage braucht mehr als zwei Wochen mit dieser Uhr
      return l.length && vals.length >= n / 2 ? l.reduce((a, b) => a + b, 0) / l.length : null
    }
    const up = def.better !== 'down'
    const last30 = vals.slice(-30).filter((r): r is { d: string; v: number } => r.v != null)
    const best = last30.length ? last30.reduce((a, b) => ((up ? b.v > a.v : b.v < a.v) ? b : a)) : null
    const m30 = avgOf(31)
    let streak = 0
    if (m30 != null && def.better)
      for (let i = vals.length - 1; i >= 0; i--) {
        const q = vals[i].v
        if (q == null || (up ? q <= m30 : q >= m30)) break
        streak++
      }
    const yl = vals.map((r) => r.v).filter((q): q is number => q != null)
    const rank = v != null && def.better && yl.length >= 30 ? 1 + yl.filter((q) => (up ? q > v : q < v)).length : null
    const m = last30.length >= 7 ? last30.reduce((p, q) => p + q.v, 0) / last30.length : null
    const sd = m == null ? 0 : Math.sqrt(last30.reduce((p, q) => p + (q.v - m) ** 2, 0) / (last30.length - 1))
    const [min, max] = [Math.min(...last30.map((q) => q.v)), Math.max(...last30.map((q) => q.v))]
    const scale = m != null && max > min ? { min, max, mean: m, lo: Math.max(min, m - sd), hi: Math.min(max, m + sd) } : null
    return { span: vals.length < 30 ? `${vals.length} Tage${vals.length < year.length ? ' mit dieser Uhr' : ''}` : '30 Tage', scale, a7: avgOf(7, done), a30: avgOf(30, done), a90: avgOf(90, done), best, streak, rank, n: yl.length, one: vals.length < year.length }
  }, [year, def, v, id])
  const tone = j ? LEVEL_TONE[j.level] : 'info'
  const c = TONE_C[tone]
  const facts = [
    def.better && x.best && x.scale && `Bester Wert der letzten ${x.span}: ${f(x.best.v)} am ${short(x.best.d)}`,
    x.streak >= 2 && `Seit ${x.streak} Tagen ${def.better === 'down' ? 'unter' : 'über'} deinem Schnitt, eine gute Serie.`,
    x.rank != null && x.rank <= 10 && `Einer deiner ${x.rank === 1 ? 'besten' : `${x.rank} besten`} Tage ${x.one ? 'mit dieser Uhr' : 'im letzten Jahr'}.`,
    x.rank != null && x.rank > 10 && `Platz ${x.rank} von ${x.n} Tagen ${x.one ? 'mit dieser Uhr' : 'im letzten Jahr'}.`,
  ].filter((q): q is string => !!q)
  return (
    <div className="space-y-2.5">
      <Card>
        <div className="flex items-start gap-3">
          <div className="shrink-0">
            <LumoFace size={48} mood={MOOD_OF[tone]} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-2">
              <span className="num text-3xl">{v != null ? def.fmt(v) : '–'}</span>
              {v != null && def.unit && <span className="text-sm text-label">{def.unit}</span>}
              {j && (
                <Chip c={c}>{j.chip}</Chip>
              )}
            </p>
            {late && <p className="mt-0.5 text-xs text-label">Wert vom {short(late)} Für den gewählten Tag liegt noch keiner vor.</p>}
            <p className="mt-1 text-[13.5px] leading-snug">{j ? nb(j.text) : (v != null ? 'Für eine Einordnung fehlen noch frühere Werte.' : 'Für diesen Tag gibt es keinen Wert.')}</p>
          </div>
          {INFO_OF[id] && <InfoButton of={def.label} onClick={() => openInfoDirect(INFO_OF[id]!)} className="-mr-3.5" />}
        </div>
        {x.scale && v != null && (
          <div className="mt-3 border-t border-line pt-2.5">
            <p className="text-[12px] text-label">Letzte {x.span}</p>
            <Scale {...x.scale} cur={v} color={def.id === 'recovery' ? recoveryColor(v) : def.color} f={f} />
          </div>
        )}
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-2.5 text-center">
          {([['Ø 7 Tage', x.a7], ['Ø 30 Tage', x.a30], ['Ø 90 Tage', x.a90]] as const).map(([k, q]) => (
            <div key={k}>
              <p className="num text-base">{q != null ? def.fmt(q) : '–'}</p>
              <p className="text-[12px] text-label">{k}</p>
            </div>
          ))}
        </div>
        {facts.length > 0 && (
          <ul className="mt-2.5 space-y-1 text-[13px] leading-snug text-label">
            {facts.map((q) => (
              <li key={q} className="flex gap-2"><span className="mt-[7px] size-1.5 shrink-0 rounded-full" style={{ background: c }} aria-hidden /><span>{q}</span></li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

const CONTEXT: MetricId[] = ['recovery', 'hrv', 'rhr', 'sleepH', 'load', 'tsb', 'steps']

/** Die anderen Werte desselben Tages mit Abstand zum eigenen Schnitt; Antippen wechselt zur Analyse dieses Werts */
function SameDay({ id, year }: { id: MetricId; year: DailyRow[] }) {
  const open = useUi((s) => s.openAnalysis)
  const items = CONTEXT.filter((k) => k !== id).flatMap((k) => {
    const def = METRICS[k]
    const v = year.length ? def.get(year[year.length - 1]) : null
    if (v == null) return []
    const l = year.slice(-31, -1).map(def.get).filter((x): x is number => x != null)
    const m = l.length >= 5 ? l.reduce((a, b) => a + b, 0) / l.length : null
    const d = m == null ? null : v - m
    const c = d == null || def.better == null || def.fmt(v) === def.fmt(m!) ? undefined : d > 0 === (def.better === 'up') ? colors.recGreen : colors.recYellow
    const dir = d == null || def.fmt(v) === def.fmt(m!) ? 0 : d > 0 ? 1 : -1
    return [{ k, def, v, m, c, dir }]
  })
  if (items.length < 2) return null
  return (
    <Card title="Deine anderen Werte an diesem Tag">
      <div className="grid grid-cols-6 gap-1.5">
        {items.slice(0, 6).map((x, i, all) => (
          <button key={x.k} type="button" onClick={() => (tick(), open(x.k))} className={`min-w-0 rounded-lg bg-line/50 px-1 py-2 text-center active:bg-line ${all.length % 3 === 1 || all.length === 2 || (all.length === 5 && i < 2) ? 'col-span-3' : 'col-span-2'}`} style={{ boxShadow: `inset 0 2px 0 ${alpha(x.def.color, 55)}` }}>
            <span className="block text-[12px] leading-tight text-label">{x.def.label.replace(/ \(.*\)/, '')}</span>
            <span className="num block text-base whitespace-nowrap" style={{ color: x.c }}>{x.def.fmt(x.v)}{x.dir !== 0 && <span className="ml-0.5 text-[12px]" aria-label={x.dir > 0 ? 'über dem Schnitt' : 'unter dem Schnitt'}>{x.dir > 0 ? '↑' : '↓'}</span>}</span>
            <span className="block text-[12px] text-label">{x.m != null ? `Ø ${x.def.fmt(x.m)}` : '\u00a0'}</span>
          </button>
        ))}
      </div>
    </Card>
  )
}

type MetricView = 'analysis' | 'curve' | 'pattern'

function AnalysisBody({ id }: { id: MetricId }) {
  const [view, setView] = useState<MetricView>('analysis')
  return (
    <div className="space-y-2.5">
      <SubTabs value={view} onChange={setView} options={[{ v: 'analysis', t: 'Analyse' }, { v: 'curve', t: 'Verlauf' }, { v: 'pattern', t: 'Muster' }]} />
      {view === 'analysis' ? <MetricAnalysis id={id} /> : <MetricCurve id={id} view={view} />}
    </div>
  )
}

const NO_TARGET: Target[] = []

/** Einschätzung, Gründe, Entwicklung und die übrigen Werte des Tages */
function MetricAnalysis({ id }: { id: MetricId }) {
  const { year, late } = useYearTo(id)
  const { data } = useIntervals()
  const def = METRICS[id]
  const known = useLinks(year, TARGETS[id] ?? NO_TARGET)
  const advice = usePageAdvice(ADVICE_OF[id] ?? 'recovery')
  const has = year.length > 0 && def.get(year[year.length - 1]) != null
  const why = useMemo(() => (has ? reasonsFor(id, year, data?.activities ?? []).map((p) => {
    // was dieser Grund bei dir gemessen ausmacht
    const l = known.find((x) => x.key === p.id && worth(x))
    return { ...p, text: l && p.value !== 'keins' ? `${p.text} ${linkText(l)}` : p.text, more: metricMore(p, def, year) }
  }) : []), [has, id, def, year, data, known])
  const evening = useLate()
  const { next, now } = useOutlook(id === 'recovery')
  const pts = useMemo(() => [
    ...(now && !late ? [expectedPoint(now)] : []),
    ...(next ? [forecastPoint(next, evening)] : []),
    ...metricPoints(def, year, data?.activities ?? []).map((p) => ({ ...p, more: metricMore(p, def, year) })),
  ], [def, year, data, next, now, late, evening])
  return (
    <div className="space-y-2.5">
      <CoachTop id={id} />
      {id === 'weight' && <WeightClassCard />}
      {id === 'steps' && <StepsCard />}
      {why.length > 0 && (
        <Card title="Was dahinterstecken kann">
          <FindingList list={why} />
        </Card>
      )}
      {pts.length > 0 && (
        <Card title="Einordnung">
          <FindingList list={pts} />
        </Card>
      )}
      <SameDay id={id} year={year} />
      {ADVICE_OF[id] && id !== 'steps' && <AdviceCard list={advice} />}
    </div>
  )
}

/** Säulen mit Beschriftung; die hervorgehobene Säule ist der aktuelle Wert bzw. Monat. `from`: Achse beginnt nahe am kleinsten Wert */
function PatternBars({ bars, color, from }: { bars: { label: string; v: number; mark?: boolean; show: string }[]; color: string; from: boolean }) {
  const [pick, setPick] = useState<number | null>(null)
  const max = Math.max(...bars.map((b) => b.v), 1e-9)
  const min = Math.min(...bars.map((b) => b.v))
  const lo = from ? min - (max - min) * 0.4 : Math.min(0, min)
  // nach neuen Daten kann es weniger Säulen geben als bei der Auswahl
  const cur = (pick != null && bars[pick]) || bars[Math.max(0, bars.findIndex((b) => b.mark))]
  return (
    <div>
      <p className="mb-1.5 text-[13px]"><span className="text-label">{cur.label}: </span><span className="num">{cur.show}</span></p>
      <div className="flex h-24 items-end gap-1">
        {bars.map((b, i) => (
          <button key={i} type="button" aria-label={`${b.label}: ${b.show}`} onClick={() => (tick(), setPick(i))} className="flex h-full min-w-0 flex-1 items-end">
            <span className="tone mx-auto block w-full max-w-5 rounded-t-[1.5px]" style={{ height: `${Math.max(2, ((b.v - lo) / (max - lo || 1)) * 100)}%`, background: fadeY(color), opacity: b === cur ? 1 : 0.5 }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[12px] text-label">
        <span>{bars[0].label}</span>
        <span>{bars.at(-1)!.label}</span>
      </div>
    </div>
  )
}

function MetricCurve({ id, view }: { id: MetricId; view: MetricView }) {
  const date = useUi((s) => s.date)
  const [pick, setRange] = useState(SLOW.includes(id) || id === 'weight' ? 90 : 7)
  // Muster brauchen viele Tage, der Verlauf richtet sich nach der Auswahl
  const range = view === 'pattern' ? 365 : pick
  const { data } = useIntervals()
  const def = METRICS[id]
  // längere Zeiträume nur anbieten, wenn sie ältere Werte zeigen (auch die früherer Uhren)
  const { year } = useYearTo(id)
  const oldest = (data && firstValue(data, id)) || year.find((r) => def.get(r) != null)?.date
  const depth = oldest ? Math.ceil((date.getTime() - Date.parse(oldest)) / 86400000) + 1 : 0
  const allDays = oldest ? Math.max(30, depth) : 365
  // Spanne und Vergleich brauchen auch bei 7 Tagen mindestens einen Monat
  const rows = useDaily(date, range < 0 ? allDays : Math.max(30, range))
  const shown = useMemo(() => (range > 0 && range < rows.length ? rows.slice(-range) : rows), [rows, range])
  const a = analyse(def, rows)
  // Muster aus einer Uhr: die Messreihe mit den meisten Werten, sonst sähe ein Uhrenwechsel wie ein Muster aus
  const split = isDevice(id) && mixed(rows, def.get)
  const own = useMemo(() => {
    if (!split) return rows
    const n = new Map<number | undefined, number>()
    for (const r of rows) if (def.get(r) != null) n.set(r.era, (n.get(r.era) ?? 0) + 1)
    const best = [...n].reduce((x, y) => (y[1] >= x[1] ? y : x))[0]
    return rows.filter((r) => r.era === best)
  }, [split, rows, def])
  const week = split ? analyse(def, own) : a
  const patterns = useMemo(() => (view === 'pattern' ? metricPatterns(def, own) : []), [view, def, own])
  const openWorkout = useUi((s) => s.openWorkout)
  const openAnalysis = useUi((s) => s.openAnalysis)
  // Training des gewählten Tages (das längste, wenn mehrere)
  const onDay = (d: string) => {
    const acts = (data?.activities ?? []).filter((x) => x.date === d).sort((x, y) => (y.durationSec ?? 0) - (x.durationSec ?? 0))
    return acts.length ? () => (openAnalysis(null), openWorkout(acts[0].id)) : null
  }
  const ranges = [{ v: 7, t: '7 T' }, { v: 30, t: '30 T' }, { v: 90, t: '90 T' }, { v: 365, t: '1 J' }, { v: -1, t: 'Alles' }].filter((o, i) => i < 2 || o.v === pick || depth > [0, 0, 30, 90, 365][i])
  // frühere Uhr grau, Normalbereich nur aus der jetzigen
  const era = rows.at(-1)?.era
  const older = isDevice(id) && rows.some((r) => r.era !== era && def.get(r) != null)
  const now = older ? analyse(def, rows.filter((r) => r.era === era)) : a
  const f = (v: number) => `${def.fmt(v)}${def.unit ? ' ' + def.unit : ''}`
  const isOld = useCallback((r: DailyRow) => older && r.era !== era, [older, era])
  return (
    <div className="space-y-2.5">
      {view === 'curve' && (
        <>
      <div className="flex justify-center">
        <Segmented label="Zeitraum" value={range} onChange={setRange} options={ranges} />
      </div>
      <MetricHistory id={id} rows={shown} range={range} older={isOld} band={now ? [now.mean - now.sd, now.mean + now.sd] : null} onDay={onDay} />
          {now && <RangeBar a={now} f={f} color={def.color} src={def.src} title={range < 0 ? 'Spanne im ganzen Zeitraum' : `Spanne der letzten ${range === 365 ? '12 Monate' : `${Math.max(30, range)} Tage`}`} cur={rows.map(def.get).findLast((v) => v != null) ?? null} />}
          {a && <Compare id={id} rows={rows} />}
        </>
      )}
      {a ? (
        view === 'pattern' && <>
          <p className="text-xs text-label">Gerechnet mit den letzten 12 Monaten ({a.n} Tage mit Wert).{split && ` Bei den Mustern und Wochentagen zählt nur die Uhr mit den meisten Werten (${own.filter((r) => def.get(r) != null).length} Tage).`}</p>
          {TARGETS[id] ? <LinkCard id={id} rows={rows} /> : !SLOW.includes(id) && <Drivers id={id} rows={rows} />}
          {patterns.map((p) => (
            <Fold key={p.id} id={p.id} title={p.title} text={p.text}>
              {p.bars && <PatternBars bars={p.bars} color={def.color} from={p.id === 'months' && def.agg !== 'sum'} />}
              {p.rows && <Rows rows={p.rows} />}
            </Fold>
          ))}
          {!SLOW.includes(id) && week && <WeekdayCard id={id} weekday={week.weekday} sd={week.sd} date={date} />}
        </>
      ) : (
        <p className="text-sm text-label">Zu wenig Werte.</p>
      )}
    </div>
  )
}
