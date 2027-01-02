import { AllLink } from '../components/AllLink'
import { useMemo, useState, type PointerEvent } from 'react'
import { Activity, ChevronDown, ChevronRight, Flame, Footprints, Heart, HeartPulse, Moon, Scale, TrendingUp, type LucideIcon } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals } from '../api/queries'
import { Chip } from '../components/Chip'
import { DayChart } from '../components/DayChart'
import { Rows } from '../components/Findings'
import { JourneyCard } from '../components/JourneyCard'
import { Sections } from '../components/Sections'
import { Sparkline } from '../components/Sparkline'
import { SubTabs } from '../components/SubTabs'
import { CoachNow, CoachTips, CoachWay, CoachWeek } from '../components/CoachReport'
import { LastLookCard } from '../components/extras/IdeaCards'
import { useStop } from '../components/extras/hooks'
import { useKcalOf } from '../components/extras/kcalHooks'
import { typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useExtras } from '../store/extrasStore'
import { covered, useShifts } from '../store/shiftStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { alpha, colors, fadeY } from '../theme/tokens'
import { addDaysIso } from '../utils/biometricsEngine'
import { coachReport } from '../utils/coachReport'
import { nb } from '../utils/nb'
import { note } from '../utils/reportCoach'
import { shiftOn } from '../utils/shifts'
import { d0, dm, fmtOf, report, REPORT_ROWS, type Metric, type MetricKey, type Verdict } from '../utils/report'

const LOOK: Record<MetricKey, { icon: LucideIcon; color: string; minSpan: number }> = {
  train: { icon: Activity, color: colors.strain, minSpan: 0 },
  ctl: { icon: TrendingUp, color: colors.strain2, minSpan: 8 },
  steps: { icon: Footprints, color: colors.recGreen, minSpan: 0 },
  kcal: { icon: Flame, color: colors.recYellow, minSpan: 0 },
  sleep: { icon: Moon, color: colors.sleep, minSpan: 0 },
  hrv: { icon: HeartPulse, color: colors.recGreen, minSpan: 16 },
  rhr: { icon: Heart, color: colors.recRed, minSpan: 8 },
  weight: { icon: Scale, color: colors.violet, minSpan: 3 },
}
const TONE: Record<Verdict, string> = { better: colors.recGreen, worse: colors.recRed, changed: colors.strain2, same: colors.label, none: colors.label }
const GROUPS: { id: string; title: string; q: string; ids: MetricKey[] }[] = [
  { id: 'move', title: 'Bewegung', q: 'Wie viel hast du dich bewegt?', ids: ['train', 'ctl', 'steps', 'kcal'] },
  { id: 'rest', title: 'Schlaf und Erholung', q: 'Wie waren Schlaf und Erholungswerte?', ids: ['sleep', 'hrv', 'rhr'] },
  { id: 'body', title: 'Körper', q: 'Was macht dein Gewicht?', ids: ['weight'] },
]

const CHAPTERS = [
  { id: 'now', title: 'Wie fit bist du gerade?' },
  { id: 'week', title: 'Was war in den letzten sieben Tagen?' },
  { id: 'way', title: 'Wohin geht es?' },
  { id: 'tips', title: 'Was bringt dich weiter?' },
  { id: 'sum', title: 'Wie liefen die letzten 30 Tage?' },
  ...GROUPS.map((g) => ({ id: g.id, title: g.q })),
]
const SUMMARY: [Verdict, string, string][] = [['better', '▲', 'Besser'], ['worse', '▼', 'Schlechter'], ['changed', '◆', 'Verändert'], ['same', '●', 'Gleich'], ['none', '○', 'Ohne Vergleich']]

/** kleine Vorschau des Verlaufs in der Zeile */
function Mini({ m, color }: { m: Metric; color: string }) {
  if (m.chart === 'line') {
    const known = m.points.filter((p) => p.v != null).map((p) => p.v)
    return <Sparkline values={known} color={color} height={24} />
  }
  const max = Math.max(...m.points.map((p) => p.v ?? 0)) || 1
  return (
    <span className="flex h-6 items-end gap-px" aria-hidden>
      {m.points.map((p) => (
        <span key={p.date} className="tone min-w-0 flex-1 rounded-t-[1.5px]" style={{ height: `${p.v ? Math.max(8, (p.v / max) * 100) : 4}%`, background: p.v ? fadeY(color) : colors.line }} />
      ))}
    </span>
  )
}

