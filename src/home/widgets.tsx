import { wisdomFor } from '../lib/lumoWisdom'
import { CoachNote } from '../coach/CoachNote'
import { useShallow } from 'zustand/react/shallow'
// oxlint-disable react/only-export-components -- Registry-Datei: Kacheln + Metadaten gehören zusammen
import { HcCard, useHc } from '../components/extras/HcCard'
import { motion } from 'framer-motion'
import { Info, NotebookPen } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { isoDay } from '../api/intervals'
import { useBody, useDayActivities, useDayMetrics, useHealthspan, useIntervals, useSeries, useStandings, useWellnessDay } from '../api/queries'
import { BlessingTile, GratitudeTile, PsalmTile, StilleTile } from '../components/Faith'
import { SleepTimeline } from '../components/SleepPlan'
import { useTonight } from '../lib/useTonight'
import { LeagueTable, TierBadge } from '../components/League'
import { LumoCard } from '../components/lumo/LumoCard'
import { SuggestionCard } from '../components/extras/SuggestionCard'
import { SabbathCard, WeatherLine } from '../components/extras/MorningBrief'
import { YearReviewButton } from '../components/extras/YearReview'
import { ChallengesHome } from '../components/extras/Goals'
import { PhaseCard } from '../components/extras/Phase'
import { AcwrTile, CaffeineTile, ChangesCard, CommuteCard, DurabilityCard, FeelCard, FieldTile, GearCard } from '../components/extras/Smart'
import { records } from '../utils/records'
import { toClock } from '../utils/sleepPlan'
import { ActivityList } from '../components/ActivityList'
import { Card, Skeleton } from '../components/Card'
import { InsightsCard, ReadinessCard } from '../components/Readiness'
import { moodFor, verseFor } from '../lib/verses'
import { Landscape } from '../components/Landscape'
import { CountUp } from '../components/CountUp'
import { AgeBadge, Aurora, BatteryScene, FlameScene, HeartScene, MoonScene, SummitScene } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { Sparkline } from '../components/Sparkline'
import { de1, hm, hoursDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useHome, type Accent, type WidgetId, type WidgetSize } from '../store/homeStore'
import { HABITS, useJournal } from '../store/journalStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi, type InfoKey } from '../store/uiStore'
import { colors, recoveryColor } from '../theme/tokens'
import type { DayMetrics } from '../utils/biometricsEngine'
import { coachTip } from '../utils/coach'
import { habitImpact } from '../utils/trends'

export const ACCENTS: Record<Exclude<Accent, 'zone'>, string> = { blue: colors.strain, green: colors.recGreen, violet: '#A28FE0', mono: '#d0d3d9' }
export const ACCENT_LABEL: Record<Accent, string> = { zone: 'nach Erholung', blue: 'Blau', green: 'Grün', violet: 'Violett', mono: 'Grau' }

const pct = (v: number) => `${Math.round(v)}%`
const avg = (v: (number | null)[]) => {
  const n = v.filter((x): x is number => x != null)
  return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null
}
const infoIcon = <Info size={13} className="text-label" aria-hidden />

function useAccent(): string {
  const accent = useHome((s) => s.prefs.accent)
  const m = useDayMetrics(useUi((s) => s.date))
  if (accent !== 'zone') return ACCENTS[accent]
  return m?.recovery != null ? recoveryColor(m.recovery) : colors.label
}

/** Serie fürs gewählte Trendfenster + Ø der 30 Tage davor */
function useTrend(f: (d: DayMetrics) => number | null): [(number | null)[], number | null] {
  const date = useUi((s) => s.date)
  const range = useHome((s) => s.prefs.trendRange)
  const s = useSeries(date, 31)
  return [s.slice(-range).map(f), avg(s.slice(0, -1).map(f))]
}

/* -------------------------------- Bausteine -------------------------------- */

