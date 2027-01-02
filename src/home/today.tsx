import { BatteryCharging, CalendarDays, ChevronDown, ChevronRight, TriangleAlert } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { isoDay } from '../api/intervals'
import { useBody, useDaily, useDayMetrics, useIntervals, useVo2Series } from '../api/queries'
import { MIN_N } from '../utils/vo2train'
import { hrWarning } from '../utils/hrWarning'
import { useVo2Store } from '../store/vo2Store'
import { LEVEL_TONE } from '../coach/judge'
import { TONE_COLOR } from '../coach/RowTile'
import { useCoachNow } from '../coach/coachNow'
import { useAskAbout } from '../coach/Feedback'
import { brief } from '../coach/voice'
import { useJudge } from '../coach/useCoach'
import { Card } from '../components/Card'
import { Chip } from '../components/Chip'
import { useDataStatus, useStop, useSuggestion, useTrainWindow } from '../components/extras/hooks'
import { LimitsWithAmpel } from '../components/extras/LimitCard'
import { useAcwr } from '../components/extras/smartHooks'
import { BatteryScene } from '../components/Illustrations'
import { LumoFace } from '../components/lumo/LumoFace'
import { SayLine } from '../components/lumo/SayLine'
import { DayChart } from '../components/DayChart'
import { de1, hm, typeDe } from '../lib/format'
import { openValue, type Goal } from '../lib/go'
import { tick } from '../lib/haptics'
import { wisdomFor } from '../lib/lumoWisdom'
import { useTonight } from '../lib/useTonight'
import { useLate, useOutlook } from '../lib/useBrain'
import { forecastLine } from '../utils/brainText'
import { useHome } from '../store/homeStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { colors, fadeY } from '../theme/tokens'
import { MiniTile } from './MiniTile'
import { addDaysIso } from '../utils/biometricsEngine'
import { coachTip } from '../utils/coach'
import { nb } from '../utils/nb'
import { listDe } from '../utils/dataStatus'
import { KIND_LABEL, minOfDay } from '../utils/shifts'
import { toClock } from '../utils/sleepPlan'
import { monday } from '../utils/sport'

/** Ein Rat für den Tag: Überschrift und höchstens zwei Gründe. Heute spricht der Coach aus einem Guss, frühere Tage behalten Rat und Gründe von damals */
function useDayTalk() {
  const date = useUi((s) => s.date)
  const today = isTodaySelected(date)
  const m = useDayMetrics(date)
  const stop = useStop(date)
  const acwr = useAcwr()
  const sug = useSuggestion(date)
  const st = useDataStatus(date)
  const late = useLate()
  const tip = coachTip(m, today, stop, late)
  const hot = acwr?.zone === 'danger' || acwr?.zone === 'high'
  // steigt die Belastung schnell, nie zu harter Belastung raten – auch nicht bei grüner Erholung
  const title = stop ? 'Für heute genug' : m?.zone === 'green' && hot && !late ? 'Heute locker bleiben' : tip.title
  const missing = m?.status === 'nodata' || m?.status === 'baseline' || !m
  const why = stop
    ? [stop]
    : missing
      ? [today && st?.missing.length ? `Von heute fehlen noch ${listDe(st.missing)}.` : tip.text]
      : [...(m?.zone === 'green' && hot ? ['Deine Belastung ist zuletzt schnell gestiegen.'] : []), ...(sug?.reasons ?? []).filter((x) => !late || x !== sug?.why)].slice(0, 2)
  const now = useCoachNow((s) => s.now)
  const talk = useMemo(() => (today && now && now.p.day === isoDay(date) ? brief(now.p, now.w) : null), [today, now, date])
  const text = talk ? nb((talk.text.length > 2 ? [talk.text[0], talk.text.at(-1)] : talk.text).join(' ')) : why.length ? why.join(' ') : 'Alle Werte liegen in deinem üblichen Bereich.'
  return { date, today, m, stop, late, missing, now, talk, head: talk?.head ?? title, text, first: talk ? nb(talk.text[0] ?? '') : (why[0] ?? text) }
}