/** Balken je Tag; Antippen oder Ziehen zeigt den Wert des Tages */
function DayBars({ m, color }: { m: Metric; color: string }) {
  const [sel, setSel] = useState<number | null>(null)
  const f = fmtOf[m.id]
  const u = m.unit || m.title
  const max = Math.max(m.goal ?? 0, ...m.points.map((p) => p.v ?? 0)) || 1
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setSel(Math.max(0, Math.min(m.points.length - 1, Math.floor(((e.clientX - r.left) / r.width) * m.points.length))))
  }
  const p = sel == null ? null : m.points[sel]
  return (
    <div>
      <p className="mb-1.5 text-[12.5px] text-label" aria-live="polite">
        {p ? (
          <>
            {dm(p.date)} <span className="num text-text">{p.v ? `${f(p.v)} ${u}` : m.id === 'train' ? 'kein Training' : 'kein Wert'}</span>
            {!!p.v && p.part != null && ` · davon aktiv ${d0(p.part)}`}
          </>
        ) : (
          'Tippe auf einen Tag'
        )}
      </p>
      <div data-noswipe className="relative flex h-24 touch-pan-y items-end gap-[2px]" onPointerDown={pick} onPointerMove={(e) => e.buttons > 0 && pick(e)} role="img" aria-label={`${m.title} je Tag`}>
        {m.points.map((x, i) => (
          <div key={x.date} className="flex h-full min-w-0 flex-1 items-end rounded-sm" style={{ background: i === sel ? alpha(color, 25) : undefined }}>
            <div className="flex w-full items-end overflow-hidden rounded-sm" style={{ height: x.v ? `${Math.max(4, (x.v / max) * 100)}%` : 2, background: !x.v ? colors.line : x.part != null ? alpha(color, 40) : color }}>
              {!!x.v && x.part != null && <div className="w-full" style={{ height: `${Math.min(100, (x.part / x.v) * 100)}%`, background: color }} />}
            </div>
          </div>
        ))}
        {m.goal != null && <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-text/70" style={{ bottom: `${(m.goal / max) * 100}%` }} />}
      </div>
      <div className="mt-1 flex justify-between text-[12px] text-label" aria-hidden>
        <span>{dm(m.points[0].date)}</span>
        <span>{dm(m.points[Math.floor(m.points.length / 2)].date)}</span>
        <span>{dm(m.points[m.points.length - 1].date)}</span>
      </div>
      {m.goal != null && <p className="mt-1 text-[12px] text-label">Gestrichelt: dein Ziel von {f(m.goal)} h</p>}
      {m.points.some((x) => x.part != null) && <p className="mt-1 text-[12px] text-label">Kräftig: aktiv, hell: passiv</p>}
    </div>
  )
}

/** Beide Zeiträume als Balken übereinander */
function Pair({ m, color }: { m: Metric; color: string }) {
  if (!m.pair || m.before == null) return null
  const max = Math.max(...m.pair) || 1
  return (
    <div className="space-y-1.5">
      {([['Jetzt', m.pair[0], m.value, color], ['Davor', m.pair[1], m.before, alpha(colors.label, 55)]] as const).map(([t, v, s, c]) => (
        <div key={t} className="flex items-center gap-2 text-[13px]">
          <span className="w-11 shrink-0 text-label">{t}</span>
          <span className="h-3 min-w-0 flex-1 overflow-hidden rounded-sm bg-line/50">
            <span className="block h-full rounded-sm" style={{ width: `${(v / max) * 100}%`, background: c }} />
          </span>
          <span className="num w-12 shrink-0 text-right">{s}</span>
        </div>
      ))}
    </div>
  )
}

function Row({ m, open, toggle }: { m: Metric; open: boolean; toggle: () => void }) {
  const openWorkout = useUi((s) => s.openWorkout)
  const { icon: Icon, color, minSpan } = LOOK[m.id]
  return (
    <li>
      <button type="button" data-value={m.id} aria-expanded={open} onClick={() => (tick(), toggle())} className="flex w-full items-center gap-3 pt-3 pb-2 text-left active:bg-line/40">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px]" style={{ background: `linear-gradient(150deg, ${alpha(color, 30)}, ${alpha(color, 11)})`, boxShadow: `inset 0 0 0 1px ${alpha(color, 22)}`, color }}>
          <Icon size={18} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] leading-tight text-label">
            {m.title} {m.per}
          </span>
          <span className="flex items-end justify-between gap-2">
            <span className="leading-tight whitespace-nowrap">
              <span className="num text-xl">{m.value}</span> <span className="text-[12px] text-label">{m.unit}</span>
            </span>
            <span className="block w-[4.75rem] shrink-0">
              <Mini m={m} color={color} />
            </span>
          </span>
          <span className="mt-1 flex items-center justify-between gap-2 text-[12px] leading-tight">
            <span className="whitespace-nowrap text-label">{m.before != null ? `davor ${m.before}` : 'ohne Vergleich'}</span>
            {m.chip && (
              <Chip c={TONE[m.verdict]} className="shrink-0">{m.chip}</Chip>
            )}
          </span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-label transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <p className="pb-3 text-[13.5px] leading-snug">{note(m)}</p>
      {open && (
        <div className="space-y-4 border-t border-line/60 pt-3 pb-4">
          <p className="text-[14px] leading-snug">{m.text}</p>
          <Pair m={m} color={color} />
          {m.chart === 'bars' ? <DayBars m={m} color={color} /> : <DayChart points={m.points} color={color} minSpan={minSpan} height={96} />}
          <div className="text-[13.5px]">
            <Rows rows={m.facts} />
          </div>
          {m.top && (
            <button type="button" onClick={() => (tick(), openWorkout(m.top!.id))} className="flex min-h-12 w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-left active:bg-line/40">
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] text-label">Härteste Einheit am {dm(m.top.date)}</span>
                <span className="block text-[13.5px] font-semibold break-words">{m.top.name || typeDe(m.top.type)}</span>
              </span>
              {m.top.load != null && <span className="num shrink-0 text-[13px] text-label">Last {d0(m.top.load)}</span>}
              <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
            </button>
          )}
          <AllLink to={m.id === 'sleep' ? 'sleepH' : m.id} of={m.title} />
        </div>
      )}
    </li>
  )
}

