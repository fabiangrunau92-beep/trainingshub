import { Activity, Bike, CalendarPlus, Check, ChevronDown, Dumbbell, Footprints, Play, type LucideIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { postWorkout } from '../api/intervals'
import { useStabPage } from '../components/extras/stabSpec'
import { InfoButton, InfoPanel } from '../components/Info'
import { tick } from '../lib/haptics'
import { useCoachStore } from '../store/coachStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { fmtLimit } from '../utils/limits'
import { nb } from '../utils/nb'
import { toClock } from '../utils/sleepPlan'
import type { CoachNow } from './coachNow'
import type { Action } from './dialog'
import { runAction } from './useCoachEngine'
import { variants, type Workout } from './sessions'
import { weekday, whyDay } from './voice'
import { windowOf, type Level, type PlanDay } from './weekPlan'

export const LEVELS: { v: Level; t: string; c: string }[] = [
  { v: 'easy', t: 'Locker', c: colors.recGreen },
  { v: 'mid', t: 'Zügig', c: colors.recYellow },
  { v: 'hard', t: 'Hart', c: colors.recRed },
]
export const SPORT: Record<'run' | 'ride' | 'strength' | 'other', { t: string; I: LucideIcon; c: string }> = {
  run: { t: 'Laufen', I: Footprints, c: colors.strain2 },
  ride: { t: 'Radfahren', I: Bike, c: colors.strain },
  strength: { t: 'Kraft', I: Dumbbell, c: colors.violet },
  other: { t: 'Bewegung', I: Activity, c: colors.recGreen },
}
export const btn = 'min-h-11 rounded-md border border-line px-3 text-[13px] font-semibold active:bg-line/60'
const km = (v: number) => fmtLimit(v, 'km')

/** drei Balken wie beim Empfang: einer = locker, drei = hart */
export function Bars({ l }: { l: Level }) {
  const i = LEVELS.findIndex((x) => x.v === l)
  return (
    <span className="flex items-end gap-[3px]" role="img" aria-label={LEVELS[i].t}>
      {[7, 11, 15].map((h, k) => <span key={h} className="w-1 rounded-[1px]" style={{ height: h, background: k <= i ? LEVELS[i].c : alpha(colors.label, 32) }} />)}
    </span>
  )
}

/** Ein Tag: warum so geplant, Obergrenze, Ablauf; Änderungen erst auf Wunsch */
export function Session({ d, now }: { d: PlanDay; now: CoachNow }) {
  const undo = useCoachStore((s) => s.undo)
  const edited = useCoachStore((s) => s.edits.some((e) => e.day === d.date || e.to === d.date))
  const [moving, setMoving] = useState(false)
  const [change, setChange] = useState(false)
  const act = (a: Extract<Action, { do: 'edit' }>['a'], to?: string) => (tick(), setMoving(false), runAction({ t: '', do: 'edit', day: d.date, a, to }))
  const rest = d.kind === 'rest', win = windowOf(d), weather = now.weather?.(d)
  return (
    <div className="space-y-3">
      <p className="text-[14px] leading-normal">{nb(whyDay(d, now.w))}{weather ? ` ${weather}` : ''}{win ? ` Zeit dafür ist von ${toClock(win[0])} bis ${toClock(win[1])} Uhr.` : ''}</p>
      {d.maxKm != null && d.maxKm > 0 && !d.done && <RunCap d={d} />}
      {!rest && !d.done && <Detail d={d} now={now} />}
      {!rest && !d.done && <button type="button" data-change aria-expanded={change} onClick={() => (tick(), setChange(!change), setMoving(false))} className={`flex w-full items-center justify-center gap-2 ${btn}`}>Passt mir nicht<ChevronDown size={16} className={`text-label transition-transform ${change ? 'rotate-180' : ''}`} aria-hidden /></button>}
      {change && !rest && !d.done && (
        <div className="info-in grid grid-cols-2 gap-2">
          <button type="button" onClick={() => act('short')} className={btn}>Kürzer</button>
          {d.swap ? <button type="button" onClick={() => act('sport')} className={btn}>{d.sport === 'run' ? 'Lieber Rad' : 'Lieber laufen'}</button> : null}
          <button type="button" aria-expanded={moving} onClick={() => (tick(), setMoving(!moving))} className={btn}>Verschieben</button>
          <button type="button" onClick={() => act('skip')} className={`${btn} ${d.swap ? '' : 'col-span-2'}`}>Lieber frei</button>
        </div>
      )}
      {moving && (
        <div className="info-in rounded-lg bg-line/40 p-2.5">
          <p className="mb-2 text-[13px]">Auf welchen Tag?</p>
          <div className="grid grid-cols-3 gap-2">{now.w.days.filter((x) => x.date !== d.date && !x.done && !['afternight', 'noroom', 'event', 'pre', 'restrule'].includes(x.why)).map((x) => <button key={x.date} type="button" onClick={() => act('move', x.date)} className={`${btn} px-1`}>{weekday(x.date).slice(0, 2)}, {+x.date.slice(8)}.{+x.date.slice(5, 7)}.</button>)}</div>
        </div>
      )}
      {edited && <button type="button" onClick={() => (tick(), undo(d.date))} className="min-h-11 w-full text-[13px] text-label underline underline-offset-4">Meine Änderung zurücknehmen</button>}
    </div>
  )
}

/** Obergrenze fürs Laufen an diesem Tag und woher sie kommt */
function RunCap({ d }: { d: PlanDay }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="rounded-lg border-l-4 bg-line/40 px-3 py-2.5" style={{ borderColor: SPORT.run.c }} data-runcap>
      <div className="flex items-center"><p className="text-[14px] leading-snug">Lauf höchstens <b className="num text-[17px]">{nb(km(d.maxKm!))}</b></p><InfoButton of="Obergrenze fürs Laufen" open={open} id={id} onClick={() => setOpen(!open)} /></div>
      {d.capWhy && <p className="text-[13px] leading-snug text-label">{nb(d.capWhy)}</p>}
      {open && <InfoPanel id={id}><p>Die Grenze wird jeden Tag neu aus deinen echten Läufen gerechnet: höchstens 10 % mehr als dein längster Lauf der letzten 30 Tage. Läufe darüber gingen in einer Studie mit 5.205 Läufern öfter mit Überlastungsverletzungen einher (Schuster Brandt Frandsen 2025).</p><p>Nach über 30 Tagen ohne Lauf beginnst du mit 2 km oder der Hälfte deines längsten Laufs der letzten 90 Tage und läufst nicht an zwei Tagen hintereinander. Dazu kommen Abschläge bei wenig Erholung, schnell gestiegener Last und Dienst. Das sind vorsichtige Faustregeln und kein sicherer Schutz.</p></InfoPanel>}
    </div>
  )
}