/** Kurzer Satz des Coaches; antippen führt zu ihm */
export function CoachTile() {
  const t = useDayTalk()
  return (
    <button type="button" data-coach onClick={() => (tick(), useUi.getState().openCoach('today'))} className="card flex w-full items-center gap-3 px-3.5 py-3 text-left active:opacity-90">
      <LumoFace size={46} mood={t.missing ? 'calm' : t.stop ? 'tired' : t.m?.zone === 'green' ? 'cheer' : t.m?.zone === 'red' ? 'think' : 'happy'} />
      <span className="min-w-0 flex-1">
        <b className="headline block text-[15px] leading-tight">{t.head}</b>
        <span className="mt-0.5 block text-[13.5px] leading-snug">{t.first}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
    </button>
  )
}

export function NowCard() {
  const { date, today, m, stop, late, missing, now, talk, head, text } = useDayTalk()
  const t = useTonight()
  // steht die Kachel „Bestes Zeitfenster“ auf der Startseite, nennt nur sie eine Uhrzeit
  const hasWindow = useHome((s) => s.widgets.some((w) => w.id === 'window'))
  const win = useTrainWindow(date)
  const faith = useSettings((s) => s.verses)
  const { next } = useOutlook(late)
  // am Abend als dritter Satz der Blick auf morgen; vor einem Nachtdienst gilt er nicht
  const ahead = late && !missing && next && t?.shift.today?.kind !== 'nacht' ? ` ${forecastLine(next)}` : ''
  const shift = today ? t?.shift.today : null
  const openWorkout = useUi((s) => s.openWorkout)
  const openCoach = useUi((s) => s.openCoach)
  const ask = useAskAbout()
  const r = m?.recovery
  const w = faith ? wisdomFor(isoDay(date), r == null ? ['hope', 'thanks'] : r >= 67 ? ['effort', 'joy'] : r >= 34 ? ['discipline', 'patience'] : ['rest', 'patience'], 11) : null
  return (
    <Card title={today ? 'Dein Tag' : 'An diesem Tag'}>
      <SayLine ctx="home">
        <b className="headline block text-[16px] leading-tight">{head}</b>
        <span className="mt-1 block">{text}{ahead}</span>
        {shift && !(talk && now?.w.days[0].win && now.w.days[0].kind !== 'rest') && (
          <span className="mt-1 block text-[13px] text-label">
            Dein {KIND_LABEL[shift.kind]} geht von {toClock(minOfDay(shift.start))} bis {toClock(minOfDay(shift.end))} Uhr{win && !stop && !hasWindow && `, zum Trainieren bleibt Zeit von ${toClock(win.from)} bis ${toClock(win.to)} Uhr`}.
          </span>
        )}
      </SayLine>
      <LimitsWithAmpel hideSamePause={!!stop} />
      {today && (
        <div className="mt-3 space-y-2">
          <button type="button" onClick={() => (tick(), openCoach('today'))} data-coach className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-text px-2 text-[13px] font-semibold text-bg active:opacity-80"><CalendarDays size={16} aria-hidden />Wochenplan</button>
          {ask && <button type="button" onClick={() => (tick(), openWorkout(ask.id))} className="flex min-h-11 w-full items-center gap-2 text-left text-[13px] text-label active:bg-line/40"><span className="min-w-0 flex-1">Wie war „{ask.name || typeDe(ask.type)}“? Kurz bewerten</span><ChevronRight size={16} className="shrink-0" aria-hidden /></button>}
        </div>
      )}
      {w && (
        <p className="mt-3 border-t border-line pt-2.5 font-serif text-[13px] leading-snug italic">
          {w.t} <span className="text-[12px] text-label not-italic">frei nach {w.ref}</span>
        </p>
      )}
    </Card>
  )
}