function MetricTile({ title, info, value, fmt, unit, f, color, better, k }: { k?: string; title: string; info: InfoKey; value: number | null; fmt?: (v: number) => string; unit: string; f: (d: DayMetrics) => number | null; color: string; better: 'up' | 'down' | null }) {
  const openInfo = useUi((s) => s.openInfo)
  const showDeltas = useHome((s) => s.prefs.showDeltas)
  const [series, base] = useTrend(f)
  const delta = value != null && base != null ? value - base : null
  const flat = delta == null || Math.abs(delta) < 0.05
  const good = flat || better == null ? null : better === 'up' ? delta! > 0 : delta! < 0
  const fm = fmt ?? ((v: number) => String(Math.round(v * 10) / 10).replace('.', ','))
  return (
    <Card title={title} onClick={() => (tick(), openInfo(info))} action={infoIcon} className="h-full">
      <div className="flex items-baseline gap-1">
        <span className="num text-2xl">{value == null ? '–' : <CountUp value={value} format={fm} />}</span>
        {value != null && unit && <span className="text-xs text-label">{unit}</span>}
      </div>
      {showDeltas && !k && (
        <p className="mb-1 text-xs" style={{ color: good == null ? colors.label : good ? colors.recGreen : colors.recRed }}>
          {delta == null ? 'kein Vergleich' : flat ? 'wie der 30-Tage-Schnitt' : `${delta > 0 ? '+' : '−'}${String(Math.abs(Math.round(delta * 10) / 10)).replace('.', ',')} zum 30-Tage-Schnitt`}
        </p>
      )}
      <Sparkline values={series} color={color} />
      {k && <CoachNote k={k} v={value} compact />}
    </Card>
  )
}

/* --------------------------------- Widgets --------------------------------- */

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
        </button>
        <Ring progress={m?.recovery != null ? m.recovery / 100 : null} color={recCol} value="–" count={m?.recovery != null ? { n: m.recovery, fmt: pct } : undefined} label="Erholung" size={150} stroke={12} onClick={open('recovery')} />
        <button type="button" onClick={open('strain')} className="text-center">
          <p className="num text-xl" style={{ color: colors.strain }}>{m ? de1(m.strain) : '–'}</p>
          <p className="label">Belastung</p>
        </button>
      </div>
    )
  else if (heroStyle === 'bars')
    body = (
      <div className="relative space-y-3">
        {(
          [
            ['Schlaf', m?.sleepPct ?? null, 100, colors.sleep, m?.sleepPct != null ? `${m.sleepPct} %` : '–', 'sleep'],
            ['Erholung', m?.recovery ?? null, 100, recCol, m?.recovery != null ? `${m.recovery} %` : '–', 'recovery'],
            ['Belastung', m?.strain ?? null, 21, colors.strain, m ? de1(m.strain) : '–', 'strain'],
          ] as const
        ).map(([l, v, max, c, txt, k]) => (
          <button key={l} type="button" onClick={open(k)} className="block w-full text-left">
            <div className="mb-1 flex justify-between text-xs">
              <span className="label">{l}</span>
              <span className="num">{txt}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-line">
              <motion.div className="h-full rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}66` }} initial={{ width: 0 }} animate={{ width: `${((v ?? 0) / max) * 100}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
            </div>
          </button>
        ))}
      </div>
    )
  else
    body = (
      <div className="relative grid grid-cols-3 gap-2">
        <Ring progress={m?.sleepPct != null ? m.sleepPct / 100 : null} color={colors.sleep} value="–" count={m?.sleepPct != null ? { n: m.sleepPct, fmt: pct } : undefined} label="Schlaf" sub={m?.sleepSecs ? hm(m.sleepSecs) + ' h' : undefined} onClick={open('sleep')} />
        <Ring progress={m?.recovery != null ? m.recovery / 100 : null} color={recCol} value="–" count={m?.recovery != null ? { n: m.recovery, fmt: pct } : undefined} label="Erholung" sub={m?.status === 'building' ? 'vorläufig' : undefined} onClick={open('recovery')} />
        <Ring progress={m ? m.strain / 21 : null} color={colors.strain} value="–" count={m ? { n: m.strain, fmt: de1 } : undefined} label="Belastung" sub={m?.target ? `Ziel ${de1(m.target[0])}–${de1(m.target[1])}` : undefined} band={band} onClick={open('strain')} />
      </div>
    )
  return (
    <div className="card relative overflow-hidden p-4">
      {aurora && <Aurora color={accent} />}
      {body}
    </div>
  )
}