/** Ablauf als Bild: Breite = Dauer, Höhe und Farbe = Zone */
function Shape({ blocks, h }: { blocks: Workout['blocks']; h: number }) {
  const all = blocks.reduce((s, [m]) => s + m, 0), up = 100 / Math.max(3, ...blocks.map(([, z]) => z))
  let x = 0
  return (
    <svg viewBox={`0 0 ${all} 100`} preserveAspectRatio="none" className="block w-full" style={{ height: h }} data-shape aria-hidden>
      {blocks.map(([m, z], i) => { const at = x; x += m; return <rect key={i} x={at + 0.15} width={m - 0.3} y={100 - z * up} height={z * up} fill={z >= 4 ? colors.recRed : z >= 3 ? colors.recYellow : colors.recGreen} opacity={z < 2 ? 0.45 : 0.85} /> })}
    </svg>
  )
}

/** Das vorgeschlagene Workout: Name und Bild sofort, Schritte und andere Abläufe beim Antippen */
function Detail({ d, now }: { d: PlanDay; now: CoachNow }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const edit = useCoachStore((s) => s.edit)
  const list = d.parts.length > 1 || d.sport !== 'strength' ? variants(d.kind, d.sport, d.minutes) : []
  const mine = list.find((v) => v.w.title === d.title), more = mine ? list.filter((v) => v !== mine) : []
  const t = now.targets(d)
  const power = d.sport === 'strength' ? mine?.w : null
  const facts = ([['Puls', t.hr], ['Leistung', t.watt], ['Tempo', t.pace]] as const).filter(([, v]) => v)
  const notes = [...t.notes, ...(d.note && d.sport !== 'run' && !['limit', 'restrule', 'stop'].includes(d.why) ? [d.note] : [])]
  return (
    <div className="border-y border-line">
      <button type="button" data-workout aria-label={`Workout ${d.title}, Ablauf zeigen`} aria-expanded={open} aria-controls={id} onClick={() => (tick(), setOpen(!open))} className="flex min-h-12 w-full items-center gap-2 py-2.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[15px] leading-snug font-bold">{nb(d.title)}</span>{!!mine?.w.blocks.length && <span className="mt-2 block"><Shape blocks={mine.w.blocks} h={34} /></span>}</span><ChevronDown size={16} className={`shrink-0 text-label transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden /></button>
      {power?.moves && <button type="button" data-moves onClick={() => (tick(), useStabPage.getState().open({ title: d.title, date: d.date, focus: 'power', moves: power.moves, sets: power.sets }))} className={`mb-3 flex w-full items-center justify-center gap-2 ${btn}`}><Play size={15} aria-hidden />Übungen ansehen und starten</button>}
      {open && (
        <div id={id} className="info-in space-y-3 pb-3">
          {d.parts.length > 0 ? <ol className="space-y-1.5 text-[14px] leading-snug">{d.parts.map((x, i) => <li key={x} className="flex gap-2.5"><span className="num grid size-5 shrink-0 place-items-center rounded-full bg-line text-[12px]">{i + 1}</span><span>{nb(x)}</span></li>)}</ol> : <p className="text-[14px] leading-snug">Für Intervalle mit Aufwärmen und Ausklang ist die Zeit zu knapp. Lauf oder fahr dich erst locker warm.</p>}
          {facts.length > 0 && <dl className="space-y-1.5 text-[13px]">{facts.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-3"><dt className="text-label">{k}</dt><dd className="ml-auto text-right font-semibold">{v}</dd></div>)}</dl>}
          {notes.map((n) => <p key={n} className="text-[12px] leading-snug text-label">{nb(n)}</p>)}
          {more.length > 0 && (
            <div className="space-y-2">
              <p className="text-[13px] font-semibold">Andere Workouts, gleich lang und gleich hart</p>
              {more.map((v) => (
                <button key={v.id} type="button" data-variant={v.id} onClick={() => (tick(), edit({ day: d.date, a: 'form', at: Date.now(), form: v.id }))} className="block min-h-11 w-full rounded-md border border-line px-3 py-2.5 text-left active:bg-line/60">
                  <span className="block text-[13.5px] leading-snug font-semibold">{nb(v.w.title)}</span>
                  {v.w.blocks.length > 0 && <span className="mt-1.5 block"><Shape blocks={v.w.blocks} h={18} /></span>}
                </button>
              ))}
            </div>
          )}
          {d.steps && <ToCalendar key={`${d.title}${d.minutes}`} d={d} why={whyDay(d, now.w)} />}
        </div>
      )}
    </div>
  )
}

/** In den Kalender von Intervals, zweistufig bestätigt; Radeinheiten auf Wunsch als Workout für drinnen, das Intervals an Zwift weitergibt */
function ToCalendar({ d, why }: { d: PlanDay; why: string }) {
  const notify = useUi((s) => s.notify)
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy' | 'done'>('idle')
  const [zwift, setZwift] = useState(false)
  const [info, setInfo] = useState(false)
  const id = useId()
  const go = async (z: boolean) => {
    tick()
    if (step === 'idle' || z !== zwift) return (setZwift(z), setStep('confirm'))
    setStep('busy')
    try {
      const { apiKey, athleteId } = useSettings.getState()
      await postWorkout(apiKey, athleteId, { date: d.date, name: d.title, type: d.sport === 'run' ? 'Run' : 'Ride', description: `${why}\n\n${d.steps}`, movingSec: d.minutes * 60, indoor: z })
      setStep('done')
      notify(z ? 'In Intervals eingetragen, von dort geht es zu Zwift' : 'In Intervals eingetragen')
    } catch {
      setStep('idle')
      notify('Eintragen fehlgeschlagen')
    }
  }
  const one = (z: boolean, label: string) => {
    const on = zwift === z && step !== 'idle'
    return (
      <button type="button" onClick={() => go(z)} disabled={step === 'busy' || step === 'done'} className={`flex min-w-0 flex-1 items-center justify-center gap-2 ${btn} ${on && step === 'confirm' ? 'bg-line' : ''}`}>
        {on && step === 'done' ? <Check size={16} className="shrink-0" aria-hidden /> : <CalendarPlus size={16} className="shrink-0" aria-hidden />}
        {!on ? label : step === 'confirm' ? 'Zum Bestätigen noch einmal tippen' : step === 'busy' ? 'Wird eingetragen …' : 'Eingetragen'}
      </button>
    )
  }
  return (
    <div className="space-y-2">
      {d.sport === 'ride' && !(step === 'done' && !zwift) && (
        <div data-zwift>
          <div className="flex items-center">{one(true, 'Für Zwift eintragen')}<InfoButton of="Workouts in Zwift" open={info} id={id} onClick={() => setInfo(!info)} /></div>
          {info && <InfoPanel id={id} className="mt-2"><p>Die App trägt das Workout in Intervals ein. Ist dort dein Zwift-Konto verbunden (Intervals, Einstellungen, Zwift), schickt Intervals die nächsten sieben Tage an Zwift. Du findest es unter Workouts, Custom, „Intervals.icu“, das von heute auch auf der Startseite.</p><p>Die Watt richten sich nach deiner FTP. Sie sollte in Intervals und Zwift gleich sein.</p></InfoPanel>}
        </div>
      )}
      {!(step === 'done' && zwift) && <div className="flex">{one(false, 'In den Intervals-Kalender')}</div>}
    </div>
  )
}
