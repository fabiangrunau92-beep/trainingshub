import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { postWorkout, isoDay } from '../api/intervals'
import { Card } from '../components/Card'
import { Chip } from '../components/Chip'
import { InfoButton, InfoPanel } from '../components/Info'
import { LumoFace } from '../components/lumo/LumoFace'
import { useLumoLook } from '../components/lumo/useLook'
import { SubTabs } from '../components/SubTabs'
import { useBack } from '../lib/back'
import { useClockNow, useHour, useToday } from '../lib/clock'
import { tick } from '../lib/haptics'
import { onOpenUi } from '../native/bus'
import { useCoachStore } from '../store/coachStore'
import { useSettings } from '../store/settingsStore'
import { useUi, type CoachView } from '../store/uiStore'
import { alpha, colors, easeOutExpo } from '../theme/tokens'
import { nb } from '../utils/nb'
import { KIND_LABEL } from '../utils/shifts'
import { toClock } from '../utils/sleepPlan'
import type { Area, Finding } from './coachEngine'
import { useCoachNow, type CoachNow } from './coachNow'
import { reply, STARTERS, type Action } from './dialog'
import { FeedbackCard } from './Feedback'
import { isHardKind, type PlanKind } from './sessions'
import { runAction } from './useCoachEngine'
import { SOURCES } from './sources'
import { groundOf, guard } from './validate'
import { brief, explain, proof, greeting, periodText, reviewText, say, sessionWord, weekday, weekText, whyDay } from './voice'
import { PERIOD_LABEL, windowOf, type PlanDay } from './weekPlan'

const TONE = { good: colors.recGreen, info: colors.strain2, warn: colors.recYellow }
const AREA: Record<Area, string> = { daten: 'Daten', körper: 'Körper', schlaf: 'Schlaf', belastung: 'Belastung', leistung: 'Leistung', ziel: 'Ziel' }
const KIND: Record<PlanKind, [string, string]> = { rest: ['Pause', colors.label], easy: ['Locker', colors.recGreen], endurance: ['Grundlage', colors.recGreen], long: ['Lang', colors.strain2], tempo: ['Zügig', colors.recYellow], intervals: ['Hart', colors.recRed], strength: ['Kraft', colors.violet] }
const btn = 'min-h-11 rounded-md border border-line px-3 text-[13px] font-semibold active:bg-line/60'