function Tip() {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const tip = coachTip(m, isTodaySelected(date))
  const recCol = m?.recovery != null ? recoveryColor(m.recovery) : colors.text
  const Art = m?.zone === 'red' ? MoonScene : m?.zone === 'green' ? FlameScene : HeartScene
  return (
    <Card title="Tagestipp">
      <motion.div key={tip.title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold" style={{ color: recCol }}>{tip.title}</p>
          <p className="text-xs leading-snug text-text/75">{tip.text}</p>
        </div>
        <Art size={44} />
      </motion.div>
    </Card>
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

function Week() {
  const date = useUi((s) => s.date)
  const s = useSeries(date, 7)
  const dow = (date.getDay() + 6) % 7
  const week = s.slice(-(dow + 1))
  const rec = avg(week.map((d) => d.recovery))
  const sleep = avg(week.map((d) => d.sleepSecs))
  const items: [string, string, string][] = [
    ['Ø Erholung', rec != null ? `${Math.round(rec)} %` : '–', rec != null ? recoveryColor(rec) : colors.label],
    ['Σ Strain', de1(week.reduce((a, d) => a + d.strain, 0)), colors.strain],
    ['Ø Schlaf', sleep != null ? `${hm(sleep)} h` : '–', colors.sleep],
    ['Aktive Tage', `${week.filter((d) => d.strain > 0).length}/${week.length}`, colors.text],
  ]
  return (
    <Card title="Diese Woche">
      <div className="grid grid-cols-4 gap-1 text-center">
        {items.map(([k, v, c]) => (
          <div key={k}>
            <p className="num text-base" style={{ color: c }}>{v}</p>
            <p className="text-[11px] leading-tight text-label">{k}</p>
          </div>
        ))}
      </div>
    </Card>
  )
}

function Energy() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const b = useBody(date)
  return (
    <Card title="Energie-Akku" onClick={() => (tick(), openInfo('energy'))} action={infoIcon} className="h-full">
      <div className="flex items-center justify-between">
        <span className="num text-2xl">{b?.energy != null ? <CountUp value={b.energy} format={pct} /> : '–'}</span>
        <BatteryScene level={b?.energy ?? null} size={56} />
      </div>
      <p className="mt-1 text-xs text-label">{isTodaySelected(date) ? 'jetzt' : 'am Abend'}</p>
    </Card>
  )
}

function Points() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const b = useBody(date)
  const q = useIntervals()
  const ctl = (q.data?.wellness ?? []).filter((w) => w.date <= isoDay(date)).slice(-42).map((w) => w.ctl)
  return (
    <Card title="Fitnesspunkte" onClick={() => (tick(), openInfo('points'))} action={infoIcon} className="h-full">
      <div className="flex items-center justify-between">
        <span className="num text-2xl">{b?.points ? <CountUp value={b.points.points} format={de1} /> : '–'}</span>
        <SummitScene size={60} progress={b?.points ? b.points.points / Math.max(1, b.points.peak) : 0.5} />
      </div>
      <p className="mt-1 text-xs" style={{ color: b?.points && b.points.earned7 > 0 ? colors.recGreen : colors.label }}>
        {b?.points ? `+${de1(b.points.earned7)} gesammelt · ${b.points.week == null ? '' : `${b.points.week >= 0 ? '+' : '−'}${de1(Math.abs(b.points.week))} netto`}` : '–'}
      </p>
      <Sparkline values={ctl} color={colors.strain2} height={22} />
      <CoachNote k="ctl" v={q.data?.wellness.find((w) => w.date === isoDay(date))?.ctl} compact />
    </Card>
  )
}

function FitAge() {
  const date = useUi((s) => s.date)
  const setTab = useUi((s) => s.setTab)
  const h = useHealthspan(date)
  const younger = (h?.ageDelta ?? 0) <= 0
  return (
    <Card title="Fitness-Alter" onClick={() => (tick(), setTab('age'))} action={infoIcon} className="h-full">
      <div className="flex items-center justify-between">
        <span className="num text-2xl">{h ? <CountUp value={h.fitnessAge} format={de1} /> : '–'}</span>
        <AgeBadge size={48} />
      </div>
      <p className="mt-1 text-xs" style={{ color: !h ? colors.label : younger ? colors.recGreen : colors.recRed }}>
        {h ? `${de1(Math.abs(h.ageDelta))} J. ${younger ? 'jünger' : 'älter'} · Tempo ${de1(h.paceOfAging)}x${h.status === 'INSUFFICIENT_DATA' ? ' · vorläufig' : ''}` : 'Geburtsjahr fehlt'}
      </p>
    </Card>
  )
}

function Weight() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const b = useBody(date)
  const q = useIntervals()
  return (
    <Card title="Gewicht" onClick={() => (tick(), openInfo('weight'))} action={infoIcon} className="h-full">
      <div className="flex items-baseline gap-1">
        <span className="num text-2xl">{b?.weight != null ? <CountUp value={b.weight} format={de1} /> : '–'}</span>
        {b?.weight != null && <span className="text-xs text-label">kg</span>}
      </div>
      <Sparkline values={(q.data?.wellness ?? []).filter((w) => w.date <= isoDay(date)).slice(-30).map((w) => w.weight)} color={colors.text} />
      <CoachNote k="weight" v={b?.weight} compact />
    </Card>
  )
}

