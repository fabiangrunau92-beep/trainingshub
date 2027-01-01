import { Check, ChevronLeft, ChevronRight, Moon, Redo2, SlidersHorizontal, X, type LucideIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Card } from '../components/Card'
import { Chip } from '../components/Chip'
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
import { Bars, btn, LEVELS, Session, SPORT } from './DaySession'
import { withoutGaps } from './performance'
import { periodText, reviewText, weekText } from './voice'
import { levelOf, PERIOD_LABEL } from './weekPlan'

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const SHORT = { run: 'Lauf', ride: 'Rad', strength: 'Kraft' }
const DUTY: Record<ShiftKind, string> = { frueh: 'F', tag: 'T', spaet: 'S', nacht: 'N' }
const OFF = { sick: 'Krank', vacation: 'Urlaub' }
const STATE: Record<CalDay['state'], string> = { done: 'Erledigt', planned: 'Geplant', moved: 'Verschoben', missed: 'Ausgefallen', rest: 'Pause', none: 'Nichts aufgezeichnet', open: 'Noch nicht geplant' }
const at = (d: string) => new Date(d + 'T12:00:00')
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => at(d).toLocaleDateString('de-DE', o)
const hours = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h` : `${m} min`)
const lookOf = (d: CalDay): { t: string; I: LucideIcon | null; c: string } =>
  d.sport ? { ...SPORT[d.sport], t: SHORT[d.sport] } : d.state === 'rest' ? (d.off ? { t: d.off === 'vacation' ? 'Frei' : OFF[d.off], I: PHASES[d.off].I, c: colors.label } : { t: 'Pause', I: Moon, c: colors.label }) : { t: d.state === 'moved' ? 'Später' : d.state === 'open' ? 'Offen' : 'Frei', I: null, c: colors.label }

/** Zeichen für den Stand eines Tages, dieselben stehen in der Legende */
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
  const duties = [...new Set(days.map((d) => shiftOn(shifts, d.date)?.kind).filter((k): k is ShiftKind => !!k))]
  const marks = (['done', 'planned', 'moved', 'missed'] as const).filter((s) => days.some((d) => d.state === s))
  const levels = LEVELS.filter((l) => days.some((d) => d.level === l.v))
  const r = reviewText(w), ctl = now.p.load.ctl
  // „Plan anpassen“ führt zur nächsten Einheit, die sich noch ändern lässt
  const next = w.days.find((d) => d.kind !== 'rest' && !d.done)
  const adjust = () => { if (!next) return; tick(); setOff(week ? (next.date > addDaysIso(mondayOf(day), 6) ? 1 : 0) : next.date >= monthStart(day, 1) ? 1 : 0); setOpen(next.date) }
  return (
    <Card title="Kalender" action={<Segmented label="Ansicht" value={view} options={[{ v: 'week', t: 'Woche' }, { v: 'month', t: 'Monat' }]} onChange={(v) => (setView(v), setOff(0), setOpen(null))} />} info={<><p>Erledigtes kommt aus deinen Einheiten ab 15 Minuten, Kommendes aus dem Plan für die nächsten sieben Tage. Danach ist der Kalender noch offen. „Ausgefallen“ steht nur da, wenn für den Tag ein Training geplant war und keines aufgezeichnet wurde.</p><p>Wie hart eine Einheit war, liest der Kalender aus ihren Zonenzeiten, nach Leistung und sonst nach Puls. Hart heißt mindestens 8 Minuten im harten Bereich oder 20 Minuten ab Zone 4, zügig mindestens 20 Minuten im mittleren und harten Bereich zusammen. Das ist eine eigene Faustregel. Sobald eine neue Einheit ankommt, wird der Plan damit neu gerechnet.</p><p>Der Plan ist bewusst grob: Sportart und Dauer schlage ich vor, die Intensität wählst du. Er wird jeden Tag neu gerechnet, aus deinen letzten sechs Wochen, deinen Tageslimits, der Erholung, deinem Dienstplan und deinem Ziel. Ausgefallenes wird nicht einfach angehängt.</p><p>Zwischen zwei harten Einheiten rate ich zu mindestens 48 Stunden, und nach mindestens vier vollen Wochen kommt bei Müdigkeit eine leichtere. Beides sind Faustregeln.</p>{w.ctlEnd != null && ctl != null && <p>Setzt du alles so um, liegt deine Fitness danach bei etwa {w.ctlEnd} Punkten, heute sind es {Math.round(ctl)}. Das ist eine Schätzung.</p>}</>}>
      <div data-calendar={view}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <Nav label={week ? 'Woche zurück' : 'Monat zurück'} off={start <= first} onClick={() => go(-1)}><ChevronLeft size={20} aria-hidden /></Nav>
          <button type="button" onClick={() => (tick(), setOff(0), setOpen(null))} disabled={off === 0} className="min-h-11 min-w-0 flex-1 text-center leading-tight" aria-live="polite">
            <span className="block text-[16px] font-bold">{title}</span>
            {week && <span className="num block text-[13px] font-normal text-label">{fmt(start, { day: 'numeric', month: 'numeric' })} bis {fmt(last, { day: 'numeric', month: 'numeric' })}</span>}
          </button>
          <Nav label={week ? 'Woche vor' : 'Monat vor'} off={last >= planEnd} onClick={() => go(1)}><ChevronRight size={20} aria-hidden /></Nav>
        </div>

        <div className={`-mx-2 grid grid-cols-7 ${week ? 'gap-1' : 'gap-[3px]'}`}>
          {!week && WD.map((d) => <span key={d} className="pb-1 text-center text-[12px] text-label">{d}</span>)}
          {days.map((d, i) => {
            const shift = shiftOn(shifts, d.date), full = `${fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${d.off && d.state === 'rest' ? OFF[d.off] : STATE[d.state]}${d.sport ? `, ${SPORT[d.sport].t}` : ''}${d.minutes ? `, ${d.minutes} Minuten` : ''}${d.level ? `, ${LEVELS.find((l) => l.v === d.level)!.t}` : ''}${shift ? `, ${KIND_LABEL[shift.kind]}` : ''}`
            const p = { d, today: d.date === day, on: open === d.date, shift: shift ? DUTY[shift.kind] : null, label: full, onClick: () => pick(d.date) }
            return week ? <WeekCell key={d.date} {...p} wd={WD[i]} /> : <MonthCell key={d.date} {...p} col={i === 0 ? ((at(d.date).getDay() + 6) % 7) + 1 : undefined} />
          })}
        </div>

        {sel && <DayPanel d={sel} now={now} duty={shiftOn(shifts, sel.date)?.kind ?? null} />}

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-label">
          {marks.map((s) => <span key={s} className="flex items-center gap-1.5">{s === 'done' && !week ? <span className="size-3.5 rounded-[4px]" style={{ background: alpha(colors.strain, 34) }} /> : <Mark s={s} size={14} />}{STATE[s]}</span>)}
          {levels.map((l) => <span key={l.v} className="flex items-center gap-1.5">{week ? <Bars l={l.v} /> : <span className="flex gap-[3px]" aria-hidden>{LEVELS.slice(0, LEVELS.indexOf(l) + 1).map((x) => <span key={x.v} className="tone size-1 rounded-full" style={{ background: l.c }} />)}</span>}{l.t}</span>)}
          {duties.map((k) => <span key={k} className="flex items-center gap-1.5"><b>{DUTY[k]}</b>{KIND_LABEL[k]}</span>)}
        </div>

        <Sum days={days} week={week} />

        {last >= day && <div className="mt-3 rounded-lg p-3" style={{ background: alpha(colors.strain, 9) }}>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2"><p className="text-[13px] font-semibold" style={{ color: colors.strain }}>Die nächsten sieben Tage</p><Chip c={w.period === 'regen' || w.period === 'pause' ? colors.sleep : colors.strain}>{PERIOD_LABEL[w.period]}</Chip></div>
          <p className="text-[14.5px] leading-relaxed">{nb(weekText(w))}{r ? ` ${nb(r)}` : ''}</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-label">{periodText(w).slice(PERIOD_LABEL[w.period].length + 2)}</p>
        </div>}
        {next && last >= day && <button type="button" data-adjust onClick={adjust} className={`mt-3 flex w-full items-center justify-center gap-2 ${btn}`}><SlidersHorizontal size={16} aria-hidden />Nächste Einheit anpassen</button>}
      </div>
    </Card>
  )
}

function Nav({ label, off, onClick, children }: { label: string; off: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} disabled={off} onClick={onClick} className="grid size-11 shrink-0 place-items-center rounded-full border border-line active:bg-line/60 disabled:opacity-30">{children}</button>
}

interface CellProps { d: CalDay; today: boolean; on: boolean; shift: string | null; label: string; onClick: () => void }
/** Fläche: Training leicht getönt, Pause fast leer, heute mit Rahmen, offener Tag gestrichelt */
const face = (d: CalDay, c: string, today: boolean, on: boolean) => ({
  background: on ? alpha(colors.strain, 24) : d.sport && d.state !== 'missed' && d.state !== 'moved' ? alpha(c, d.state === 'done' ? 20 : 11) : alpha(colors.line, d.state === 'open' ? 0 : 35),
  borderColor: today || on ? colors.strain : d.state === 'open' ? colors.line : d.state === 'planned' ? alpha(c, 45) : 'transparent',
  borderStyle: d.state === 'open' && !on ? 'dashed' : 'solid',
})

function WeekCell({ d, today, on, shift, label, onClick, wd }: CellProps & { wd: string }) {
  const { t, I, c } = lookOf(d), dim = !d.sport || d.state === 'missed' || d.state === 'moved'
  return (
    <button type="button" data-day={d.date} data-state={d.state} aria-label={label} aria-expanded={on} aria-current={today ? 'date' : undefined} onClick={onClick} className="flex min-w-0 flex-col items-center text-center">
      <span className={`text-[13px] leading-tight ${today ? 'font-bold' : 'text-label'}`} style={today ? { color: colors.strain } : undefined}>{wd}</span>
      <span className="num mb-1.5 text-[13px] leading-tight" style={today ? { color: colors.strain } : undefined}>{+d.date.slice(8)}.</span>
      <span className="flex min-h-[10.25rem] w-full flex-1 flex-col items-center rounded-lg border-[1.5px] pt-2.5 pb-2 active:opacity-80" style={face(d, c, today, on)}>
        <span className="grid h-6 place-items-center">{I && <I size={dim ? 17 : 21} color={dim ? colors.label : c} aria-hidden />}</span>
        <span className={`mt-1 text-[12px] leading-tight ${dim ? 'text-label' : 'font-semibold'}`}>{t}</span>
        {d.sport && d.minutes > 0 && <span className={`mt-1.5 leading-none ${dim ? 'text-label' : ''}`}><span className="num block text-[16px]">{d.minutes}</span><span className="text-[12px] text-label">min</span></span>}
        <span className="mt-auto flex flex-col items-center gap-1.5 pt-1">{d.level && <Bars l={d.level} />}{d.state !== 'planned' && <Mark s={d.state} />}</span>
      </span>
      <span className="mt-1 h-4 text-[12px] leading-4 font-semibold text-label">{shift}</span>
    </button>
  )
}

function MonthCell({ d, today, on, shift, label, onClick, col }: CellProps & { col?: number }) {
  const { I, c } = lookOf(d), dim = !d.sport || d.state === 'missed' || d.state === 'moved'
  return (
    <button type="button" data-day={d.date} data-state={d.state} aria-label={label} aria-expanded={on} aria-current={today ? 'date' : undefined} onClick={onClick} className="flex h-[3.75rem] min-w-0 flex-col items-center justify-between rounded-md border-[1.5px] px-0.5 py-1 active:opacity-80" style={{ ...face(d, c, today, on), gridColumnStart: col }}>
      <span className="flex w-full items-center justify-center gap-1 text-[12px] leading-4"><span className={`num ${dim && !today ? 'font-normal text-label' : ''}`} style={today ? { color: colors.strain } : undefined}>{+d.date.slice(8)}</span>{shift && <span className="text-label">{shift}</span>}</span>
      <span className="grid h-6 place-items-center">{d.state === 'missed' || d.state === 'moved' ? <Mark s={d.state} size={15} /> : I && (d.sport || d.off) ? <I size={17} color={d.sport ? c : colors.label} strokeWidth={d.state === 'done' ? 2.4 : 1.6} aria-hidden /> : null}</span>
      <span className="flex h-1 gap-[3px]" aria-hidden>{d.level && LEVELS.slice(0, LEVELS.findIndex((l) => l.v === d.level) + 1).map((l) => <span key={l.v} className="tone size-1 rounded-full" style={{ background: LEVELS.find((x) => x.v === d.level)!.c }} />)}</span>
    </button>
  )
}

/** Summe des Zeitraums; der Ring nur, solange noch etwas geplant ist */
function Sum({ days, week }: { days: CalDay[]; week: boolean }) {
  const s = calSum(days)
  if (!s.done && !s.planned) return null
  const km = (v: number) => (v >= 100 ? String(Math.round(v)) : v.toFixed(1).replace('.', ','))
  const cells: [string, string][] = s.planned
    ? [[`${s.done} von ${s.done + s.planned}`, 'Einheiten'], [hours(s.doneMin), 'geschafft'], [hours(s.planMin), 'noch geplant']]
    : [[String(s.done), s.done === 1 ? 'Einheit' : 'Einheiten'], [hours(s.doneMin), 'geschafft'], ...(s.rideKm >= 0.1 ? [[`${km(s.rideKm)} km`, 'Rad']] as [string, string][] : []), ...(s.runKm >= 0.1 ? [[`${km(s.runKm)} km`, 'Laufen']] as [string, string][] : [])]
  return (
    <div className="mt-3 border-t border-line pt-3" data-calsum>
      <dl className="flex flex-wrap justify-between gap-x-3 gap-y-2">{cells.map(([v, t]) => <div key={t} className="flex flex-col-reverse"><dt className="text-[12px] text-label">{t}</dt><dd className="num text-[17px] leading-tight whitespace-nowrap">{v}</dd></div>)}</dl>
      {s.planned > 0 && s.pct != null && (
        <div className="mt-2.5 flex items-center gap-2.5">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full" style={{ width: `${s.pct}%`, background: colors.strain }} /></div>
          <span className="text-[12px] text-label"><b className="num text-text">{nb(`${s.pct} %`)}</b> {week ? 'der Woche' : 'bis Planende'}</span>
        </div>
      )}
    </div>
  )
}

/** Gemessene Härte des Tages mit den Minuten, aus denen sie folgt */
function EffortLine({ d }: { d: CalDay }) {
  const e = d.effort
  if (!e) return <p className="mb-2 text-[13px] leading-snug text-label">{d.sport === 'strength' ? 'Bei Kraft lässt sich aus Puls und Leistung nicht ablesen, wie hart es war.' : 'Zu dieser Einheit fehlen verlässliche Zonenzeiten, deshalb bleibt offen, wie hart sie war.'}</p>
  const l = LEVELS.find((x) => x.v === e.level)!
  return (
    <div data-effort={e.level} className="mb-2 flex items-center gap-3 rounded-md px-3 py-2" style={{ background: alpha(l.c, 12) }}>
      <Bars l={e.level} />
      <p className="min-w-0 flex-1 text-[14px] leading-snug"><b>{l.t}</b><span className="block text-[13px] text-label">{nb(e.mid + e.high ? `${e.mid} min im mittleren und ${e.high} min im harten Bereich, gemessen an ${e.by === 'Puls' ? 'deinem Puls' : 'deiner Leistung'}` : `Nur im lockeren Bereich, gemessen an ${e.by === 'Puls' ? 'deinem Puls' : 'deiner Leistung'}`)}</span></p>
    </div>
  )
}

/** Der angetippte Tag: Aufgezeichnetes, Geplantes und alles, was sich daran ändern lässt */
function DayPanel({ d, now, duty }: { d: CalDay; now: CoachNow; duty: ShiftKind | null }) {
  const openWorkout = useUi((s) => s.openWorkout)
  const was = d.was?.sport ? `${d.was.minutes} min ${SPORT[d.was.sport].t}` : null
  const sub = [d.sport ? SPORT[d.sport].t : d.state === 'rest' ? (d.off ? OFF[d.off] : 'Pause') : null, d.minutes ? `${d.minutes} min` : null, duty && KIND_LABEL[duty]].filter(Boolean).join(', ')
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
      {text && <p className="text-[14px] leading-relaxed">{nb(text)}</p>}
      {d.plan && <Session key={d.date} d={d.plan} now={now} />}
    </div>
  )
}