/** Die Seite des Coaches: Einschätzung, Woche, Gespräch und was er gelernt hat */
export function CoachPage() {
  const view = useUi((s) => s.coach)
  const open = useUi((s) => s.openCoach)
  useBack(view != null, () => open(null))
  useEffect(() => onOpenUi('coach', () => open('today')), [open])
  return (
    <AnimatePresence>
      {view != null && (
        <motion.div className="fixed inset-0 z-40 flex flex-col bg-bg" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.35, ease: easeOutExpo }} role="dialog" aria-modal="true" aria-label="Coach" data-noswipe>
          <Body view={view} open={open} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Body({ view, open }: { view: CoachView; open: (v: CoachView | null) => void }) {
  const now = useCoachNow((s) => s.now)
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => { if (view !== 'chat') scroll.current?.scrollTo({ top: 0 }) }, [view])
  return (
    <>
      <header className="pt-safe shrink-0 bg-bg">
        <div className="mx-auto max-w-xl px-2 md:max-w-3xl">
          <div className="flex h-14 items-center">
            <button type="button" onClick={() => open(null)} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Zurück"><ChevronLeft size={22} /></button>
            <h1 className="flex-1 text-center text-base font-semibold">Dein Coach</h1>
            <span className="w-11" />
          </div>
        </div>
      </header>
      {/* nicht im Seitenkopf: das Comic-Design färbt dort jede Schrift hell */}
      <div className="shrink-0 border-b border-line">
        <div className="mx-auto max-w-xl px-3 py-2 md:max-w-3xl">
            <SubTabs value={view} onChange={open} options={[{ v: 'today', t: 'Heute' }, { v: 'week', t: 'Woche' }, { v: 'chat', t: 'Gespräch' }, { v: 'learned', t: 'Gelernt' }]} />
        </div>
      </div>
      {view === 'chat' ? <Chat now={now} /> : (
        <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto" data-coach-scroll>
          <div className="pb-safe mx-auto max-w-xl space-y-3 px-3 py-3 md:max-w-3xl">
            {view === 'learned' ? <Learned now={now} /> : !now ? <p className="card p-4 text-sm text-label">Ich lade noch deine Daten. Ohne Verbindung zu Intervals und ohne gespeicherte Werte kann ich dich nicht einschätzen.</p> : view === 'today' ? <Today now={now} open={open} /> : <Week now={now} />}
          </div>
        </div>
      )}
    </>
  )
}

/* ------------------------------------ Heute ------------------------------------ */

function Today({ now, open }: { now: CoachNow; open: (v: CoachView) => void }) {
  const { p, w, insights } = now
  const hour = useHour()
  const name = useSettings((s) => s.manual.name)
  const lumo = useSettings((s) => s.lumo)
  const look = useLumoLook('home')
  const b = brief(p, w)
  const d = w.days[0]
  const used = p.findings.filter((f) => b.used.includes(f.id))
  const more = p.findings.filter((f) => !b.used.includes(f.id)).slice(0, 5)
  const insight = insights.filter((x) => !x.old)
  const pickOf = insight.length ? insight[Math.floor(Date.parse(p.day) / 864e5) % insight.length] : null
  const tone = used.some((f) => f.tone === 'warn') ? 'think' : d.done || used.some((f) => f.tone === 'good') ? 'cheer' : 'happy'
  return (
    <>
      <Card title={greeting(hour, name || null).replace(/\.$/, '')} info={<DataOf list={used} />}>
        <div className="flex items-start gap-3">
          {lumo && <div className="shrink-0"><LumoFace mood={tone} size={76} outfit={look.outfit} extra={look.extra} spot="coach" /></div>}
          <p className="headline min-w-0 flex-1 self-center text-[21px] leading-tight font-bold">{b.head}</p>
        </div>
        <div className="mt-3 space-y-2 text-[15px] leading-relaxed">{b.text.map((t) => <p key={t}>{nb(t)}</p>)}</div>
        <button type="button" onClick={() => (tick(), open('chat'))} className="mt-3 flex min-h-12 w-full items-center gap-2 rounded-lg border border-line px-3 text-left text-[14px] text-label active:bg-line/50">
          <span className="min-w-0 flex-1">Frag mich etwas dazu</span><ChevronRight size={16} aria-hidden />
        </button>
      </Card>
      <FeedbackCard />
      {!d.done && (
        <Card title={d.kind === 'rest' ? 'Training heute' : 'Meine Empfehlung'}>
          <Session d={d} now={now} big />
        </Card>
      )}
      {more.length > 0 && (
        <Card title="Was mir sonst auffällt" className="pb-1">
          <div className="-mt-1 divide-y divide-line">{more.map((f) => <Row key={f.id} f={f} now={now} />)}</div>
        </Card>
      )}
      <Card title="Deine nächsten sieben Tage">
        <Strip days={w.days} />
        <p className="mt-3 text-[14px] leading-relaxed">{nb(weekText(w))}</p>
        <button type="button" onClick={() => (tick(), open('week'))} className={`mt-3 w-full ${btn}`}>Wochenplan ansehen</button>
      </Card>
      {pickOf && (
        <Card title="Über dich gelernt" info={<p>{pickOf.base}. Das ist ein Zusammenhang in deinen Daten und kein Beweis für eine Ursache.</p>}>
          <p className="text-[15px] leading-relaxed">{nb(pickOf.t)}</p>
        </Card>
      )}
      <Card title="Worüber sollen wir reden?">
        <Starters list={STARTERS.slice(1, 5)} onPick={(q) => (ask(q, now), open('chat'))} />
      </Card>
    </>
  )
}

function DataOf({ list }: { list: Finding[] }) {
  if (!list.length) return <p>Heute stützt sich die Einschätzung auf deinen Wochenplan, einzelne Werte fallen nicht auf.</p>
  return <>{list.map((f) => <p key={f.id}><b>{AREA[f.area]}:</b> {proof(f).slice(0, 4).join(' ')}</p>)}</>
}

/** Beobachtung, antippen zeigt Grund und Grundlage */
function Row({ f, now }: { f: Finding; now: CoachNow }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const g = groundOf(now.p), line = guard(say(f, now.p.day), g), more = open ? guard(explain(f, now.p), g) : line
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => (tick(), setOpen(!open))} className="flex min-h-12 w-full items-start gap-2 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="mb-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-label"><span className="size-2 rounded-full" style={{ background: TONE[f.tone] }} aria-hidden />{AREA[f.area]}</span>
          <span className="block text-[14px] leading-relaxed">{nb(line)}</span>
        </span>
        <ChevronDown size={16} className={`mt-1 shrink-0 text-label transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div id={id} className="info-in mb-3 space-y-1.5 rounded-lg bg-line/40 px-3 py-2.5 text-[13px] leading-snug">
          {more !== line && <p>{nb(more)}</p>}
          {proof(f).map((x) => <p key={x} className="text-label">{nb(x)}</p>)}
          {f.claim.sources.length > 0 && <p className="text-[12px] text-label [overflow-wrap:anywhere]">Studien dazu: {f.claim.sources.map((k) => `${SOURCES[k].by} (doi ${SOURCES[k].doi})`).join(', ')}</p>}
        </div>
      )}
    </div>
  )
}

function Starters({ list, onPick }: { list: string[]; onPick: (q: string) => void }) {
  return <div className="flex flex-wrap gap-2">{list.map((q) => <button key={q} type="button" onClick={() => (tick(), onPick(q))} className="min-h-11 rounded-full border border-line px-3.5 py-1.5 text-left text-[13px] leading-tight active:bg-line/60">{q}</button>)}</div>
}

/* ------------------------------------ Einheit ------------------------------------ */

/** Einheit mit Ablauf, Bereichen, Grund und allem, was man daran ändern kann */
function Session({ d, now, big = false }: { d: PlanDay; now: CoachNow; big?: boolean }) {
  const t = now.targets(d), win = windowOf(d), weather = now.weather?.(d)
  const undo = useCoachStore((s) => s.undo)
  const edited = useCoachStore((s) => s.edits.some((e) => e.day === d.date || e.to === d.date))
  const [moving, setMoving] = useState(false)
  const act = (a: Extract<Action, { do: 'edit' }>['a'], to?: string) => (tick(), setMoving(false), runAction({ t: '', do: 'edit', day: d.date, a, to }))
  const rest = d.kind === 'rest'
  const facts: [string, string][] = [
    ...(t.hr ? [['Puls', t.hr] as [string, string]] : []),
    ...(t.watt ? [['Leistung', t.watt] as [string, string]] : []),
    ...(t.pace ? [['Tempo', t.pace] as [string, string]] : []),
    ...(win ? [['Zeitfenster', `${toClock(win[0])} bis ${toClock(win[1])} Uhr`] as [string, string]] : []),
  ]
  return (
    <div>
      {big && <p className="text-[19px] leading-tight font-bold">{rest ? 'Pause' : d.title}</p>}
      {!rest && <p className={`${big ? 'mt-1' : ''} text-[14px] text-label`}><span className="num text-text">{d.minutes} min</span>, {d.sport === 'run' ? 'Laufen' : d.sport === 'ride' ? 'Radfahren' : 'Kraft'}{d.intensity ? `, ${d.intensity}` : ''}</p>}
      <p className="mt-2 text-[14px] leading-relaxed">{nb(whyDay(d, now.w))}{weather ? ` ${weather}` : ''}</p>
      {d.parts.length > 0 && (
        <ol className="mt-3 space-y-1.5 text-[14px] leading-snug">{d.parts.map((x, i) => <li key={x} className="flex gap-2.5"><span className="num grid size-5 shrink-0 place-items-center rounded-full text-[12px]" style={{ background: alpha(KIND[d.kind][1], 22) }}>{i + 1}</span><span>{nb(x)}</span></li>)}</ol>
      )}
      {facts.length > 0 && <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-[13px]">{facts.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-3"><dt className="text-label">{k}</dt><dd className="ml-auto text-right font-semibold">{v}</dd></div>)}</dl>}
      {(t.notes.length > 0 || (d.note && d.why !== 'limit' && d.why !== 'restrule' && d.why !== 'stop')) && <Notes list={[...t.notes, ...(d.note && !rest ? [d.note] : [])]} />}
      {!rest && !d.done && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={d.edit === 'accept'} onClick={() => act('accept')} className={`col-span-2 flex items-center justify-center gap-2 ${btn} ${d.edit === 'accept' ? '' : 'border-text! bg-text text-bg active:bg-text/80'}`}>{d.edit === 'accept' ? <><Check size={16} aria-hidden /> Übernommen</> : 'Übernehmen'}</button>
          <button type="button" onClick={() => act('short')} className={btn}>Kürzer</button>
          {isHardKind(d.kind) ? <button type="button" onClick={() => act('easy')} className={btn}>Lockerer</button> : <button type="button" onClick={() => act('alt')} className={btn}>Stabi stattdessen</button>}
          {d.sport !== 'strength' && <button type="button" onClick={() => act('sport')} className={btn}>Andere Sportart</button>}
          <button type="button" aria-expanded={moving} onClick={() => (tick(), setMoving(!moving))} className={btn}>Verschieben</button>
          <button type="button" onClick={() => act('skip')} className={`${btn} ${d.sport !== 'strength' && !isHardKind(d.kind) ? 'col-span-2' : ''}`}>Lieber frei</button>
          {isHardKind(d.kind) && <button type="button" onClick={() => act('alt')} className={btn}>Stabi stattdessen</button>}
        </div>
      )}
      {moving && (
        <div className="info-in mt-2 rounded-lg bg-line/40 p-2.5">
          <p className="mb-2 text-[13px]">Auf welchen Tag?</p>
          <div className="grid grid-cols-3 gap-2">{now.w.days.filter((x) => x.date !== d.date && !x.done && !['afternight', 'noroom', 'event', 'pre', 'restrule'].includes(x.why)).map((x) => <button key={x.date} type="button" onClick={() => act('move', x.date)} className={`${btn} px-1`}>{weekday(x.date).slice(0, 2)}, {+x.date.slice(8)}.{+x.date.slice(5, 7)}.</button>)}</div>
        </div>
      )}
      {edited && <button type="button" onClick={() => (tick(), undo(d.date))} className="mt-1 min-h-11 w-full text-[13px] text-label underline underline-offset-4">Meine Änderung zurücknehmen</button>}
      {!rest && !d.done && d.steps && (d.sport === 'run' || d.sport === 'ride') && <ToCalendar key={`${d.date}${d.title}${d.minutes}`} d={d} why={whyDay(d, now.w)} />}
    </div>
  )
}

function Notes({ list }: { list: string[] }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="mt-1">
      <div className="flex items-center text-[13px] text-label"><span>Worauf die Angaben beruhen</span><InfoButton of="Worauf die Angaben beruhen" open={open} id={id} onClick={() => setOpen(!open)} /></div>
      {open && <InfoPanel id={id}>{list.map((n) => <p key={n}>{nb(n)}</p>)}</InfoPanel>}
    </div>
  )
}

/** In den Kalender von Intervals, zweistufig bestätigt */
function ToCalendar({ d, why }: { d: PlanDay; why: string }) {
  const notify = useUi((s) => s.notify)
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy' | 'done'>('idle')
  const go = async () => {
    tick()
    if (step === 'idle') return setStep('confirm')
    setStep('busy')
    try {
      const { apiKey, athleteId } = useSettings.getState()
      await postWorkout(apiKey, athleteId, { date: d.date, name: d.title, type: d.sport === 'run' ? 'Run' : 'Ride', description: `${why}\n\n${d.steps}`, movingSec: d.minutes * 60 })
      setStep('done')
      notify('In Intervals eingetragen')
    } catch {
      setStep('idle')
      notify('Eintragen fehlgeschlagen')
    }
  }
  return (
    <button type="button" onClick={go} disabled={step === 'busy' || step === 'done'} className={`mt-2 flex w-full items-center justify-center gap-2 ${btn} ${step === 'confirm' ? 'bg-line' : ''}`}>
      {step === 'done' ? <Check size={16} aria-hidden /> : <CalendarPlus size={16} aria-hidden />}
      {step === 'idle' ? 'In den Intervals-Kalender' : step === 'confirm' ? 'Zum Bestätigen noch einmal tippen' : step === 'busy' ? 'Wird eingetragen …' : 'Eingetragen'}
    </button>
  )
}

/* ------------------------------------ Woche ------------------------------------ */

/** Sieben Säulen: Höhe = geplante Minuten, Farbe = Art der Einheit */
function Strip({ days }: { days: PlanDay[] }) {
  const max = Math.max(60, ...days.map((d) => d.minutes))
  return (
    <div className="grid grid-cols-7 gap-1.5" role="img" aria-label={days.map((d) => `${weekday(d.date)}: ${sessionWord(d)}`).join(', ')}>
      {days.map((d, i) => (
        <div key={d.date} className="flex flex-col items-center gap-1">
          <span className="num h-4 text-[12px] text-label">{d.minutes || ''}</span>
          <span className="flex h-14 w-full items-end rounded-sm bg-line/40"><span className="w-full rounded-sm" style={{ height: d.minutes ? `${Math.max(12, (d.minutes / max) * 100)}%` : 3, background: d.minutes ? KIND[d.kind][1] : colors.line }} /></span>
          <span className={`text-[12px] ${i === 0 ? 'font-bold' : 'text-label'}`}>{weekday(d.date).slice(0, 2)}</span>
        </div>
      ))}
    </div>
  )
}

function Week({ now }: { now: CoachNow }) {
  const { w } = now
  const [open, setOpen] = useState<string | null>(null)
  const r = reviewText(w), ctl = now.p.load.ctl
  const kinds = [...new Set(w.days.filter((d) => d.kind !== 'rest').map((d) => d.kind))]
  return (
    <>
      <Card title="Deine Woche" action={<Chip c={w.period === 'regen' || w.period === 'pause' ? colors.sleep : colors.strain}>{PERIOD_LABEL[w.period]}</Chip>} info={<><p>Der Plan wird jeden Tag neu gerechnet, aus deinen letzten sechs Wochen, deinen Tageslimits, der Erholung, deinem Dienstplan und deinem Ziel. Ausgefallenes wird nicht einfach angehängt.</p><p>Zwischen zwei harten Einheiten liegen mindestens 48 Stunden, und nach mindestens vier vollen Wochen kommt bei Müdigkeit eine leichtere. Beides sind Faustregeln.</p>{w.ctlEnd != null && ctl != null && <p>Setzt du alles so um, liegt deine Fitness danach bei etwa {w.ctlEnd} Punkten, heute sind es {Math.round(ctl)}. Das ist eine Schätzung.</p>}</>}>
        <Strip days={w.days} />
        {kinds.length > 0 && <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-label">{kinds.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: KIND[k][1] }} aria-hidden />{KIND[k][0]}</span>)}<span>Zahlen in Minuten</span></p>}
        <div className="mt-3 space-y-2 text-[15px] leading-relaxed">
          <p>{nb(weekText(w))}</p>
          {r && <p>{nb(r)}</p>}
          <p className="text-label">{periodText(w).slice(PERIOD_LABEL[w.period].length + 2)}</p>
        </div>
      </Card>
      <section className="card divide-y divide-line px-4">
        {w.days.map((d, i) => {
          const on = open === d.date
          return (
            <div key={d.date}>
              <button type="button" aria-expanded={on} onClick={() => (tick(), setOpen(on ? null : d.date))} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left">
                <span className="w-9 shrink-0 text-center leading-tight"><span className={`block text-[13px] ${i === 0 ? 'font-bold' : ''}`}>{weekday(d.date).slice(0, 2)}</span><span className="num block text-[12px] text-label">{+d.date.slice(8)}.{+d.date.slice(5, 7)}.</span></span>
                <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: d.kind === 'rest' ? colors.line : KIND[d.kind][1] }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className={`block text-[14px] leading-snug ${d.kind === 'rest' ? 'text-label' : 'font-semibold'}`}>{d.kind === 'rest' ? 'Pause' : d.title}{d.done ? ' (erledigt)' : ''}</span>
                  {(d.kind !== 'rest' || d.shift) && <span className="block text-[12px] text-label">{[d.kind !== 'rest' && `${d.minutes} min`, d.shift && KIND_LABEL[d.shift.kind], d.edit && 'von dir geändert'].filter(Boolean).join(', ')}</span>}
                </span>
                <ChevronDown size={16} className={`shrink-0 text-label transition-transform ${on ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {on && <div className="info-in pb-4"><Session d={d} now={now} /></div>}
            </div>
          )
        })}
      </section>
    </>
  )
}

