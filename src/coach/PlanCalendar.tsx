import { go } from '../lib/go'
import { Check, ChevronLeft, ChevronRight, Moon, Redo2, X, type LucideIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Card } from '../components/Card'
import { PHASES } from '../components/extras/Phase'
import { Segmented } from '../components/Segmented'
import { typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useCoachStore } from '../store/coachStore'
import { useExtras } from '../store/extrasStore'
import { useShifts } from '../store/shiftStore'
import { useVo2Store } from '../store/vo2Store'
import { useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { addDaysIso } from '../utils/biometricsEngine'
import { nb } from '../utils/nb'
import { KIND_LABEL, shiftOn, type ShiftKind } from '../utils/shifts'
import { calDays, calSum, mondayOf, monthOf, monthStart, weekOf, type CalDay } from './calendar'
import type { CoachNow } from './coachNow'
import { StabDayRow, StabMark, StabRow } from './StabRow'
import { Bars, LEVELS, Session, SPORT } from './DaySession'
import { withoutGaps, type Effort } from './performance'
import { periodText, reviewText, weekText } from './voice'
import { levelOf, PERIOD_LABEL } from './weekPlan'

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const DUTY: Record<ShiftKind, string> = { frueh: 'F', tag: 'T', spaet: 'S', nacht: 'N' }
const OFF = { sick: 'Krank', vacation: 'Urlaub' }
const STATE: Record<CalDay['state'], string> = { done: 'Erledigt', planned: 'Geplant', moved: 'Verschoben', missed: 'Ausgefallen', rest: 'Pause', none: 'Nichts aufgezeichnet', open: 'Noch nicht geplant' }
const at = (d: string) => new Date(d + 'T12:00:00')
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => at(d).toLocaleDateString('de-DE', o)
const hours = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h` : `${m} min`)
const lookOf = (d: CalDay): { I: LucideIcon | null; c: string; t?: string } =>
  d.sport ? { I: SPORT[d.sport].I, c: SPORT[d.sport].c } : d.off && d.state === 'rest' ? { I: PHASES[d.off].I, c: colors.label, t: d.off === 'vacation' ? 'Frei' : OFF[d.off] } : { I: d.state === 'rest' ? Moon : null, c: colors.label }

/** Zeichen für den Stand eines Tages, erklärt hinter dem i */
function Mark({ s, size = 18 }: { s: CalDay['state']; size?: number }) {
  const box = { width: size, height: size }
  if (s === 'done') return <span className="grid place-items-center rounded-full" style={{ ...box, background: alpha(colors.recGreen, 24), color: colors.recGreen }}><Check size={size * 0.66} strokeWidth={3} aria-hidden /></span>
  if (s === 'planned') return <span className="rounded-[4px] border-[1.5px]" style={{ ...box, borderColor: alpha(colors.strain, 55), background: alpha(colors.strain, 11) }} />
  if (s === 'moved') return <Redo2 size={size - 2} color={colors.recYellow} aria-hidden />
  if (s === 'missed') return <X size={size - 1} color={colors.recRed} aria-hidden />
  return null
}

/** Woche oder Monat auf einen Blick: Erledigtes aus deinen Einheiten, Kommendes aus dem Plan; Antippen öffnet den Tag */
export function PlanCalendar({ now }: { now: CoachNow }) {
  const { w } = now
  const day = w.from, planEnd = w.days[w.days.length - 1].date
  const [view, setView] = useState<'week' | 'month'>('week')
  const [off, setOff] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const shifts = useShifts((s) => s.shifts)
  const planned = useCoachStore((s) => s.planned), edits = useCoachStore((s) => s.edits)
  const phase = useExtras((s) => s.phase), sick = useExtras((s) => s.sick)
  const week = view === 'week'
  const start = week ? addDaysIso(mondayOf(day), off * 7) : monthStart(day, off)
  const gaps = useVo2Store((s) => s.g), all = now.data?.activities
  const acts = useMemo(() => all && withoutGaps(all, gaps), [all, gaps])
  const days = useMemo(() => calDays(week ? weekOf(start) : monthOf(start), { day, acts: acts ?? [], plan: w.days, planned, edits, phase, sick }), [week, start, day, acts, w, planned, edits, phase, sick])
  const first = useMemo(() => (acts ?? []).reduce((m, a) => (a.date < m ? a.date : m), day), [acts, day])
  const last = days[days.length - 1].date
  const go = (n: number) => (tick(), setOpen(null), setOff(off + n))
  const pick = (d: string) => (tick(), setOpen(open === d ? null : d))
  const sel = days.find((d) => d.date === open)
  const title = week ? (off === 0 ? 'Diese Woche' : off === 1 ? 'Nächste Woche' : off === -1 ? 'Letzte Woche' : `Woche ab ${fmt(start, { day: 'numeric', month: 'long' })}`) : fmt(start, { month: 'long', year: 'numeric' })
  const r = reviewText(w), ctl = now.p.load.ctl
  return (
    <Card title="Kalender" action={<Segmented label="Ansicht" value={view} options={[{ v: 'week', t: 'Woche' }, { v: 'month', t: 'Monat' }]} onChange={(v) => (setView(v), setOff(0), setOpen(null))} />} info={<><Legend /><p>Jede aufgezeichnete Einheit erscheint von selbst, sobald sie in Intervals ankommt. Danach wird der Plan für die nächsten sieben Tage neu gerechnet, aus deinen letzten sechs Wochen, den Tageslimits, der Erholung, dem Dienstplan und deinem Ziel. Ausgefallenes wird nicht angehängt.</p><p>Wie hart es war, steht in den Zonenzeiten, nach Leistung und sonst nach Puls: hart ab 8 Minuten im harten Bereich oder 20 Minuten ab Zone 4, zügig ab 20 Minuten im mittleren und harten Bereich. Ohne Zonen, zum Beispiel bei Kraft, schätze ich es aus der Trainingslast gegenüber deinen üblichen Einheiten. Das sind eigene Faustregeln.</p><p>Das Wochenziel ist das Geschaffte plus das, was bis Sonntag noch geplant ist. Es ändert sich also mit dem Plan.</p><p>Becken, Fuß und Stabi plane ich zusätzlich, mit mindestens einem Tag Abstand und möglichst nicht vor einer harten Einheit oder nach einer Dienstnacht. Zwei Einheiten sind für Becken und Fuß, jede dritte ist für Knie oder Hüfte, je nach deinem Hauptsport. Die Zeit zählt nicht zum Wochenziel, Kalorien und Belastung schon zum Tag.</p><p>{PERIOD_LABEL[w.period]}: {periodText(w).slice(PERIOD_LABEL[w.period].length + 2)} Zwischen zwei harten Einheiten plane ich mindestens 48 Stunden Abstand, auch das ist eine Faustregel.</p>{w.ctlEnd != null && ctl != null && <p>Setzt du alles so um, liegt deine Fitness danach bei etwa {w.ctlEnd} Punkten, heute sind es {Math.round(ctl)}. Das ist eine Schätzung.</p>}</>}>
      <div data-calendar={view}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <Nav label={week ? 'Woche zurück' : 'Monat zurück'} off={start <= first} onClick={() => go(-1)}><ChevronLeft size={20} aria-hidden /></Nav>
          <button type="button" onClick={() => (tick(), setOff(0), setOpen(null))} disabled={off === 0} className="min-h-11 min-w-0 flex-1 text-center leading-tight" aria-live="polite">
            <span className="block text-[16px] font-bold">{title}</span>
            {week && <span className="num block text-[13px] font-normal text-label">{fmt(start, { day: 'numeric', month: 'numeric' })} bis {fmt(last, { day: 'numeric', month: 'numeric' })}</span>}
          </button>
          <Nav label={week ? 'Woche vor' : 'Monat vor'} off={last >= planEnd} onClick={() => go(1)}><ChevronRight size={20} aria-hidden /></Nav>
        </div>

        <WeekBar days={days} goal={week && start <= day && last >= day} />
        {off === 0 && <StabRow now={now} />}

        <div className={`-mx-2 grid grid-cols-7 ${week ? 'gap-1' : 'gap-[3px]'}`}>
          {!week && WD.map((d) => <span key={d} className="pb-1 text-center text-[12px] text-label">{d}</span>)}
          {days.map((d, i) => {
            const stab = now.stab?.done.includes(d.date) ? ('done' as const) : now.stab?.days.some((x) => x.date === d.date) ? ('plan' as const) : null
            const shift = shiftOn(shifts, d.date), full = `${fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${d.off && d.state === 'rest' ? OFF[d.off] : STATE[d.state]}${d.sport ? `, ${SPORT[d.sport].t}` : ''}${d.minutes ? `, ${d.minutes} Minuten` : ''}${d.level ? `, ${LEVELS.find((l) => l.v === d.level)!.t}` : ''}${stab ? `, Stabi ${stab === 'done' ? 'gemacht' : 'geplant'}` : ''}${shift ? `, ${KIND_LABEL[shift.kind]}` : ''}`
            const p = { d, stab, today: d.date === day, on: open === d.date, shift: shift ? DUTY[shift.kind] : null, label: full, onClick: () => pick(d.date) }
            return week ? <WeekCell key={d.date} {...p} wd={WD[i]} /> : <MonthCell key={d.date} {...p} col={i === 0 ? ((at(d.date).getDay() + 6) % 7) + 1 : undefined} />
          })}
        </div>

        {sel && <DayPanel d={sel} now={now} duty={shiftOn(shifts, sel.date)?.kind ?? null} />}

        {last >= day && <p data-plantext className="mt-3 text-[14.5px] leading-normal">{r && <b className="font-semibold" style={{ color: colors.strain }}>Plan angepasst: </b>}{nb(r ?? weekText(w))}</p>}
      </div>
    </Card>
  )
}

function Nav({ label, off, onClick, children }: { label: string; off: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} disabled={off} onClick={onClick} className="grid size-11 shrink-0 place-items-center rounded-full border border-line active:bg-line/60 disabled:opacity-30">{children}</button>
}

interface CellProps { d: CalDay; stab: 'done' | 'plan' | null; today: boolean; on: boolean; shift: string | null; label: string; onClick: () => void }
/** Fläche: Training leicht getönt, Pause fast leer, heute mit Rahmen, offener Tag gestrichelt */
const face = (d: CalDay, c: string, today: boolean, on: boolean) => ({
  background: on ? alpha(colors.strain, 24) : d.sport && d.state !== 'missed' && d.state !== 'moved' ? alpha(c, d.state === 'done' ? 20 : 11) : alpha(colors.line, d.state === 'open' ? 0 : 35),
  borderColor: today || on ? colors.strain : d.state === 'open' ? colors.line : d.state === 'planned' ? alpha(c, 45) : 'transparent',
  borderStyle: d.state === 'open' && !on ? 'dashed' : 'solid',
})

function WeekCell({ d, stab, today, on, shift, label, onClick, wd }: CellProps & { wd: string }) {
  const { I, c, t } = lookOf(d), dim = !d.sport || d.state === 'missed' || d.state === 'moved'
  return (
    <button type="button" data-day={d.date} data-state={d.state} aria-label={label} aria-expanded={on} aria-current={today ? 'date' : undefined} onClick={onClick} className="flex min-w-0 flex-col items-center text-center">
      <span className={`text-[13px] leading-tight ${today ? 'font-bold' : 'text-label'}`} style={today ? { color: colors.strain } : undefined}>{wd}</span>
      <span className="num mb-1.5 text-[13px] leading-tight" style={today ? { color: colors.strain } : undefined}>{+d.date.slice(8)}.</span>
      <span className="flex min-h-[7.75rem] w-full flex-1 flex-col items-center rounded-lg border-[1.5px] pt-2.5 pb-2 active:opacity-80" style={face(d, c, today, on)}>
        <span className="grid h-6 place-items-center">{I && <I size={dim ? 17 : 21} color={dim ? colors.label : c} aria-hidden />}</span>
        {t && <span className="mt-1 text-[12px] leading-tight text-label">{t}</span>}
        {d.sport && d.minutes > 0 && <span className={`mt-1.5 leading-none ${dim ? 'text-label' : ''}`}><span className="num block text-[16px]">{d.minutes}</span><span className="text-[12px] text-label">min</span></span>}
        <span className="mt-auto flex flex-col items-center gap-1.5 pt-1">{d.level && <Bars l={d.level} />}{d.state !== 'planned' && <Mark s={d.state} size={16} />}</span>
      </span>
      <span className="mt-1 flex h-4 items-center gap-0.5 text-[12px] leading-4 font-semibold text-label">{stab && <StabMark done={stab === 'done'} />}{shift}</span>
    </button>
  )
}

function MonthCell({ d, stab, today, on, shift, label, onClick, col }: CellProps & { col?: number }) {
  const { I, c } = lookOf(d), dim = !d.sport || d.state === 'missed' || d.state === 'moved'
  return (
    <button type="button" data-day={d.date} data-state={d.state} aria-label={label} aria-expanded={on} aria-current={today ? 'date' : undefined} onClick={onClick} className="flex h-[3.75rem] min-w-0 flex-col items-center justify-between rounded-md border-[1.5px] px-0.5 py-1 active:opacity-80" style={{ ...face(d, c, today, on), gridColumnStart: col }}>
      <span className="flex w-full items-center justify-center gap-1 text-[12px] leading-4"><span className={`num ${dim && !today ? 'font-normal text-label' : ''}`} style={today ? { color: colors.strain } : undefined}>{+d.date.slice(8)}</span>{shift && <span className="text-label">{shift}</span>}</span>
      <span className="grid h-6 place-items-center">{d.state === 'missed' || d.state === 'moved' ? <Mark s={d.state} size={15} /> : I && (d.sport || d.off) ? <I size={17} color={d.sport ? c : colors.label} strokeWidth={d.state === 'done' ? 2.4 : 1.6} aria-hidden /> : null}</span>
      <span className="flex h-1 items-center gap-[3px]" aria-hidden>{stab && <span data-stab={stab} className="h-1 w-2 rounded-full" style={{ background: stab === 'done' ? colors.recGreen : colors.violet }} />}{d.level && LEVELS.slice(0, LEVELS.findIndex((l) => l.v === d.level) + 1).map((l) => <span key={l.v} className="tone size-1 rounded-full" style={{ background: LEVELS.find((x) => x.v === d.level)!.c }} />)}</span>
    </button>
  )
}

/** Zeichenerklärung, nur hinter dem i */
function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {(['done', 'planned', 'moved', 'missed'] as const).map((s) => <span key={s} className="flex items-center gap-1.5"><Mark s={s} size={14} />{STATE[s]}</span>)}
      {LEVELS.map((l) => <span key={l.v} className="flex items-center gap-1.5"><Bars l={l.v} />{l.t}</span>)}
      {(Object.keys(DUTY) as ShiftKind[]).map((k) => <span key={k} className="flex items-center gap-1.5"><b>{DUTY[k]}</b>{KIND_LABEL[k]}</span>)}
      <span className="flex items-center gap-1.5"><StabMark done={false} />Stabi geplant</span><span className="flex items-center gap-1.5"><StabMark done />gemacht</span>
    </div>
  )
}

/** Der Zeitraum in einer Zeile: Anteil am Wochenziel, Einheiten, Zeit. Ohne Ziel (vergangen, Monat) bleiben Einheiten, Zeit und Strecke */
function WeekBar({ days, goal }: { days: CalDay[]; goal: boolean }) {
  const s = calSum(days)
  if (!s.done && !s.planned) return null
  const km = (v: number) => nb(`${v >= 100 ? Math.round(v) : v.toFixed(1).replace('.', ',')} km`)
  const ring = goal && s.pct != null, full = s.pct === 100, c = full ? colors.recGreen : colors.strain, R = 23, U = 2 * Math.PI * R
  const cells: [string, string][] = ring
    ? [[`${s.done} von ${s.done + s.planned}`, 'Einheiten'], [hours(s.doneMin), 'geschafft'], [hours(s.doneMin + s.planMin), 'Wochenziel']]
    : [
        [String(s.done || s.planned), s.done ? (s.done === 1 ? 'Einheit' : 'Einheiten') : 'geplant'],
        [hours(s.done ? s.doneMin : s.planMin), 'Training'],
        ...(s.rideKm >= 0.1 ? [[km(s.rideKm), 'Rad']] as [string, string][] : []),
        ...(s.runKm >= 0.1 ? [[km(s.runKm), 'Laufen']] as [string, string][] : []),
      ]
  return (
    <div data-calsum {...go('train')} className="mb-3 flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5" style={{ background: alpha(c, 8) }}>
      {ring && (
        <span className="relative grid size-[52px] shrink-0 place-items-center" role="img" aria-label={`${s.pct} Prozent des Wochenziels geschafft`}>
          <svg viewBox="0 0 52 52" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="26" cy="26" r={R} fill="none" stroke={colors.line} strokeWidth="5" />
            <circle cx="26" cy="26" r={R} fill="none" stroke={c} strokeWidth="5" strokeDasharray={`${(U * s.pct!) / 100} ${U}`} />
          </svg>
          {full ? <Check size={20} color={c} strokeWidth={3} aria-hidden /> : <span className="num text-[13px]">{nb(`${s.pct} %`)}</span>}
        </span>
      )}
      <dl className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-2 gap-y-1.5">{cells.map(([v, t]) => <div key={t} className="flex flex-col-reverse"><dt className="text-[12px] text-label">{t}</dt><dd className="num text-[16px] leading-tight whitespace-nowrap">{v}</dd></div>)}</dl>
    </div>
  )
}

const effortText = (e: Effort) =>
  e.by === 'Last' ? 'Geschätzt aus der Trainingslast, verglichen mit deinen üblichen Einheiten dieser Art'
  : `${e.mid + e.high ? `${e.mid} min im mittleren und ${e.high} min im harten Bereich` : 'Nur im lockeren Bereich'}, gemessen an ${e.by === 'Puls' ? 'deinem Puls' : 'deiner Leistung'}`

/** Härte des Tages und woher sie kommt */
function EffortLine({ d }: { d: CalDay }) {
  const e = d.effort
  if (!e) return <p className="mb-2 text-[13px] leading-snug text-label">Zu dieser Einheit fehlen verlässliche Puls- und Leistungswerte, deshalb bleibt offen, wie hart sie war.</p>
  const l = LEVELS.find((x) => x.v === e.level)!
  return (
    <div data-effort={e.level} className="mb-2 flex items-center gap-3 rounded-md px-3 py-2" style={{ background: alpha(l.c, 12) }}>
      <Bars l={e.level} />
      <p className="min-w-0 flex-1 text-[14px] leading-snug"><b>{l.t}</b><span className="block text-[13px] text-label">{nb(effortText(e))}</span></p>
    </div>
  )
}

/** Der angetippte Tag: Aufgezeichnetes, Geplantes und alles, was sich daran ändern lässt */
function DayPanel({ d, now, duty }: { d: CalDay; now: CoachNow; duty: ShiftKind | null }) {
  const openWorkout = useUi((s) => s.openWorkout)
  const stab = now.stab?.days.find((x) => x.date === d.date)
  const was = d.was?.sport ? `${d.was.minutes} min ${SPORT[d.was.sport].t}` : null
  const sub = [d.sport ? SPORT[d.sport].t : d.state === 'rest' ? (d.off ? OFF[d.off] : 'Pause') : null, d.minutes ? `${d.minutes} min${d.state === 'planned' && d.level ? ` ${LEVELS.find((l) => l.v === d.level)!.t.toLowerCase()}` : ''}` : null, duty && KIND_LABEL[duty]].filter(Boolean).join(', ')
  const text = d.state === 'missed' ? `Geplant waren ${was ?? 'eine Einheit'}, aufgezeichnet wurde keine Einheit.` : d.state === 'moved' ? 'Diese Einheit hast du auf einen anderen Tag gelegt.' : d.state === 'open' ? 'So weit plane ich noch nicht, denn der Plan richtet sich nach deinen nächsten Tagen.' : d.state === 'done' && !d.plan && was ? `Geplant waren ${was}${d.was!.sport === 'strength' ? '' : `, ${LEVELS.find((l) => l.v === levelOf(d.was!.kind))!.t.toLowerCase()}`}.` : !d.plan && !d.acts.length ? 'An diesem Tag ist kein Training aufgezeichnet.' : null
  return (
    <div data-daypanel className="info-in mt-3 rounded-lg border border-line p-3">
      <p className="text-[16px] leading-snug font-bold">{fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      {sub && <p className="mb-2 text-[13px] text-label">{nb(sub)}</p>}
      {d.acts.length > 0 && (
        <ul className="mb-2 divide-y divide-line">
          {d.acts.map((a) => (
            <li key={a.id}><button type="button" onClick={() => (tick(), openWorkout(a.id))} className="flex min-h-12 w-full items-center gap-2 py-1.5 text-left active:opacity-70"><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{a.name || typeDe(a.type)}</span><span className="block text-[13px] text-label">{nb([a.start.slice(11, 16) + ' Uhr', a.durationSec ? hours(Math.round(a.durationSec / 60)) : null, a.distanceM ? `${(a.distanceM / 1000).toFixed(1).replace('.', ',')} km` : null].filter(Boolean).join(', '))}</span></span><ChevronRight size={16} className="shrink-0 text-label" aria-hidden /></button></li>
          ))}
        </ul>
      )}
      {d.state === 'done' && <EffortLine d={d} />}
      {text && <p className="text-[14px] leading-normal">{nb(text)}</p>}
      {d.plan && <Session key={d.date} d={d.plan} now={now} />}
      {stab && <StabDayRow s={stab} />}
    </div>
  )
}
