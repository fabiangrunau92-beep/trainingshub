// oxlint-disable react/only-export-components -- Gespräch und seine Starter gehören zusammen
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUp, ChevronLeft } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { isoDay } from '../api/intervals'
import { InfoButton, InfoPanel } from '../components/Info'
import { LumoFace } from '../components/lumo/LumoFace'
import { useLumoLook } from '../components/lumo/useLook'
import { useBack } from '../lib/back'
import { useClockNow, useToday } from '../lib/clock'
import { tick } from '../lib/haptics'
import { onOpenUi } from '../native/bus'
import { useCoachStore } from '../store/coachStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { easeOutExpo } from '../theme/tokens'
import { nb } from '../utils/nb'
import { PAUSE, typed, typeMs } from './typing'
import { useCoachNow, type CoachNow } from './coachNow'
import { reply, STARTERS, type Action } from './dialog'
import { runAction } from './useCoachEngine'

const btn = 'min-h-11 rounded-md border border-line px-3 text-[13px] font-semibold active:bg-line/60'

/** Das Gespräch mit dem Coach als ganze Seite; Einschätzung und Woche stehen im Reiter Coach */
export function CoachPage() {
  const view = useUi((s) => s.coach)
  const open = useUi((s) => s.openCoach)
  const now = useCoachNow((s) => s.now)
  useBack(view, () => open(null))
  useEffect(() => onOpenUi('coach', () => open('today')), [open])
  return (
    <AnimatePresence>
      {view && (
        <motion.div className="fixed inset-0 z-40 flex flex-col bg-bg" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.35, ease: easeOutExpo }} role="dialog" aria-modal="true" aria-label="Coach" data-noswipe>
          <header className="pt-safe shrink-0 border-b border-line bg-bg">
            <div className="mx-auto flex h-14 max-w-xl items-center px-2 md:max-w-3xl">
              <button type="button" onClick={() => open(null)} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Zurück"><ChevronLeft size={22} /></button>
              <h1 className="flex-1 text-center text-base font-semibold">Gespräch mit dem Coach</h1>
              <span className="w-11" />
            </div>
          </header>
          <Chat now={now} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Starters({ list, onPick }: { list: string[]; onPick: (q: string) => void }) {
  return <div className="flex flex-wrap gap-2">{list.map((q) => <button key={q} type="button" onClick={() => (tick(), onPick(q))} className="min-h-11 rounded-full border border-line px-3.5 py-1.5 text-left text-[13px] leading-tight active:bg-line/60">{q}</button>)}</div>
}

/* ------------------------------------ Gespräch ------------------------------------ */

const YES = /^(ja|jo|jep|gerne?|genau|klar|ok(ay)?|mach das|passt)( (bitte|gerne?|mach das|klar))?[.! ]*$/i
type Extra = { next: string[]; actions?: Action[] }
/** Knöpfe der letzten Antwort; nur für die offene Sitzung, im Speicher steht allein der Text */
let last: { t: number; x: Extra } | null = null
export function ask(q: string, now: CoachNow) {
  const s = useCoachStore.getState()
  const r = reply(q, { ...now, planned: s.planned, chat: s.chat, memos: s.memos, edits: s.edits })
  const t = Date.now()
  if (r.memo) s.memo({ t, ...r.memo })
  if (r.forget != null) s.dropMemo(r.forget)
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
  // letzte Antwort schreibt sich Wort für Wort; ältere und wieder geöffnete stehen sofort da
  const tail = chat.at(-1)
  const calm = useSettings((s) => s.reduceMotion)
  const still = useReducedMotion()
  const [done, setDone] = useState(() => (tail && Date.now() - tail.t > typeMs(tail.text) ? tail.t : 0))
  const typing = !calm && !still && tail?.by === 'coach' && done !== tail.t
  const today = isoDay(useToday())
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [chat.length])
  const x = last && chat.at(-1)?.t === last.t ? last.x : null
  const act = (a: Action) => {
    tick()
    runAction(a)
    if (a.do === 'open' || !last) return
    setUsed(last.t)
    const t = Date.now()
    coachSay({ t, by: 'you', text: a.t }, { t: t + 1, by: 'coach', text: a.do === 'phase' ? (a.kind === 'normal' ? 'Die Phase ist beendet. Den Plan habe ich neu gerechnet, er beginnt vorsichtig.' : 'Ist eingestellt. Ich plane jetzt so, dass du in Ruhe gesund werden kannst.') : 'Erledigt, der Plan ist angepasst.', topic: 'week' })
  }
  const send = (q: string) => {
    const m = q.trim()
    if (!m || !now) return
    // „Ja“ auf eine Rückfrage mit Knopf tut dasselbe wie der Knopf
    const offer = used !== last?.t && YES.test(m) ? x?.actions?.find((a) => a.t.startsWith('Ja')) : undefined
    setText('')
    if (offer) return act(offer)
    tick()
    ask(m, now)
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
                <Bubble you={m.by === 'you'} data={m.data} typing={typing && m === tail}>{typing && m === tail ? <Typed t={m.t} text={nb(m.text)} onDone={setDone} /> : nb(m.text)}</Bubble>
              </div>
            )
          })}
          <div className={`space-y-3 transition-opacity duration-300 ${typing ? 'opacity-0' : ''}`} inert={typing}>
          {x?.actions && used !== last?.t && <div className="flex flex-wrap gap-2">{x.actions.map((a) => <button key={a.t} type="button" onClick={() => act(a)} className={`${btn} border-text!`}>{a.t}</button>)}</div>}
          {now && <Starters list={x && used !== last?.t ? x.next : chat.length ? STARTERS.slice(clock.getHours() < 12 ? 0 : 1, 4) : STARTERS} onPick={send} />}
          </div>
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

/** Der ganze Text liegt schon unsichtbar da: nichts springt, und Vorlesehilfen lesen ihn in einem Stück. Tippen zeigt ihn sofort. */
function Typed({ t, text, onDone }: { t: number; text: string; onDone: (t: number) => void }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let id = 0
    const step = () => {
      const gone = Date.now() - t
      if (gone >= typeMs(text) || gone < -1000) return onDone(t)
      setN(typed(text, gone))
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [t, text, onDone])
  return (
    <div className="relative" data-typing onClick={() => onDone(t)}>
      {!n && <span aria-hidden="true" className="absolute top-0 left-0 flex h-[1.6em] items-center gap-1">{[0, 1, 2].map((i) => <span key={i} className="type-dot size-1.5 rounded-full bg-label" style={{ animationDelay: `${i * (PAUSE / 4)}ms` }} />)}</span>}
      {text.slice(0, n)}<span className="opacity-0">{text.slice(n)}</span>
    </div>
  )
}

function Bubble({ you, data, typing, children }: { you: boolean; data?: string[]; typing?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  if (you) return <div className="ml-auto w-fit max-w-[85%] rounded-lg bg-line px-3 py-2 text-[15px] leading-relaxed">{children}</div>
  return (
    <div className="max-w-[94%]">
      <div className="text-[15px] leading-relaxed">{children}</div>
      {!!data?.length && <div className={`-ml-3.5 flex ${typing ? 'invisible' : ''}`}><InfoButton of="Datengrundlage dieser Antwort" open={open} id={id} onClick={() => setOpen(!open)} className="mt-0! mb-0!" /></div>}
      {open && <InfoPanel id={id}>{[...new Set(data)].map((x) => <p key={x}>{nb(x)}</p>)}</InfoPanel>}
    </div>
  )
}

