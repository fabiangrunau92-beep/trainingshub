import { CoachTile, EnergyTile, NowCard, TrainingShort, ValuesCard, WeekTile } from './today'
import { WeekStory } from '../coach/WeekStory'
import { AdviceCard, usePageAdvice } from '../components/extras/Advice'
import { wisdomFor } from '../lib/lumoWisdom'
import { RowTile } from '../coach/RowTile'
import { Chip } from '../components/Chip'
import { useTileSize } from './tileSize'
import type { MetricId } from '../lib/metricDefs'
import { addDaysIso, type WellnessDay } from '../utils/biometricsEngine'
import { useShallow } from 'zustand/react/shallow'
// oxlint-disable react/only-export-components -- Registry-Datei: Kacheln + Metadaten gehören zusammen
import { KcalTile } from '../components/extras/Kcal'
import { HcCard } from '../components/extras/HcCard'
import { motion } from 'framer-motion'
import { useMemo, type ReactNode } from 'react'
import { isoDay } from '../api/intervals'
import { useDaily, useBody, useDayActivities, useDayMetrics, useHealthspan, useIntervals, useSeries, useWellnessDay } from '../api/queries'
import { FactCard } from '../components/FactCard'
import { BlessingTile, GratitudeTile, PsalmTile, StilleTile } from '../components/Faith'
import { SleepTimeline } from '../components/SleepPlan'
import { useTonight } from '../lib/useTonight'
import { LeagueTable } from '../components/League'
import { LumoCard } from '../components/lumo/LumoCard'
import { SabbathCard } from '../components/extras/MorningBrief'
import { FeelTile } from '../components/extras/FeelDataCard'
import { OutdoorCard } from '../components/extras/OutdoorCard'
import { AskCard } from '../components/extras/AskCard'
import { YearAgoCard } from '../components/extras/YearAgoCard'
import { ClashCard, FindCard, LastLookCard } from '../components/extras/IdeaCards'
import { YearReviewButton } from '../components/extras/YearReview'
import { ChallengesHome } from '../components/extras/Goals'
import { PhaseCard } from '../components/extras/Phase'
import { CaffeineTile, ChangesCard, CommuteCard, DurabilityCard, FeelCard, FieldTile, GearCard } from '../components/extras/Smart'
import { openUi } from '../native/bus'
import { records } from '../utils/records'
import { toClock } from '../utils/sleepPlan'
import { ActivityList } from '../components/ActivityList'
import { Card, Skeleton } from '../components/Card'
import { moodFor, verseFor } from '../lib/verses'
import { Landscape } from '../components/Landscape'
import { CountUp } from '../components/CountUp'
import { AgeBadge, Aurora } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { de1, hm } from '../lib/format'
import { tick } from '../lib/haptics'
import { useHome, type Accent, type WidgetId, type WidgetSize } from '../store/homeStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi, type InfoKey } from '../store/uiStore'
import { alpha, colors, recoveryColor } from '../theme/tokens'
import type { DayMetrics } from '../utils/biometricsEngine'

export const ACCENTS: Record<Exclude<Accent, 'zone'>, string> = { blue: colors.strain, green: colors.recGreen, violet: colors.violet, mono: colors.text }
export const ACCENT_LABEL: Record<Accent, string> = { zone: 'nach Erholung', blue: 'Blau', green: 'Grün', violet: 'Violett', mono: 'Grau' }

const pct = (v: number) => `${Math.round(v)}%`

function useAccent(): string {
  const accent = useHome((s) => s.prefs.accent)
  const m = useDayMetrics(useUi((s) => s.date))
  if (accent !== 'zone') return ACCENTS[accent]
  return m?.recovery != null ? recoveryColor(m.recovery) : colors.label
}

/** Serie fürs gewählte Trendfenster + Ø der 30 Tage davor */

/* -------------------------------- Bausteine -------------------------------- */

function MetricTile({ title, info, value, fmt, unit, f, color, k, a }: { k?: string; a?: MetricId; title: string; info: InfoKey; value: number | null; fmt?: (v: number) => string; unit: string; f: (d: DayMetrics) => number | null; color: string; better?: 'up' | 'down' | null }) {
  const date = useUi((s) => s.date)
  const s = useSeries(date, 30)
  const series = useMemo(() => s.map(f), [s, f])
  return <RowTile title={title} value={value} unit={unit} fmt={fmt} k={k} series={series} color={color} analysis={a} info={info} />
}