function Steps() {
  const date = useUi((s) => s.date)
  const w = useWellnessDay(date)
  const goal = useSettings((s) => s.manual.stepGoal) ?? 10000
  const hc = useHc(date)
  const v = Math.max(w?.steps ?? 0, hc?.day?.steps ?? 0) || null
  return (
    <Card title="Schritte" className="h-full">
      <div className="flex items-center gap-3">
        <Ring progress={v != null ? Math.min(1, v / goal) : null} color={colors.recGreen} value={v != null ? `${Math.round((v / goal) * 100)}%` : '–'} label="" size={64} stroke={6} />
        <div>
          <p className="num text-xl">{v != null ? <CountUp value={v} format={(x) => Math.round(x).toLocaleString('de-DE')} /> : '–'}</p>
          <p className="text-xs text-label">Ziel {goal.toLocaleString('de-DE')}</p>
        </div>
      </div>
      <CoachNote k="steps" v={v} compact />
    </Card>
  )
}

function SleepNeed() {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const goal = useSettings((s) => s.manual.sleepGoalH)
  return (
    <Card title="Schlafbedarf heute Nacht" className="h-full">
      <div className="flex items-center gap-3">
        <MoonScene size={70} />
        <div>
          <p className="num text-xl">{m ? hoursDe(m.need.totalH) : '–'}</p>
          <p className="text-xs text-label">{m ? `+${hoursDe(m.need.strainH)} Belastung · +${hoursDe(m.need.debtH)} Schuld` : ''}{goal ? ` · dein Ziel ${de1(goal)} h` : ''}</p>
        </div>
      </div>
    </Card>
  )
}

