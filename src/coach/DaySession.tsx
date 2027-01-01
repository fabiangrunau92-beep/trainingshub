import { Bike, CalendarPlus, Check, ChevronDown, Dumbbell, Footprints, type LucideIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { postWorkout } from '../api/intervals'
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
import { riskText, weekday, whyDay } from './voice'
import { levelOf, windowOf, type Level, type PlanDay } from './weekPlan'

export const LEVELS: { v: Level; t: string; d: string; c: string }[] = [
  { v: 'easy', t: 'Locker', d: 'Du kannst dabei in ganzen Sätzen reden.', c: colors.recGreen },
  { v: 'mid', t: 'Zügig', d: 'Reden geht nur noch in kurzen Sätzen.', c: colors.recYellow },
  { v: 'hard', t: 'Hart', d: 'Nach einigen Minuten brauchst du eine Pause.', c: colors.recRed },
]
export const SPORT: Record<'run' | 'ride' | 'strength', { t: string; I: LucideIcon; c: string }> = {
  run: { t: 'Laufen', I: Footprints, c: colors.strain2 },
  ride: { t: 'Radfahren', I: Bike, c: colors.strain },
  strength: { t: 'Kraft', I: Dumbbell, c: colors.violet },
}
export const btn = 'min-h-11 rounded-md border border-line px-3 text-[13px] font-semibold active:bg-line/60'
const km = (v: number) => fmtLimit(v, 'km')

/** drei Balken wie beim Empfang: einer = locker, drei = hart */
export function Bars({ l }: { l: Level }) {
  const i = LEVELS.findIndex((x) => x.v === l)
  return (
    <span className="flex items-end gap-[3px]" role="img" aria-label={LEVELS[i].t}>
      {[7, 11, 15].map((h, k) => <span key={h} className="w-1 rounded-[1px]" style={{ height: h, background: k <= i ? LEVELS[i].c : colors.line }} />)}
    </span>
  )
}

/** Ein Tag: Dauer, Obergrenze, Intensität zum Wählen und alles, was man daran ändern kann */
export function Session({ d, now }: { d: PlanDay; now: CoachNow }) {
  const undo = useCoachStore((s) => s.undo)
  const edited = useCoachStore((s) => s.edits.some((e) => e.day === d.date || e.to === d.date))
  const [moving, setMoving] = useState(false)
  const act = (a: Extract<Action, { do: 'edit' }>['a'], to?: string) => (tick(), setMoving(false), runAction({ t: '', do: 'edit', day: d.date, a, to }))
  const rest = d.kind === 'rest', win = windowOf(d), lvl = levelOf(d.kind), weather = now.weather?.(d), risk = riskText(d)
  const endurance = d.sport === 'run' || d.sport === 'ride'
  return (
    <div className="space-y-3">
      <p className="text-[14px] leading-relaxed">{nb(whyDay(d, now.w))}{weather ? ` ${weather}` : ''}{win ? ` Zeit dafür ist von ${toClock(win[0])} bis ${toClock(win[1])} Uhr.` : ''}</p>
      {!rest && !d.done && endurance && (
        <div>
          <p className="mb-1.5 flex items-center justify-between gap-2 text-[13px]"><span className="font-semibold">Wie intensiv, entscheidest du</span>{d.advice && <span className="text-label">Mein Rat: {LEVELS.find((x) => x.v === d.advice)!.t}</span>}</p>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Intensität">
            {LEVELS.map((x) => {
              const on = lvl === x.v
              return (
                <button key={x.v} type="button" role="radio" aria-checked={on} data-level={x.v} onClick={() => act(x.v)} className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-md border text-[13px] font-semibold active:bg-line" style={{ borderColor: on ? x.c : colors.line, background: on ? alpha(x.c, 18) : undefined }}>
                  <Bars l={x.v} />{x.t}
                </button>
              )
            })}
          </div>
          <p className="mt-1.5 text-[13px] leading-snug text-label" role="status">{risk ?? LEVELS.find((x) => x.v === lvl)!.d}</p>
        </div>
      )}
      {d.maxKm != null && d.maxKm > 0 && !d.done && <RunCap d={d} />}
      {!rest && !d.done && endurance && <Detail d={d} now={now} />}
      {!rest && !d.done && (
        <div className="grid grid-cols-2 gap-2">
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

/** Genauer Ablauf: nur, wenn man ihn sehen will */
function Detail({ d, now }: { d: PlanDay; now: CoachNow }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const t = now.targets(d)
  const facts = ([['Puls', t.hr], ['Leistung', t.watt], ['Tempo', t.pace]] as const).filter(([, v]) => v)
  const notes = [...t.notes, ...(d.note && d.sport !== 'run' && !['limit', 'restrule', 'stop'].includes(d.why) ? [d.note] : [])]
  return (
    <div className="border-y border-line">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => (tick(), setOpen(!open))} className="flex min-h-12 w-full items-center gap-2 text-left text-[13.5px] font-semibold"><span className="min-w-0 flex-1">Vorschlag für den Ablauf</span><ChevronDown size={16} className={`shrink-0 text-label transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden /></button>
      {open && (
        <div id={id} className="info-in space-y-3 pb-3">
          {d.parts.length > 0 ? <ol className="space-y-1.5 text-[14px] leading-snug">{d.parts.map((x, i) => <li key={x} className="flex gap-2.5"><span className="num grid size-5 shrink-0 place-items-center rounded-full bg-line text-[12px]">{i + 1}</span><span>{nb(x)}</span></li>)}</ol> : <p className="text-[14px] leading-snug">Für Intervalle mit Aufwärmen und Ausklang ist die Zeit zu knapp. Lauf oder fahr dich erst locker warm.</p>}
          {facts.length > 0 && <dl className="space-y-1.5 text-[13px]">{facts.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-3"><dt className="text-label">{k}</dt><dd className="ml-auto text-right font-semibold">{v}</dd></div>)}</dl>}
          {notes.map((n) => <p key={n} className="text-[12px] leading-snug text-label">{nb(n)}</p>)}
          {d.steps && <ToCalendar key={`${d.title}${d.minutes}`} d={d} why={whyDay(d, now.w)} />}
        </div>
      )}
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
    <button type="button" onClick={go} disabled={step === 'busy' || step === 'done'} className={`flex w-full items-center justify-center gap-2 ${btn} ${step === 'confirm' ? 'bg-line' : ''}`}>
      {step === 'done' ? <Check size={16} aria-hidden /> : <CalendarPlus size={16} aria-hidden />}
      {step === 'idle' ? 'In den Intervals-Kalender' : step === 'confirm' ? 'Zum Bestätigen noch einmal tippen' : step === 'busy' ? 'Wird eingetragen …' : 'Eingetragen'}
    </button>
  )
}