function ValueRow({ id, info, name, value, unit, chip, tone = colors.label, right, chart, onClick }: { id?: string; info?: string; name: string; value: string; unit: string; chip?: string; tone?: string; right?: ReactNode; chart?: ReactNode; onClick: () => void }) {
  return (
    <button type="button" data-analysis={id} data-info={info} onClick={() => (tick(), onClick())} className="block w-full py-2.5 text-left active:bg-line/40">
      <span className="flex min-h-9 items-center gap-2">
        <span className="shrink-0">
          <span className="block text-xs text-label">{name}</span>
          <span className="whitespace-nowrap">
            <span className="num text-xl leading-tight">{value}</span> <span className="text-xs text-label">{unit}</span>
          </span>
        </span>
        <span className="min-w-0 flex-1 text-right">
          {chip && (
            <Chip c={tone}>{chip}</Chip>
          )}
        </span>
        {right}
        <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
      </span>
      {chart && <span className="mt-2 block">{chart}</span>}
    </button>
  )
}

const band = (b: { mean: number; sd: number } | null | undefined): [number, number] | null => (b ? [b.mean - b.sd, b.mean + b.sd] : null)

/** HRV, Ruhepuls, VO2max und Energie in einer Karte */
export function ValuesCard() {
  const date = useUi((s) => s.date)
  const openAnalysis = useUi((s) => s.openAnalysis)
  const openInfo = useUi((s) => s.openInfo)
  const m = useDayMetrics(date)
  const s = useDaily(date, 30)
  const vs = useVo2Series(date, 90)
  const b = useBody(date)
  // ohne genug Einheiten mit sauberem Puls lieber keine Zahl als eine grobe
  const rough = !b?.vo2.list.some((v) => v.key === 'watch' || v.key === 'train')
  const e = b?.energy ?? null
  const era = s.at(-1)?.era
  const pts = (k: 'hrv' | 'rhr') => s.map((d) => ({ date: d.date, v: d[k], old: d.era !== era }))
  const jh = useJudge('hrv', m?.hrv)
  const jr = useJudge('rhr', m?.restingHR)
  const n = (v: number | null | undefined) => (v == null ? '–' : String(Math.round(v)))
  return (
    <Card title="HRV, Puls und Energie" info={<p>Die helle Fläche zeigt deinen Normalbereich.</p>} className="pb-2">
      <div className="-mt-2 divide-y divide-line">
        <ValueRow id="hrv" name="HRV" value={n(m?.hrv)} unit="ms" chip={jh?.chip} tone={jh ? TONE_COLOR[LEVEL_TONE[jh.level]] : undefined} chart={<DayChart points={pts('hrv')} color={colors.recGreen} band={band(m?.hrvBase)} minSpan={16} />} onClick={() => openAnalysis('hrv')} />
        <ValueRow id="rhr" name="Ruhepuls" value={n(m?.restingHR)} unit="bpm" chip={jr?.chip} tone={jr ? TONE_COLOR[LEVEL_TONE[jr.level]] : undefined} chart={<DayChart points={pts('rhr')} color={colors.recRed} band={band(m?.rhrBase)} minSpan={8} />} onClick={() => openAnalysis('rhr')} />
        {b?.vo2.best != null && <ValueRow info="vo2" name="VO₂max" value={n(rough ? null : b.vo2.best)} unit="ml/kg/min" chip={b.vo2.list[0].name === 'Aus dem Labor' ? 'aus dem Labor' : b.vo2.list[0].key === 'watch' ? 'von der Uhr' : b.vo2.list[0].key === 'train' ? `geschätzt, ± ${Math.round(b.vo2Train!.half)}` : `${b.vo2Clean} von ${MIN_N} Einheiten`} chart={vs.some((p) => p.v != null) ? <DayChart points={vs} color={colors.strain2} minSpan={6} /> : undefined} onClick={() => openInfo('vo2')} />}
        <ValueRow info="energy" name="Energie" value={n(e)} unit="%" chip={e == null ? undefined : e >= 60 ? 'Gut' : e >= 30 ? 'Mittel' : 'Niedrig'} tone={e == null ? undefined : e >= 60 ? colors.recGreen : e >= 30 ? colors.recYellow : colors.recRed} right={<BatteryScene level={e} size={44} />} onClick={() => openInfo('energy')} />
      </div>
    </Card>
  )
}