function Form() {
  const date = useUi((s) => s.date)
  const w = useWellnessDay(date)
  const tsb = w?.ctl != null && w?.atl != null ? w.ctl - w.atl : null
  const label = tsb == null ? 'keine Daten' : tsb > 5 ? 'frisch' : tsb > -10 ? 'ausgeglichen' : tsb > -30 ? 'im Training' : 'überlastet'
  const c = tsb == null ? colors.label : tsb > 5 ? colors.recGreen : tsb > -10 ? colors.text : tsb > -30 ? colors.recYellow : colors.recRed
  return (
    <Card title="Form (TSB)" className="h-full">
      <p className="num text-2xl" style={{ color: c }}>{tsb != null ? Math.round(tsb) : '–'}</p>
      <p className="text-xs text-label">{label} · Fitness {w?.ctl != null ? Math.round(w.ctl) : '–'} / Ermüdung {w?.atl != null ? Math.round(w.atl) : '–'}</p>
      <CoachNote k="tsb" v={tsb} compact />
    </Card>
  )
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
            <span className="text-[10px] text-label">{d.date.slice(8, 10)}.</span>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-label">Balken = Strain · Punkt = Erholung</p>
    </Card>
  )
}

function Journal() {
  const date = useUi((s) => s.date)
  const setJournalOpen = useUi((s) => s.setJournalOpen)
  const e = useJournal((s) => s.entries[isoDay(date)])
  const tags = e ? HABITS.filter((h) => e[h.key]).map((h) => h.label) : []
  return (
    <Card title="Journal" onClick={() => (tick(), setJournalOpen(true))} action={<NotebookPen size={14} className="text-label" />} className="h-full">
      {e ? (
        <>
          <p className="text-sm">{e.feeling ? ['Erschöpft', 'Müde', 'Okay', 'Gut', 'Top'][e.feeling - 1] : 'kein Check-in'}{e.stress ? ` · Stress ${e.stress}/5` : ''}</p>
          <p className="text-xs text-label">{tags.length ? tags.join(', ') : 'keine Gewohnheiten markiert'}</p>
          {e.note && <p className="mt-1 line-clamp-2 text-xs text-text/80">{e.note}</p>}
        </>
      ) : (
        <p className="text-sm text-label">Noch kein Eintrag. Tippen zum Ausfüllen.</p>
      )}
    </Card>
  )
}