const ctlOf = (w: WellnessDay) => w.ctl
const weightOf = (w: WellnessDay) => w.weight
const tsbOf = (w: WellnessDay) => (w.ctl != null && w.atl != null ? w.ctl - w.atl : null)

/** 30-Tage-Verlauf eines Wellness-Felds */
function useWell(f: (w: WellnessDay) => number | null | undefined) {
  const date = useUi((s) => s.date)
  const q = useIntervals()
  return useMemo(() => {
    const day = isoDay(date)
    const by = new Map((q.data?.wellness ?? []).map((w) => [w.date, w]))
    const out: (number | null)[] = []
    for (let i = 29; i >= 0; i--) {
      const w = by.get(addDaysIso(day, -i))
      out.push(w ? (f(w) ?? null) : null)
    }
    return out
  }, [q.data, date, f])
}

/* --------------------------------- Widgets --------------------------------- */

/** Verbessern-Karte für den ganzen Tag: Erholung, Schlaf und Training zusammen */
function HomeAdvice() {
  const a = usePageAdvice('recovery')
  const b = usePageAdvice('sleep')
  const c = usePageAdvice('strain')
  const list = useMemo(() => {
    const seen = new Set<string>()
    // die Tageslage steht schon in der Karte „Heute“
    return [...a, ...b, ...c].filter((x) => !/^(Erholung (nur )?\d|Von heute fehlen)/.test(x.t) && !seen.has(x.t) && (seen.add(x.t), true))
  }, [a, b, c])
  return <AdviceCard list={list} max={2} />
}