/* ------------------------------------ Gespräch ------------------------------------ */

type Extra = { next: string[]; actions?: Action[] }
/** Knöpfe der letzten Antwort; nur für die offene Sitzung, im Speicher steht allein der Text */
let last: { t: number; x: Extra } | null = null
function ask(q: string, now: CoachNow) {
  const s = useCoachStore.getState()
  const r = reply(q, { ...now, planned: s.planned, chat: s.chat })
  const t = Date.now()
  last = { t: t + 1, x: { next: r.next, actions: r.actions } }
  s.say({ t, by: 'you', text: q }, { t: t + 1, by: 'coach', text: r.text, topic: r.topic, data: r.data })
}

function Chat({ now }: { now: CoachNow | null }) {
  const chat = useCoachStore((s) => s.chat)
  const coachSay = useCoachStore((s) => s.say)
  const lumo = useSettings((s) => s.lumo)
  const look = useLumoLook('home')
  const [text, setText] = useState('')
  const [used, setUsed] = useState(0)
  const end = useRef<HTMLDivElement>(null)
  const clock = useClockNow()
  const today = isoDay(useToday())
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [chat.length])
  const send = (q: string) => { const x = q.trim(); if (!x || !now) return; tick(); ask(x, now); setText('') }
  const x = last && chat.at(-1)?.t === last.t ? last.x : null
  const act = (a: Action) => {
    tick()
    runAction(a)
    if (a.do === 'open' || !last) return
    setUsed(last.t)
    const t = Date.now()
    coachSay({ t, by: 'you', text: a.t }, { t: t + 1, by: 'coach', text: a.do === 'phase' ? (a.kind === 'normal' ? 'Die Phase ist beendet. Den Plan habe ich neu gerechnet, er beginnt vorsichtig.' : 'Ist eingestellt. Ich plane jetzt so, dass du in Ruhe gesund werden kannst.') : 'Erledigt, der Plan ist angepasst.', topic: 'week' })
  }
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto" data-coach-scroll>
        <div className="mx-auto max-w-xl space-y-3 px-3 py-4 md:max-w-3xl" aria-live="polite">
          {!chat.length && (
            <div className="flex items-start gap-3">
              {lumo && <div className="shrink-0"><LumoFace mood="happy" size={64} outfit={look.outfit} extra={look.extra} spot="chat" /></div>}
              <div className="min-w-0 pt-1 text-[15px] leading-relaxed"><p>Frag mich alles zu deinem Training, deiner Erholung und deinem Schlaf. Du kannst auch nachhaken, mir widersprechen oder den Plan ändern lassen.</p><p className="mt-2 text-[13px] text-label">Alles wird auf deinem Handy gerechnet, nichts davon geht an eine KI im Internet.</p></div>
            </div>
          )}
          {chat.map((m, i) => {
            const d = new Date(m.t).toLocaleDateString('sv')
            const first = i === 0 || new Date(chat[i - 1].t).toLocaleDateString('sv') !== d
            return (
              <div key={`${m.t}${m.by}`}>
                {first && <p className="mb-3 text-center text-[12px] text-label">{d === today ? 'Heute' : new Date(m.t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>}
                <Bubble you={m.by === 'you'} data={m.data}>{nb(m.text)}</Bubble>
              </div>
            )
          })}
          {x?.actions && used !== last?.t && <div className="flex flex-wrap gap-2">{x.actions.map((a) => <button key={a.t} type="button" onClick={() => act(a)} className={`${btn} border-text!`}>{a.t}</button>)}</div>}
          {now && <Starters list={x && used !== last?.t ? x.next : chat.length ? STARTERS.slice(clock.getHours() < 12 ? 0 : 1, 4) : STARTERS} onPick={send} />}
          {!now && <p className="text-sm text-label">Ich lade noch deine Daten.</p>}
          <div ref={end} />
        </div>
      </div>
      <form className="pb-safe shrink-0 border-t border-line bg-bg" onSubmit={(e) => (e.preventDefault(), send(text))}>
        <div className="mx-auto flex max-w-xl items-center gap-2 px-3 py-2 md:max-w-3xl">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} enterKeyHint="send" autoComplete="off" placeholder="Schreib deinem Coach" aria-label="Nachricht an den Coach" className="min-h-12 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-[16px]" />
          <button type="submit" disabled={!text.trim() || !now} aria-label="Senden" className="grid size-12 shrink-0 place-items-center rounded-lg bg-text text-bg disabled:opacity-40"><ArrowUp size={20} /></button>
        </div>
      </form>
    </>
  )
}