/** Letzte 30 Tage: immer die letzten 30 Tage bis zum gewählten Tag gegen die 30 Tage davor. Erst der Coach (Stand, Woche, Ausblick, Tipps), dann der Monat und je Wert eine Zeile mit 1–2 Sätzen. */
function MonthReport() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const rows = useDaily(date, REPORT_ROWS)
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const kcalOf = useKcalOf(REPORT_ROWS)
  const phase = useExtras((s) => s.phase?.kind)
  const goals = useExtras((s) => s.goals)
  const shifts = useShifts((s) => s.shifts)
  const stop = useStop(date)
  const now = isTodaySelected(date)
  const [open, setOpen] = useState<MetricKey | null>(null)
  const end = isoDay(date)
  const r = useMemo(() => (data ? report(end, isTodaySelected(date) ? end : '', rows, data.activities, goal, kcalOf) : null), [data, date, end, rows, goal, kcalOf])
  const c = useMemo(() => {
    if (!r || !data) return null
    // nächster dienstfreier Tag der kommenden Woche, nur wenn der Kalender ihn abdeckt
    const free = shifts.length ? (Array.from({ length: 7 }, (_, i) => addDaysIso(end, i)).find((d) => covered(d) && !shiftOn(shifts, d)) ?? null) : null
    return coachReport({ report: r, rows, acts: data.activities, days: data.wellness, day: end, now, phase, stop, goals, free })
  }, [r, data, rows, end, now, phase, stop, goals, shifts])
  if (!r) return null
  if (!r.metrics.length) return <p className="card px-3.5 py-3 text-sm text-label">Für diese 30 Tage liegen noch keine Daten vor.</p>
  const sum = SUMMARY.map(([v, sign, t]) => ({ v, sign, t, names: r.metrics.filter((m) => m.verdict === v).map((m) => m.title) })).filter((x) => x.names.length)
  return (
    <Sections
      page="report"
      title="Bericht"
      chapters={CHAPTERS}
      items={[
        c && { id: 'now', ch: 'now', title: 'Dein Stand', node: <CoachNow c={c} day={end} /> },
        c && { id: 'week', ch: 'week', title: 'Letzte 7 Tage', node: <CoachWeek text={c.week.text} days={c.week.days} goal={goal} running={isTodaySelected(date)} /> },
        { id: 'look', ch: 'week', title: 'Seit deinem letzten Blick', node: <LastLookCard /> },
        c?.way && { id: 'way', ch: 'way', title: 'Dein Weg', node: <CoachWay way={c.way} day={end} /> },
        !!c?.tips.length && { id: 'tips', ch: 'tips', title: 'Tipps', node: <CoachTips tips={c.tips} /> },
        {
          id: 'sum',
          ch: 'sum',
          title: 'Ergebnis',
          node: (
            <section className="card px-3.5 py-3">
              <h2 className="label">
                {dm(r.from)} bis {dm(r.to)}
              </h2>
              {c?.month && <p className="mt-2 text-[15px] leading-normal">{nb(c.month)}</p>}
              <dl className="mt-4 space-y-2 border-t border-line pt-3">
                {sum.map((x) => (
                  <div key={x.v} className="flex gap-2 text-[14px] leading-snug">
                    <dt className="flex w-32 shrink-0 gap-2 font-semibold" style={{ color: TONE[x.v] }}>
                      <span className="w-3.5 text-center" aria-hidden>
                        {x.sign}
                      </span>
                      {x.t}
                    </dt>
                    <dd className="min-w-0">{x.names.join(', ')}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ),
        },
        ...GROUPS.map((g) => {
          const list = r.metrics.filter((m) => g.ids.includes(m.id))
          return (
            list.length > 0 && {
              id: g.id,
              ch: g.id,
              title: g.title,
              node: (
                <section className="card px-4 pt-4 pb-1">
                  <h2 className="label">{g.title}</h2>
                  <ul className="divide-y divide-line">
                    {list.map((m) => (
                      <Row key={m.id} m={m} open={open === m.id} toggle={() => setOpen(open === m.id ? null : m.id)} />
                    ))}
                  </ul>
                </section>
              ),
            }
          )
        }),
      ]}
    />
  )
}

/** Reiter „Bericht“: letzte 30 Tage · Dein Jahr (Kilometer und Stunden als Weg auf der Karte) */
export function Report() {
  const [sub, setSub] = useState<'month' | 'year'>('month')
  return (
    <div className="space-y-2.5">
      <SubTabs value={sub} options={[{ v: 'month', t: '30 Tage' }, { v: 'year', t: 'Dein Jahr' }]} onChange={setSub} />
      {sub === 'month' ? <MonthReport /> : <JourneyCard />}
    </div>
  )
}