function Habits() {
  const date = useUi((s) => s.date)
  const entries = useJournal((s) => s.entries)
  const impact = habitImpact(useSeries(date, 90), entries).filter((h) => h.delta != null).sort((a, b) => Math.abs(b.delta!) - Math.abs(a.delta!))
  return (
    <Card title="Was deine Erholung beeinflusst">
      {impact.length ? (
        <ul className="space-y-1 text-sm">
          {impact.slice(0, 3).map((h) => (
            <li key={h.key} className="flex justify-between">
              <span>{h.label}</span>
              <span className="num" style={{ color: h.delta! >= 0 ? colors.recGreen : colors.recRed }}>{h.delta! >= 0 ? '+' : '−'}{Math.abs(h.delta!)} %</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-label">Sobald du ein paar Tage Journal geführt hast, siehst du hier, was dir guttut.</p>
      )}
    </Card>
  )
}

function Goal() {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const t = m?.target
  const p = t && m ? Math.min(1, m.strain / t[1]) : 0
  return (
    <Card title="Tagesziel Belastung">
      {t && m ? (
        <>
          <div className="relative mb-1 h-3 overflow-hidden rounded-full bg-line">
            <span className="absolute top-0 bottom-0 bg-text/20" style={{ left: `${(t[0] / t[1]) * 100}%`, right: 0 }} />
            <motion.div className="h-full rounded-full" style={{ background: colors.strain }} initial={{ width: 0 }} animate={{ width: `${p * 100}%` }} />
          </div>
          <p className="text-xs text-label">{de1(m.strain)} von {de1(t[0])}–{de1(t[1])} · {m.strain >= t[0] ? (m.strain > t[1] ? 'über dem Ziel' : 'im Zielbereich') : `noch ${de1(t[0] - m.strain)}`}</p>
        </>
      ) : (
        <p className="text-sm text-label">Ziel braucht einen Erholungswert.</p>
      )}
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
    <div className="card h-full p-3.5">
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

function LeagueTile() {
  const date = useUi((s) => s.date)
  const now = useStandings(date)?.fitness.now
  const setTab = useUi((s) => s.setTab)
  if (!now) return null
  return (
    <button type="button" onClick={() => setTab('age')} className="card flex h-full w-full items-center gap-2 p-3 text-left">
      <TierBadge tier={now.league} size={44} />
      <div className="min-w-0">
        <p className="label">Rang · Gesamtfitness</p>
        <p className="text-sm leading-tight font-bold">{now.name}</p>
        <p className="num text-xs text-label">{Math.round(now.score)} / 100</p>
      </div>
    </button>
  )
}

function PeakTile() {
  const { data } = useIntervals()
  const r = useMemo(() => (data ? records(data.activities, data.wellness) : null), [data])
  const peak = r?.form.peak
  if (!peak) return null
  const now = r.form.now ?? 0
  return (
    <div className="card h-full p-3.5">
      <p className="label">Höchste Form</p>
      <p className="num text-xl">{peak.v.toFixed(1).replace('.', ',')}</p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (now / peak.v) * 100)}%`, background: '#E3B05F' }} />
      </div>
      <p className="mt-0.5 text-[11px] text-label">jetzt {Math.round((now / peak.v) * 100)} % · {peak.date.slice(8, 10)}.{peak.date.slice(5, 7)}.{peak.date.slice(2, 4)}</p>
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
  hero: { title: 'Ringe', desc: 'Schlaf, Erholung, Belastung', sizes: ['full'], Comp: Hero },
  readiness: { title: 'Trainingsbereitschaft', desc: 'intensiv, normal, reduziert oder Pause', sizes: ['full', 'half'], Comp: ReadinessCard },
  insights: { title: 'Hinweise', desc: 'Zusammenhänge aus HRV, Schlaf, Last', sizes: ['full', 'half'], Comp: () => <InsightsCard empty /> },
  verse: { title: 'Tagesvers', desc: 'Bibelvers passend zum Tag', sizes: ['full', 'half'], Comp: VerseTile },
  tip: { title: 'Tagestipp', desc: 'Empfehlung aus Erholung und Schlaf', sizes: ['full', 'half'], Comp: Tip },
  week: { title: 'Wochenbilanz', desc: 'Ø Erholung, Σ Strain, Schlaf', sizes: ['full', 'half'], Comp: Week },
  energy: { title: 'Energie-Akku', desc: 'geschätzte Energie über den Tag', sizes: ['half', 'full'], Comp: Energy },
  points: { title: 'Fitnesspunkte', desc: 'sammeln und verlieren', sizes: ['half', 'full'], Comp: Points },
  fitAge: { title: 'Fitness-Alter', desc: 'biologisches Alter und Tempo', sizes: ['half', 'full'], Comp: FitAge },
  hrv: { title: 'HRV', desc: 'mit Trend', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile k="hrv" title="HRV" info="hrv" value={m?.hrv ?? null} unit="ms" f={(d) => d.hrv} color={colors.recGreen} better="up" /> } },
  rhr: { title: 'Ruhepuls', desc: 'mit Trend', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile k="rhr" title="Ruhepuls" info="rhr" value={m?.restingHR ?? null} unit="bpm" f={(d) => d.restingHR} color={colors.recRed} better="down" /> } },
  resp: { title: 'Atemfrequenz', desc: 'mit Trend', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile k="respiration" title="Atemfrequenz" info="resp" value={m?.respiration ?? null} unit="/min" f={(d) => d.respiration} color={colors.strain2} better={null} /> } },
  sleepDur: { title: 'Schlafdauer', desc: 'mit Trend', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile k="sleepH" title="Schlafdauer" info="sleepDur" value={m?.sleepSecs != null ? m.sleepSecs / 3600 : null} fmt={(v) => hm(v * 3600)} unit="h" f={(d) => (d.sleepSecs != null ? d.sleepSecs / 3600 : null)} color={colors.sleep} better="up" /> } },
  spo2: { title: 'SpO2', desc: 'Sauerstoffsättigung', sizes: ['half', 'full'], Comp: () => { const m = useM(); return <MetricTile k="spO2" title="SpO2" info="spo2" value={m?.spO2 ?? null} unit="%" f={(d) => d.spO2} color={colors.sleep} better={null} /> } },
  sleepNeed: { title: 'Schlafbedarf', desc: 'für heute Nacht', sizes: ['full', 'half'], Comp: SleepNeed },
  weight: { title: 'Gewicht', desc: 'letzte Messung, 30-T.-Verlauf', sizes: ['half', 'full'], Comp: Weight },
  steps: { title: 'Schritte', desc: 'Fortschritt zum Tagesziel', sizes: ['half', 'full'], Comp: Steps },
  hc: { title: 'Vom Handy', desc: 'Sauerstoff, Atmung, Puls aus Health Connect', sizes: ['full'], Comp: HcCard },
  form: { title: 'Form (TSB)', desc: 'frisch oder müde', sizes: ['half', 'full'], Comp: Form },
  strainChart: { title: '7-Tage-Diagramm', desc: 'Belastung und Erholung', sizes: ['full'], Comp: StrainChart },
  goal: { title: 'Tagesziel Belastung', desc: 'Fortschritt zum Ziel-Strain', sizes: ['full', 'half'], Comp: Goal },
  journal: { title: 'Journal', desc: 'heutiger Eintrag', sizes: ['half', 'full'], Comp: Journal },
  habits: { title: 'Einflüsse', desc: 'Journal-Analyse', sizes: ['full'], Comp: Habits },
  blessing: { title: 'Morgen-/Abendsegen', desc: 'Luthers Segen zur Tageszeit', sizes: ['full', 'half'], Comp: BlessingTile },
  psalm: { title: 'Psalm der Woche', desc: 'jede Woche ein Psalm', sizes: ['full', 'half'], Comp: PsalmTile },
  gratitude: { title: 'Dankbarkeit', desc: 'ein Satz am Tag', sizes: ['half', 'full'], Comp: GratitudeTile },
  stille: { title: 'Stille-Minute', desc: 'Atemgebet, hebt die HRV', sizes: ['half', 'full'], Comp: StilleTile },
  sleepPlan: { title: 'Schlafplan', desc: 'Zubettgehzeit mit Zeitleiste', sizes: ['full'], Comp: SleepPlanHome },
  league: { title: 'Rang', desc: 'Gesamtfitness-Einstufung', sizes: ['half', 'full'], Comp: LeagueTile },
  lumo: { title: 'Lumo', desc: 'Gedanke und Analyse des Tages', sizes: ['full'], Comp: () => <LumoCard ctx="home" /> },
  leagues: { title: 'Alle Ränge', desc: 'Laufen, Rad, Training, Erholung, Schlaf', sizes: ['full'], Comp: LeagueTable },
  records: { title: 'Höchste Form', desc: 'Allzeit-Bestwert', sizes: ['half', 'full'], Comp: PeakTile },
  suggest: { title: 'Trainingsvorschlag', desc: 'passend zur Erholung, auf Tipp in Intervals', sizes: ['full'], Comp: () => <SuggestionCard /> },
  weather: { title: 'Wetter-Fenster', desc: 'beste Trainingszeit heute/morgen', sizes: ['full', 'half'], Comp: WeatherLine },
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
  acwr: { title: 'Belastungsampel', desc: 'Verletzungsrisiko (akut:chronisch)', sizes: ['half', 'full'], Comp: AcwrTile },
  caffeine: { title: 'Koffein-Uhr', desc: 'ein Tipp pro Kaffee, Rest zur Bettzeit', sizes: ['full', 'half'], Comp: CaffeineTile },
  durability: { title: 'Durchhaltevermögen', desc: 'Puls-Drift langer Einheiten', sizes: ['full'], Comp: DurabilityCard },
  changes: { title: 'Was hat sich geändert', desc: 'letzte 4 Wochen gegen die 4 davor', sizes: ['full'], Comp: ChangesCard },
  activities: { title: 'Aktivitäten', desc: 'Einheiten des Tages', sizes: ['full', 'half'], Comp: Activities },
}