function Hero() {
  const date = useUi((s) => s.date)
  const { openInfo } = useUi(useShallow((s) => ({ openInfo: s.openInfo })))
  const { heroStyle, aurora } = useHome((s) => s.prefs)
  const q = useIntervals()
  const m = useDayMetrics(date)
  const accent = useAccent()
  const recCol = m?.recovery != null ? recoveryColor(m.recovery) : colors.label
  const band = m?.target ? ([m.target[0] / 21, m.target[1] / 21] as [number, number]) : null
  const open = (k: InfoKey) => () => (tick(), openInfo(k))
  const loading = q.isPending && q.fetchStatus === 'fetching'

  let body: ReactNode
  if (loading) body = <div className="grid grid-cols-3 gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="mx-auto aspect-square w-full max-w-[104px] rounded-full" />)}</div>
  else if (heroStyle === 'focus')
    body = (
      <div className="relative flex items-center justify-around">
        <button type="button" onClick={open('sleep')} className="text-center">
          <p className="num text-xl" style={{ color: colors.sleep }}>{m?.sleepPct != null ? `${m.sleepPct}%` : '–'}</p>
          <p className="label">Schlaf</p>
          {m?.sleepSecs ? <p className="num text-xs text-label">{hm(m.sleepSecs)} h</p> : null}
        </button>
        <Ring progress={m?.recovery != null ? m.recovery / 100 : null} color={recCol} value="–" count={m?.recovery != null ? { n: m.recovery, fmt: pct } : undefined} label="Erholung" size={150} stroke={12} onClick={open('recovery')} />
        <button type="button" onClick={open('strain')} className="text-center">
          <p className="num text-xl" style={{ color: colors.strain }}>{m ? de1(m.strain) : '–'}</p>
          <p className="label">Tageslast</p>
          {m?.target && <p className="num text-xs text-label">Ziel {de1(m.target[0])}–{de1(m.target[1])}</p>}
        </button>
      </div>
    )
  else if (heroStyle === 'bars')
    body = (
      <div className="relative space-y-3">
        {(
          [
            ['Schlaf', m?.sleepPct ?? null, 100, colors.sleep, m?.sleepPct != null ? `${m.sleepPct} %${m.sleepSecs ? ` · ${hm(m.sleepSecs)} h` : ''}` : '–', 'sleep'],
            ['Erholung', m?.recovery ?? null, 100, recCol, m?.recovery != null ? `${m.recovery} %` : '–', 'recovery'],
            ['Tageslast', m?.strain ?? null, 21, colors.strain, m ? `${de1(m.strain)}${m.target ? ` · Ziel ${de1(m.target[0])}–${de1(m.target[1])}` : ''}` : '–', 'strain'],
          ] as const
        ).map(([l, v, max, c, txt, k]) => (
          <button key={l} type="button" onClick={open(k)} className="block w-full text-left">
            <div className="mb-1 flex justify-between text-xs">
              <span className="label">{l}</span>
              <span className="num">{txt}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-line">
              <motion.div className="h-full rounded-full" style={{ background: c, boxShadow: `0 0 8px ${alpha(c, 40)}` }} initial={{ width: 0 }} animate={{ width: `${((v ?? 0) / max) * 100}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
            </div>
          </button>
        ))}
      </div>
    )
  else
    body = (
      <div className="relative grid grid-cols-3 gap-2">
        <Ring progress={m?.sleepPct != null ? m.sleepPct / 100 : null} color={colors.sleep} value="–" count={m?.sleepPct != null ? { n: m.sleepPct, fmt: pct } : undefined} label="Schlaf" sub={m?.sleepSecs ? hm(m.sleepSecs) + ' h' : undefined} onClick={open('sleep')} />
        <Ring progress={m?.recovery != null ? m.recovery / 100 : null} color={recCol} value="–" count={m?.recovery != null ? { n: m.recovery, fmt: pct } : undefined} label="Erholung" onClick={open('recovery')} />
        <Ring progress={m ? m.strain / 21 : null} color={colors.strain} value="–" count={m ? { n: m.strain, fmt: de1 } : undefined} label="Tageslast" sub={m?.target ? `Ziel ${de1(m.target[0])}–${de1(m.target[1])}` : undefined} band={band} onClick={open('strain')} />
      </div>
    )
  return (
    <div className="card relative overflow-hidden px-3.5 py-3">
      {aurora && <Aurora color={accent} />}
      {body}
    </div>
  )
}

const currentHour = () => new Date().getHours()

function VerseTile() {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const on = useSettings((s) => s.verses)
  if (!on) return null
  const rec = m?.recovery ?? null
  const v0 = verseFor(isoDay(date), rec)
  const mood = moodFor(isTodaySelected(date) ? currentHour() : 12, v0.kind)
  const v = wisdomFor(isoDay(date), rec == null ? ['hope', 'joy', 'thanks'] : rec >= 67 ? ['effort', 'joy'] : rec >= 34 ? ['discipline', 'patience', 'hope'] : ['rest', 'patience'])
  return (
    <div className="card relative h-full min-h-28 overflow-hidden">
      <Landscape mood={mood} />
      <div className="relative flex h-full flex-col justify-end p-3.5 pt-8">
        <p className="font-serif text-[13px] leading-snug italic text-white drop-shadow">„{v.t}“</p>
        <p className="mt-1 text-xs text-white/70">frei nach {v.ref}</p>
      </div>
    </div>
  )
}

function Points() {
  const date = useUi((s) => s.date)
  const b = useBody(date)
  const w = useWellnessDay(date)
  const series = useWell(ctlOf)
  return <RowTile title="Fitnesspunkte" value={w?.ctl ?? null} k="ctl" series={series} color={colors.strain2} analysis="ctl" info="points" extra={b?.points ? `+${de1(b.points.earned7)} in 7 Tagen` : undefined} />
}

function FitAge() {
  const date = useUi((s) => s.date)
  const setTab = useUi((s) => s.setTab)
  const h = useHealthspan(date)
  const younger = (h?.ageDelta ?? 0) <= 0
  return (
    <Card title="Fitness-Alter · geschätzt" onClick={() => (tick(), setTab('age'), openUi('body'))} help="fitAge" className="h-full">
      <div className="flex items-center justify-between">
        <span className="num text-2xl">{h ? <CountUp value={h.fitnessAge} format={de1} /> : '–'}</span>
        <AgeBadge size={48} />
      </div>
      <p className="mt-1 text-xs" style={{ color: !h ? colors.label : younger ? colors.recGreen : colors.recRed }}>
        {h ? `${de1(Math.abs(h.ageDelta))} Jahre ${younger ? 'jünger' : 'älter'} · Tempo ${de1(h.paceOfAging)}x` : 'Geburtsjahr fehlt'}
      </p>
    </Card>
  )
}

function Weight() {
  const date = useUi((s) => s.date)
  const b = useBody(date)
  const series = useWell(weightOf)
  return <RowTile title="Gewicht" value={b?.weight ?? null} unit="kg" k="weight" series={series} color={colors.text} analysis="weight" info="weight" />
}

const int = (x: number) => Math.round(x).toLocaleString('de-DE')
const whole = (x: number) => String(Math.round(x))
const hrvOf = (d: DayMetrics) => d.hrv
const rhrOf = (d: DayMetrics) => d.restingHR

function Steps() {
  const date = useUi((s) => s.date)
  const goal = useSettings((s) => s.manual.stepGoal) ?? 10000
  const half = useTileSize() === 'half'
  const rows = useDaily(date, 30)
  const series = useMemo(() => rows.map((r) => r.steps), [rows])
  const v = series.at(-1) ?? null
  const extra = v == null ? `Ziel ${int(goal)}` : v >= goal ? <Chip c={colors.recGreen}>Ziel erreicht</Chip> : half ? `${Math.floor((v / goal) * 100)} % vom Ziel` : `Ziel ${int(goal)}`
  return <RowTile title="Schritte" value={v} fmt={int} k="steps" series={series} color={colors.strain2} analysis="steps" extra={extra} bars goal={goal} />
}

/** Etagen der Uhr; ohne Werte unsichtbar (Zepp gibt sie bisher nicht weiter) */
export function Floors() {
  const date = useUi((s) => s.date)
  const rows = useDaily(date, 30)
  const series = useMemo(() => rows.map((r) => r.floors ?? null), [rows])
  if (series.every((v) => v == null)) return null
  return <RowTile title="Etagen" value={series.at(-1)} fmt={int} k="floors" series={series} color={colors.strain} analysis="floors" />
}

function Form() {
  const date = useUi((s) => s.date)
  const w = useWellnessDay(date)
  const tsb = w?.ctl != null && w?.atl != null ? w.ctl - w.atl : null
  const series = useWell(tsbOf)
  return <RowTile title="Form" value={tsb} fmt={(x) => String(Math.round(x))} k="tsb" series={series} color={colors.recYellow} analysis="tsb" />
}

function StrainChart() {
  const date = useUi((s) => s.date)
  const s = useSeries(date, 7)
  const max = Math.max(10, ...s.map((d) => d.strain))
  return (
    <Card title="Belastung & Erholung · 7 Tage">
      <div className="flex h-24 items-end gap-1.5">
        {s.map((d, i) => (
          <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
            <div className="relative flex h-20 w-full items-end justify-center">
              <motion.div className="w-3/5 rounded-t" style={{ background: colors.strain }} initial={{ height: 0 }} animate={{ height: `${(d.strain / max) * 100}%` }} transition={{ delay: i * 0.05 }} />
              {d.recovery != null && <span className="absolute h-2 w-2 rounded-full" style={{ bottom: `${d.recovery * 0.8}%`, background: recoveryColor(d.recovery) }} />}
            </div>
            <span className="text-[12px] text-label">{d.date.slice(8, 10)}.</span>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-label">Balken = Tageslast · Punkt = Erholung</p>
    </Card>
  )
}

function Activities() {
  return <ActivityList acts={useDayActivities(useUi((s) => s.date))} />
}

/* -------------------------------- Registry -------------------------------- */

function SleepPlanHome() {
  const t = useTonight()
  if (!t) return null
  return (
    <div className="card h-full px-3.5 py-3">
      <div className="flex items-baseline justify-between">
        <p className="label">Ins Bett um</p>
        <p className="num text-xl">{toClock(t.b.bedMin)}</p>
      </div>
      <div className="mt-2">
        <SleepTimeline compact />
      </div>
    </div>
  )
}

function PeakTile() {
  const { data } = useIntervals()
  const r = useMemo(() => (data ? records(data.activities, data.wellness) : null), [data])
  const peak = r?.form.peak
  if (!peak) return null
  const now = peak.v > 0 ? (r.form.now ?? 0) / peak.v : 0
  return (
    <div className="card h-full px-3.5 py-3">
      <p className="label">Höchste Form</p>
      <p className="num text-xl">{peak.v.toFixed(1).replace('.', ',')}</p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, now * 100)}%`, background: colors.recYellow }} />
      </div>
      <p className="mt-0.5 text-[12px] text-label">jetzt {Math.round(now * 100)} % · {peak.date.slice(8, 10)}.{peak.date.slice(5, 7)}.{peak.date.slice(2, 4)}</p>
    </div>
  )
}

function useM() {
  return useDayMetrics(useUi((s) => s.date))
}

export interface WidgetDef {
  title: string
  desc: string
  sizes: WidgetSize[]
  Comp: () => ReactNode
}

export const WIDGETS: Record<WidgetId, WidgetDef> = {
  hero: { title: 'Ringe', desc: 'Schlaf, Erholung, Tageslast', sizes: ['full'], Comp: Hero },
  coach: { title: 'Dein Coach', desc: 'ein Satz zum Tag, Antippen öffnet den Coach', sizes: ['full'], Comp: CoachTile },
  hrv: { title: 'HRV', desc: 'mit deinem Normalbereich', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile a="hrv" k="hrv" title="HRV" info="hrv" value={m?.hrv ?? null} unit="ms" fmt={whole} f={hrvOf} color={colors.recGreen} /> } },
  rhr: { title: 'Ruhepuls', desc: 'mit deinem Normalbereich', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile a="rhr" k="rhr" title="Ruhepuls" info="rhr" value={m?.restingHR ?? null} unit="bpm" fmt={whole} f={rhrOf} color={colors.recRed} /> } },
  energy: { title: 'Energie', desc: 'dein Energie-Akku gerade', sizes: ['half', 'full'], Comp: EnergyTile },
  now: { title: 'Dein Tag', desc: 'Einschätzung deines Coaches ausführlich, mit Ampel und Limits', sizes: ['full'], Comp: NowCard },
  values: { title: 'Werte zusammen', desc: 'HRV, Ruhepuls, VO₂max und Energie in einer Karte', sizes: ['full'], Comp: ValuesCard },
  training: { title: 'Training', desc: 'dein letztes Training', sizes: ['full'], Comp: TrainingShort },
  weekstory: { title: 'Wochengeschichte', desc: 'Deine Woche, erzählt vom Datentrainer', sizes: ['full'], Comp: WeekStory },
  advice: { title: 'Verbessern', desc: 'Achtung, Tipps und was gut läuft', sizes: ['full'], Comp: HomeAdvice },
  verse: { title: 'Tagesvers', desc: 'Bibelvers passend zum Tag', sizes: ['full', 'half'], Comp: VerseTile },
  fact: { title: 'Wissen', desc: 'Studie oder Fakt des Tages, passend zu deinen Werten', sizes: ['full'], Comp: () => <FactCard slot="home" /> },
  week: { title: 'Wochenvergleich', desc: 'Training, Schritte, Schlaf und Erholung gegen die Vorwoche', sizes: ['full'], Comp: WeekTile },
  points: { title: 'Fitnesspunkte', desc: 'Trainingsbelastung (CTL), keine Leistung', sizes: ['half', 'full'], Comp: Points },
  fitAge: { title: 'Fitness-Alter', desc: 'Schätzung aus Schlaf, Bewegung, Training und Puls', sizes: ['half', 'full'], Comp: FitAge },
  resp: { title: 'Atemfrequenz', desc: 'mit Trend', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile a="respiration" k="respiration" title="Atemfrequenz" info="resp" value={m?.respiration ?? null} unit="/min" f={(d) => d.respiration} color={colors.strain2} better={null} /> } },
  spo2: { title: 'SpO2', desc: 'Sauerstoffsättigung', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile a="spO2" k="spO2" title="SpO2" info="spo2" value={m?.spO2 ?? null} unit="%" f={(d) => d.spO2} color={colors.sleep} better={null} /> } },
  weight: { title: 'Gewicht', desc: 'letzte Messung, 30-T.-Verlauf', sizes: ['half', 'full'], Comp: Weight },
  steps: { title: 'Schritte', desc: 'Fortschritt zum Tagesziel', sizes: ['half', 'full'], Comp: Steps },
  floors: { title: 'Etagen', desc: 'mit Trend, aus Health Connect', sizes: ['half', 'full'], Comp: Floors },
  kcal: { title: 'Kalorien', desc: 'aktiv, passiv und Durchschnitte', sizes: ['half', 'full'], Comp: KcalTile },
  hc: { title: 'Vom Handy', desc: 'Sauerstoff, Atmung, Puls aus Health Connect', sizes: ['full'], Comp: HcCard },
  form: { title: 'Form (TSB)', desc: 'frisch oder müde', sizes: ['half', 'full'], Comp: Form },
  strainChart: { title: '7-Tage-Diagramm', desc: 'Belastung und Erholung', sizes: ['full'], Comp: StrainChart },
  blessing: { title: 'Morgen-/Abendsegen', desc: 'Luthers Segen zur Tageszeit', sizes: ['full', 'half'], Comp: BlessingTile },
  psalm: { title: 'Psalm der Woche', desc: 'jede Woche ein Psalm', sizes: ['full', 'half'], Comp: PsalmTile },
  gratitude: { title: 'Dankbarkeit', desc: 'ein Satz am Tag', sizes: ['half', 'full'], Comp: GratitudeTile },
  stille: { title: 'Stille-Minute', desc: 'Atemgebet, hebt die HRV', sizes: ['half', 'full'], Comp: StilleTile },
  sleepPlan: { title: 'Schlafplan', desc: 'Zubettgehzeit mit Zeitleiste', sizes: ['full'], Comp: SleepPlanHome },
  lumo: { title: 'Lumo', desc: 'Gedanke und Analyse des Tages', sizes: ['full'], Comp: () => <LumoCard ctx="home" /> },
  leagues: { title: 'Alle Ränge', desc: 'Laufen, Rad, Training, Erholung, Schlaf', sizes: ['full'], Comp: LeagueTable },
  records: { title: 'Höchste Form', desc: 'Allzeit-Bestwert', sizes: ['half', 'full'], Comp: PeakTile },
  window: { title: 'Bestes Zeitfenster', desc: 'wann es zwischen Dienst und Schlaf hell und trocken ist', sizes: ['full'], Comp: () => <OutdoorCard /> },
  look: { title: 'Seit deinem letzten Blick', desc: 'was seit dem vorigen Öffnen dazukam', sizes: ['full'], Comp: LastLookCard },
  clash: { title: 'Zwei Werte widersprechen sich', desc: 'erscheint nur, wenn Messwerte nicht zusammenpassen', sizes: ['full'], Comp: ClashCard },
  find: { title: 'Fundstück', desc: 'ein zufälliger Trainingstag aus deinem Archiv', sizes: ['full'], Comp: FindCard },
  felt: { title: 'Dein Gefühl', desc: 'wie es dir geht, so oft du willst; der Coach berücksichtigt „Erschöpft“', sizes: ['full'], Comp: FeelTile },
  ask: { title: 'Frag deine Daten', desc: 'Frage eintippen, Antwort aus deiner ganzen Historie', sizes: ['full'], Comp: AskCard },
  yearago: { title: 'Heute vor einem Jahr', desc: 'was du trainiert hast und wie fit du warst', sizes: ['full'], Comp: YearAgoCard },
  sabbath: { title: 'Ruhetag', desc: 'erscheint, wenn die App heute Ruhe empfiehlt', sizes: ['full'], Comp: SabbathCard },
  review: { title: 'Jahresrückblick', desc: 'erscheint vom 20.12. bis 7.1.', sizes: ['full'], Comp: () => <YearReviewButton banner /> },
  challenges: { title: 'Herausforderungen', desc: 'laufende Challenges', sizes: ['full'], Comp: ChallengesHome },
  phase: { title: 'Phase', desc: 'krank, verletzt, Urlaub … mit Lumo', sizes: ['full'], Comp: PhaseCard },
  commute: { title: 'Pendeln zu Fuß', desc: 'Woche, Jahr, Monate, Motivation', sizes: ['full'], Comp: CommuteCard },
  gear: { title: 'Ausrüstung', desc: 'Kilometer und Restlebensdauer', sizes: ['full'], Comp: GearCard },
  feel: { title: 'Befinden', desc: 'Stress, Stimmung, Muskelkater 14 Tage', sizes: ['full'], Comp: FeelCard },
  field1: { title: 'Datenfeld 1', desc: 'frei wählbarer Wert', sizes: ['half', 'full'], Comp: () => <FieldTile slot="field1" /> },
  field2: { title: 'Datenfeld 2', desc: 'frei wählbarer Wert', sizes: ['half', 'full'], Comp: () => <FieldTile slot="field2" /> },
  field3: { title: 'Datenfeld 3', desc: 'frei wählbarer Wert', sizes: ['half', 'full'], Comp: () => <FieldTile slot="field3" /> },
  field4: { title: 'Datenfeld 4', desc: 'frei wählbarer Wert', sizes: ['half', 'full'], Comp: () => <FieldTile slot="field4" /> },
  caffeine: { title: 'Koffein-Uhr', desc: 'ein Tipp pro Kaffee, Rest zur Bettzeit', sizes: ['full', 'half'], Comp: CaffeineTile },
  durability: { title: 'Durchhaltevermögen', desc: 'Puls-Drift langer Einheiten', sizes: ['full'], Comp: DurabilityCard },
  changes: { title: 'Was hat sich geändert', desc: 'letzte 4 Wochen gegen die 4 davor', sizes: ['full'], Comp: ChangesCard },
  activities: { title: 'Aktivitäten', desc: 'Einheiten des Tages', sizes: ['full', 'half'], Comp: Activities },
}