function LinkRow({ title, sub, onClick }: { title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={() => (tick(), onClick())} className="flex min-h-12 w-full items-center gap-2 py-2 text-left active:bg-line/40">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="block text-xs leading-snug text-label">{sub}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
    </button>
  )
}

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']

/** Letztes Training und die laufende Woche */
export function TrainingShort() {
  const date = useUi((s) => s.date)
  const setTab = useUi((s) => s.setTab)
  const openWorkout = useUi((s) => s.openWorkout)
  const all = useIntervals().data?.activities
  const gaps = useVo2Store((s) => s.g)
  const hasWeek = useHome((s) => s.widgets.some((w) => w.id === 'week'))
  const end = isoDay(date)
  const { last, n, h, km } = useMemo(() => {
    const l = (all ?? []).filter((a) => a.date <= end)
    const wk = l.filter((a) => a.date >= monday(end))
    return {
      last: l.reduce<(typeof l)[number] | null>((x, a) => (!x || a.start > x.start ? a : x), null),
      n: wk.length,
      h: wk.reduce((s, a) => s + (a.durationSec ?? 0), 0),
      km: wk.reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000,
    }
  }, [all, end])
  const day = (d: string) => {
    const now = isoDay(new Date())
    if (d === now) return 'heute'
    if (d === addDaysIso(now, -1)) return 'gestern'
    return d > addDaysIso(now, -7) ? WD[new Date(d + 'T12:00:00').getDay()] : `${d.slice(8, 10)}.${d.slice(5, 7)}.`
  }
  const [tell, setTell] = useState(false)
  const warn = useMemo(() => last && hrWarning(last, gaps, all ?? [], end), [last, gaps, all, end])
  return (
    <Card title={hasWeek ? 'Letztes Training' : 'Letztes Training und diese Woche'} className="pb-2">
      <div className="-mt-2 divide-y divide-line">
        {last && <LinkRow title={last.name || typeDe(last.type)} sub={`${day(last.date)} · ${hm(last.durationSec)} h${last.distanceM ? ` · ${de1(last.distanceM / 1000)} km` : ''}`} onClick={() => openWorkout(last.id)} />}
        {warn && (
          <div data-hr-warning>
            <button type="button" aria-expanded={tell} onClick={() => (tick(), setTell(!tell))} className="flex min-h-11 w-full items-center gap-2.5 py-2 text-left text-sm font-semibold">
              <TriangleAlert size={18} className="shrink-0" style={{ color: colors.recYellow }} aria-hidden />
              <span className="min-w-0 flex-1">{warn.title}</span>
              <ChevronDown size={16} className={`shrink-0 text-label transition-transform ${tell ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            {tell && <p className="info-in pb-3 text-[13px] leading-snug text-label">{warn.text}</p>}
          </div>
        )}
        {!hasWeek && <LinkRow title="Diese Woche" sub={n ? `${n} ${n === 1 ? 'Einheit' : 'Einheiten'} · ${hm(h)} h${km > 0 ? ` · ${de1(km)} km` : ''}` : 'noch keine Einheit'} onClick={() => setTab('strain')} />}
      </div>
    </Card>
  )
}

/** Energie-Akku als kleine Kachel */
export function EnergyTile() {
  const e = useBody(useUi((s) => s.date))?.energy ?? null
  const c = e == null ? colors.label : e >= 60 ? colors.recGreen : e >= 30 ? colors.recYellow : colors.recRed
  return (
    <MiniTile
      title="Energie"
      icon={BatteryCharging}
      color={c}
      value={e}
      unit="%"
      fmt={(v) => String(Math.round(v))}
      to="energy"
      chart={<span className="grid h-7 place-items-center"><BatteryScene level={e} size={52} /></span>}
      foot={e == null ? 'noch kein Wert' : <Chip c={c}>{e >= 60 ? 'Gut' : e >= 30 ? 'Mittel' : 'Niedrig'}</Chip>}
    />
  )
}

/** Diese Woche in vier Werten, je mit den Tagen Mo bis So und dem Abstand zu denselben Tagen der Vorwoche */
export function WeekTile() {
  const date = useUi((s) => s.date)
  const end = isoDay(date)
  const rows = useDaily(date, 14)
  const acts = useIntervals().data?.activities
  const cells = useMemo(() => {
    const from = monday(end)
    const secs = new Map<string, number>()
    for (const a of acts ?? []) if (a.date >= addDaysIso(from, -7) && a.date <= end) secs.set(a.date, (secs.get(a.date) ?? 0) + (a.durationSec ?? 0))
    const by = new Map(rows.map((r) => [r.date, r]))
    const open = end === isoDay(new Date())
    const week = (k: number) => Array.from({ length: 7 }, (_, i) => addDaysIso(from, i - 7 * k))
    const until = addDaysIso(end, -7)
    const cell = (title: string, to: Goal, color: string, get: (d: string) => number | null, agg: 'sum' | 'avg', fmt: (v: number) => string, skipToday = false) => {
      const now = week(0).map((d) => (d > end ? null : get(d)))
      const pick = (l: string[], last: string) => l.filter((d) => d < last || (d === last && !(skipToday && open))).flatMap((d) => get(d) ?? [])
      const val = (l: number[]) => (agg === 'sum' ? l.reduce((a, b) => a + b, 0) : l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
      const [v, p] = [val(pick(week(0), end)), val(pick(week(1), until))]
      const d = v != null && p ? Math.round((v / p - 1) * 100) : null
      return { title, to, color, now, v: v == null ? '–' : fmt(v), d }
    }
    return [
      cell('Training', 'train', colors.strain, (d) => secs.get(d) ?? 0, 'sum', (v) => `${hm(v)} h`),
      cell('Schritte am Tag', 'steps', colors.strain2, (d) => by.get(d)?.steps ?? null, 'avg', (v) => Math.round(v).toLocaleString('de-DE'), true),
      cell('Schlaf pro Nacht', 'sleepH', colors.sleep, (d) => by.get(d)?.sleepH ?? null, 'avg', (v) => `${hm(v * 3600)} h`),
      cell('Erholung', 'recovery', colors.recGreen, (d) => by.get(d)?.recovery ?? null, 'avg', (v) => `${Math.round(v)} %`),
    ]
  }, [rows, acts, end])
  return (
    <Card title="Wochenvergleich" info={<p>Montag bis heute. Die Prozente zeigen den Abstand zu denselben Tagen der letzten Woche. Die Schritte von heute zählen erst morgen in den Schnitt.</p>}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {cells.map((c) => (
          <button key={c.title} type="button" data-go={c.to} onClick={() => (tick(), openValue(c.to))} className="min-w-0 rounded-md text-left active:bg-line/50">
            <span className="block truncate text-[12px] text-label">{c.title}</span>
            <span className="flex flex-wrap items-baseline justify-between gap-x-1.5">
              <span className="num text-[18px] leading-tight whitespace-nowrap">{nb(c.v)}</span>
              {c.d != null && <span className="num text-[12px] whitespace-nowrap text-label">{c.d > 0 ? '▲ ' : c.d < 0 ? '▼ ' : ''}{Math.abs(c.d)} %</span>}
            </span>
            <span className="mt-1 block"><WeekBars values={c.now} color={c.color} /></span>
          </button>
        ))}
      </div>
    </Card>
  )
}

function WeekBars({ values, color }: { values: (number | null)[]; color: string }) {
  const max = Math.max(1e-9, ...values.map((v) => v ?? 0))
  return (
    <span className="flex h-6 items-end gap-[3px]" aria-hidden>
      {values.map((v, i) => <span key={i} className="tone flex-1 rounded-t-[1.5px]" style={{ height: v ? `${Math.max(8, (v / max) * 100)}%` : 2, background: v ? fadeY(color) : colors.line }} />)}
    </span>
  )
}
