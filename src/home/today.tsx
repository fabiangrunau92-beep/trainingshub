import { CalendarDays, ChevronDown, ChevronRight, MessageCircle, TriangleAlert } from 'lucide-react'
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
import { SayLine } from '../components/lumo/SayLine'
import { DayChart } from '../components/DayChart'
import { de1, hm, typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { wisdomFor } from '../lib/lumoWisdom'
import { useTonight } from '../lib/useTonight'
import { useLate, useOutlook } from '../lib/useBrain'
import { forecastLine } from '../utils/brainText'
import { useHome } from '../store/homeStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { addDaysIso } from '../utils/biometricsEngine'
import { coachTip } from '../utils/coach'
import { nb } from '../utils/nb'
import { listDe } from '../utils/dataStatus'
import { KIND_LABEL, minOfDay } from '../utils/shifts'
import { toClock } from '../utils/sleepPlan'
import { monday } from '../utils/sport'

/** Ein Rat für den Tag: Überschrift, höchstens zwei Gründe, Ampel und Limits. Ersetzt Tagestipp, Hinweise, Bereitschaft und Vorschlag. */
export function NowCard() {
  const date = useUi((s) => s.date)
  const today = isTodaySelected(date)
  const m = useDayMetrics(date)
  const stop = useStop(date)
  const acwr = useAcwr()
  const sug = useSuggestion(date)
  const st = useDataStatus(date)
  const t = useTonight()
  // steht die Kachel „Bestes Zeitfenster“ auf der Startseite, nennt nur sie eine Uhrzeit
  const hasWindow = useHome((s) => s.widgets.some((w) => w.id === 'window'))
  const win = useTrainWindow(date)
  const faith = useSettings((s) => s.verses)
  const late = useLate()
  const { next } = useOutlook(late)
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
  // am Abend als dritter Satz der Blick auf morgen; vor einem Nachtdienst gilt er nicht
  const ahead = late && !missing && next && t?.shift.today?.kind !== 'nacht' ? ` ${forecastLine(next)}` : ''
  const shift = today ? t?.shift.today : null
  // heute spricht der Coach aus einem Guss; frühere Tage behalten Rat und Gründe von damals
  const now = useCoachNow((s) => s.now)
  const talk = useMemo(() => (today && now && now.p.day === isoDay(date) ? brief(now.p, now.w) : null), [today, now, date])
  const openWorkout = useUi((s) => s.openWorkout)
  const openCoach = useUi((s) => s.openCoach)
  const ask = useAskAbout()
  const r = m?.recovery
  const w = faith ? wisdomFor(isoDay(date), r == null ? ['hope', 'thanks'] : r >= 67 ? ['effort', 'joy'] : r >= 34 ? ['discipline', 'patience'] : ['rest', 'patience'], 11) : null
  return (
    <Card title={today ? 'Dein Tag' : 'An diesem Tag'}>
      <SayLine ctx="home">
        <b className="headline block text-[16px] leading-tight">{talk?.head ?? title}</b>
        <span className="mt-1 block">{talk ? nb((talk.text.length > 2 ? [talk.text[0], talk.text.at(-1)] : talk.text).join(' ')) : why.length ? why.join(' ') : 'Alle Werte liegen in deinem üblichen Bereich.'}{ahead}</span>
        {shift && !(talk && now?.w.days[0].win && now.w.days[0].kind !== 'rest') && (
          <span className="mt-1 block text-[13px] text-label">
            Dein {KIND_LABEL[shift.kind]} geht von {toClock(minOfDay(shift.start))} bis {toClock(minOfDay(shift.end))} Uhr{win && !stop && !hasWindow && `, zum Trainieren bleibt Zeit von ${toClock(win.from)} bis ${toClock(win.to)} Uhr`}.
          </span>
        )}
      </SayLine>
      <LimitsWithAmpel hideSamePause={!!stop} />
      {today && (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => (tick(), openCoach('today'))} data-coach className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-text px-2 text-[13px] font-semibold text-bg active:opacity-80"><CalendarDays size={16} aria-hidden />Deine Woche</button>
            <button type="button" onClick={() => (tick(), openCoach('chat'))} className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-line px-2 text-[13px] font-semibold active:bg-line/60"><MessageCircle size={16} aria-hidden />Coach fragen</button>
          </div>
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
    <Card title="Letztes Training und diese Woche" className="pb-2">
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
        <LinkRow title="Diese Woche" sub={n ? `${n} ${n === 1 ? 'Einheit' : 'Einheiten'} · ${hm(h)} h${km > 0 ? ` · ${de1(km)} km` : ''}` : 'noch keine Einheit'} onClick={() => setTab('strain')} />
      </div>
    </Card>
  )
}