function Bubble({ you, data, children }: { you: boolean; data?: string[]; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  if (you) return <div className="ml-auto w-fit max-w-[85%] rounded-lg bg-line px-3 py-2 text-[15px] leading-relaxed">{children}</div>
  return (
    <div className="max-w-[94%]">
      <div className="text-[15px] leading-relaxed">{children}</div>
      {!!data?.length && <div className="-ml-3.5 flex"><InfoButton of="Datengrundlage dieser Antwort" open={open} id={id} onClick={() => setOpen(!open)} className="mt-0! mb-0!" /></div>}
      {open && <InfoPanel id={id}>{[...new Set(data)].map((x) => <p key={x}>{nb(x)}</p>)}</InfoPanel>}
    </div>
  )
}

/* ------------------------------------ Gelernt ------------------------------------ */

const dm = (d: string) => `${+d.slice(8)}.${+d.slice(5, 7)}.${d.slice(0, 4)}`
function Learned({ now }: { now: CoachNow | null }) {
  const s = useCoachStore()
  const [sure, setSure] = useState(false)
  const live = s.insights.filter((x) => !s.banned.includes(x.id)), cur = live.filter((x) => !x.old), old = live.filter((x) => x.old)
  const gone = s.insights.filter((x) => s.banned.includes(x.id))
  const notes = Object.values(s.notes).filter((n) => !n.skip).sort((a, b) => b.t - a.t)
  const nameOf = (id: string) => now?.data?.activities.find((a) => a.id === id)?.name || 'Einheit'
  return (
    <>
      <Card title="Das habe ich über dich gelernt" info={<p>Eine Erkenntnis steht hier erst, wenn genug deiner eigenen Tage oder Einheiten dafür sprechen. Jeden Tag mit neuen Daten wird sie neu geprüft. Löschst du eine, benutze ich sie auch beim Planen nicht mehr.</p>}>
        {cur.length ? (
          <ul className="-mt-1 divide-y divide-line">
            {cur.map((x) => (
              <li key={x.id} className="flex items-start gap-1 py-3">
                <div className="min-w-0 flex-1"><p className="text-[15px] leading-relaxed">{nb(x.t)}</p><p className="mt-1 text-[12px] leading-snug text-label">{nb(x.base)}. Seit {dm(x.since)}, geprüft am {dm(x.checked)}.</p></div>
                <button type="button" onClick={() => (tick(), s.ban(x.id))} aria-label="Erkenntnis löschen" className="grid size-11 shrink-0 place-items-center rounded-full text-label active:bg-line"><Trash2 size={17} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="text-[15px] leading-relaxed">Noch hat sich nichts klar genug gezeigt. Mit mehr Trainingstagen und deinen Rückmeldungen nach den Einheiten wird das besser.</p>}
        {old.length > 0 && <p className="border-t border-line pt-3 text-[13px] leading-snug text-label">Hält den neuen Daten nicht mehr stand: {old.map((x) => x.t).join(' ')}</p>}
      </Card>
      {gone.length > 0 && (
        <Card title="Gelöschte Erkenntnisse">
          <ul className="-mt-1 divide-y divide-line">{gone.map((x) => <li key={x.id} className="flex items-center gap-2 py-2"><p className="min-w-0 flex-1 text-[13px] leading-snug text-label">{x.t}</p><button type="button" onClick={() => (tick(), s.allow(x.id))} className={`shrink-0 ${btn}`}>Zurückholen</button></li>)}</ul>
        </Card>
      )}
      {notes.length > 0 && (
        <Card title="Deine Rückmeldungen">
          <p className="text-[14px] leading-relaxed">Du hast {notes.length === 1 ? 'eine Einheit' : `${notes.length} Einheiten`} bewertet.</p>
          <ul className="mt-1 divide-y divide-line">{notes.slice(0, 5).map((n) => <li key={n.id} className="flex items-center gap-2"><p className="min-w-0 flex-1 truncate text-[13px]">{nameOf(n.id)} <span className="text-label">{dm(n.day)}</span></p><button type="button" onClick={() => (tick(), s.dropNote(n.id))} aria-label="Rückmeldung löschen" className="grid size-11 shrink-0 place-items-center rounded-full text-label active:bg-line"><Trash2 size={17} /></button></li>)}</ul>
        </Card>
      )}
      <Card title="Was ich mir merke">
        <p className="text-[14px] leading-relaxed">Gespräch, Rückmeldungen, Planänderungen und Erkenntnisse liegen nur auf diesem Handy und in deinem Backup.</p>
        <label className="mt-2 flex min-h-12 items-center justify-between gap-3 text-[14px]">
          Gespräch nach dem Schließen behalten
          <input type="checkbox" checked={s.keepChat} onChange={(e) => (tick(), s.setKeepChat(e.target.checked))} className="size-6 accent-[var(--color-rec-green)]" />
        </label>
        <div className="mt-2 grid gap-2">
          <button type="button" disabled={!s.chat.length} onClick={() => (tick(), s.clearChat())} className={`${btn} disabled:opacity-40`}>Gespräch löschen</button>
          <button type="button" onClick={() => (tick(), sure ? (s.forget(), setSure(false)) : setSure(true))} className={btn} style={sure ? { borderColor: colors.danger, color: colors.danger } : undefined}>{sure ? 'Wirklich alles löschen? Noch einmal tippen' : 'Alles vergessen'}</button>
        </div>
      </Card>
    </>
  )
}
