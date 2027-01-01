import { go } from '../../lib/go'
import { Check, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { success, tick } from '../../lib/haptics'
import { isoDay } from '../../api/intervals'
import { useFeelLog } from '../../store/feelStore'
import { EVENINGS, eveningOf, useJournal } from '../../store/journalStore'
import { useToday } from '../../lib/clock'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { alpha, colors } from '../../theme/tokens'
import { BODY, PAIN_ON, spotName, topicOf, TOPICS, type Ask, type PainOn, type TopicId } from '../../utils/feelAsk'
import { FEELS, FEEL_T, type FeelId, type Tap } from '../../utils/feelModel'
import { localDay } from '../../utils/shifts'
import { Card } from '../Card'
import { LumoFace } from '../lumo/LumoFace'
import { useLumoLook } from '../lumo/useLook'
import { EveningAsk, EveningDone, EveningForm, EVENING_Q, useEveningOpen } from './Evening'
import { FollowUp } from './Learned'
import { FEEL_COLOR, FEEL_FILL, LEVEL_FILL } from './look'
import { saveTap, useFeelNow, type FeelNow } from './useFeel'

const clock = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

/** Sechs Knöpfe: So fühle ich mich gerade */
export function FeelButtons({ on, pick }: { on?: FeelId | null; pick: (k: FeelId) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="So fühle ich mich gerade">
      {FEELS.map((f) => (
        <button
          key={f.id}
          type="button"
          data-feel-pick={f.id}
          aria-pressed={on === f.id}
          onClick={() => (pick(f.id), success())}
          className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-md border px-1 py-1.5 text-[13px] leading-tight font-semibold active:bg-line"
          style={{ borderColor: on === f.id ? FEEL_FILL[f.id] : colors.line, background: on === f.id ? alpha(FEEL_FILL[f.id], 20) : undefined }}
        >
          <span className="h-1 w-6 rounded-full" style={{ background: FEEL_FILL[f.id] }} aria-hidden />
          {f.t}
        </button>
      ))}
    </div>
  )
}

/** Eine Eingabe mit Uhrzeit, einzeln löschbar; gelöschte zählen nirgends mehr mit */
export function TapRow({ p }: { p: Tap }) {
  const remove = useFeelLog((s) => s.remove)
  return (
    <li className="flex min-h-11 items-center gap-2.5 text-[13.5px]">
      <span {...go('feel')} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5">
        <span className="num shrink-0 text-label">{clock(p.t)}</span>
        <span className="font-semibold" style={{ color: FEEL_COLOR[p.k] }}>{FEEL_T[p.k]}</span>
      </span>
      <button type="button" aria-label={`${FEEL_T[p.k]} um ${clock(p.t)} löschen`} onClick={() => (tick(), remove(p.t))} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center text-label"><Trash2 size={15} /></button>
    </li>
  )
}

/** so lange bleibt die Bestätigung stehen, danach sind die Knöpfe wieder frei */
const SHOWN_MS = 2500
const HOME_ROWS = 3

/** Anlass der Frage: kurz und passend zur Zeit, nie drängend */
const askNow = (n: FeelNow) => (n.today.length ? 'Hat sich seitdem etwas geändert?' : new Date(n.now).getHours() < 11 ? 'Wie bist du in den Tag gekommen?' : 'Wie fühlst du dich gerade?')

/** Der Coach fragt, du tippst. Auf Heute kurz, im Reiter Coach mit Nachfrage und allen Themen */
export function FeelCard({ home = false }: { home?: boolean }) {
  const n = useFeelNow()
  const openFeel = useUi((s) => s.openFeel)
  const lumo = useSettings((s) => s.lumo)
  const look = useLumoLook('home')
  const [saved, setSaved] = useState<{ k: FeelId; t: number } | null>(null)
  const [more, setMore] = useState(false)
  const evening = useEveningOpen()
  const [told, setTold] = useState<'done' | 'edit' | null>(null)
  const day = isoDay(useToday())
  useEffect(() => setTold(null), [day])
  useEffect(() => {
    if (!saved) return
    const id = setTimeout(() => setSaved(null), SHOWN_MS)
    return () => clearTimeout(id)
  }, [saved])
  if (!n) return null
  const open = () => (tick(), openFeel())
  const pick = (k: FeelId) => (saveTap(k, n), setSaved({ k, t: Date.now() }))
  const last = n.today.at(-1)
  return (
    <div data-feel>
      <Card>
        <div className="mb-3 flex min-h-11 items-center gap-3">
          {lumo && <span className="shrink-0"><LumoFace mood="happy" size={40} outfit={look.outfit} extra={look.extra} spot="ask" /></span>}
          <div className="min-w-0 flex-1" role="status">
            {saved ? <p className="flex items-center gap-1.5 text-[15px] font-semibold"><Check size={17} className="shrink-0" color={colors.recGreen} aria-hidden />{FEEL_T[saved.k]}, um {clock(saved.t)} gespeichert</p> : <h2 className="text-[16px] leading-snug font-bold">{askNow(n)}</h2>}
          </div>
        </div>
        <FeelButtons on={saved?.k} pick={pick} />
        {last?.k === 'exhausted' ? <p className="mt-3 text-[14px] leading-snug">Danke, dass du es sagst. Ich plane heute deshalb nichts Hartes.</p> : n.tap && n.tips[0] && <p className="mt-3 text-[14px] leading-snug">{n.tips[0].t}</p>}
        {n.today.length > 0 && (
          <ul className="mt-2 divide-y divide-line border-t border-line pt-1" data-feel-log aria-label="Heute eingetragen">{n.today.slice(-HOME_ROWS).reverse().map((p) => <TapRow key={p.t} p={p} />)}</ul>
        )}
        {evening || told === 'edit' ? <EveningAsk done={() => setTold('done')} /> : told === 'done' && <EveningDone change={() => setTold('edit')} />}
        {home ? n.ask && !evening && (
          <button type="button" data-feel-open onClick={open} className="mt-2 flex min-h-11 w-full items-center gap-2 border-t border-line pt-2 text-left text-[13.5px] font-semibold">
            <span className="min-w-0 flex-1">{n.ask.q}</span>
            <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
          </button>
        ) : (
          <>
            {evening ? null : n.b.advice.pending ? <FollowUp b={n.b} /> : n.ask && <AskRow ask={n.ask} />}
            <button type="button" data-feel-more aria-expanded={more} onClick={() => (tick(), setMore(!more))} className="mt-2 flex min-h-11 w-full items-center gap-2 border-t border-line pt-2 text-left text-[13.5px] font-semibold">
              <span className="min-w-0 flex-1">Schmerzen, Stress oder etwas anderes?</span>
              <ChevronRight size={16} className={`shrink-0 text-label transition-transform ${more ? 'rotate-90' : ''}`} aria-hidden />
            </button>
            {more && <TopicList />}
          </>
        )}
      </Card>
    </div>
  )
}

/* ---------------------------- Fragen ---------------------------- */

/** Figur von vorn und hinten mit antippbaren Stellen */
function BodyMap({ pick }: { pick: (id: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2" data-body>
      {(['front', 'back'] as const).map((v) => (
        <div key={v} className="min-w-0">
          <p className="mb-1 text-center text-[12px] text-label">{v === 'front' ? 'Vorn' : 'Hinten'}</p>
          <div className="relative mx-auto aspect-[1/2] w-full max-w-[11rem]">
            <svg viewBox="0 0 100 200" className="absolute inset-0 h-full w-full" fill="none" stroke={colors.line} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="50" cy="14" r="11" fill={colors.line} stroke="none" />
              <path d="M50 25v10" strokeWidth="9" />
              <path d="M32 40h36l-4 34 3 22H33l3-22Z" fill={colors.line} strokeWidth="12" />
              <path d="M28 42 18 72l-3 30M72 42l10 30 3 30" strokeWidth="10" />
              <path d="M39 104l-1 42v42M61 104l1 42v42" strokeWidth="15" />
              <path d="M37 191h-5M63 191h5" strokeWidth="11" />
            </svg>
            {BODY[v].map((p) => (
              <button key={p.id} type="button" data-spot={p.id} aria-label={spotName(p.id)} onClick={() => (tick(), pick(p.id))} className="absolute grid aspect-square w-[24%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                <span className="h-3.5 w-3.5 rounded-full border-2" style={{ borderColor: colors.card, background: 'var(--g-red)' }} />
              </button>
            ))}
          </div>
          <div className="mx-auto mt-0.5 flex max-w-[11rem] justify-between text-[12px] text-label" aria-hidden>
            <span>{v === 'front' ? 'rechts' : 'links'}</span>
            <span>{v === 'front' ? 'links' : 'rechts'}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Vier Antworten; bei Schmerzen danach Stelle und Anlass */
export function AnswerForm({ id, at, done }: { id: TopicId; at?: string; done: () => void }) {
  const answer = useFeelLog((s) => s.answer)
  const [v, setV] = useState<number | null>(null)
  const [spot, setSpot] = useState<string | null>(at ?? null)
  const save = (x: number, on?: PainOn) => {
    answer({ t: Date.now(), q: id, v: x, ...(id === 'pain' && x && spot ? { at: spot } : {}), ...(on ? { on } : {}) })
    success()
    done()
  }
  const btn = 'min-h-11 rounded-md border border-line px-2 py-1.5 text-[13px] leading-tight font-semibold active:bg-line'
  if (v != null && !spot)
    return (
      <div>
        <p className="mb-2 text-[13.5px] font-semibold">Wo tut es weh?</p>
        <BodyMap pick={setSpot} />
      </div>
    )
  if (v != null)
    return (
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-[13.5px] font-semibold">{spotName(spot!)}: Wobei tut es weh?</p>
          <button type="button" onClick={() => setSpot(null)} className="min-h-11 shrink-0 px-1 text-[12px] text-label underline">Andere Stelle</button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PAIN_ON.map((o) => <button key={o.id} type="button" onClick={() => save(v, o.id)} className={btn}>{o.t}</button>)}
          <button type="button" onClick={() => save(v)} className={`${btn} text-label`}>Weiß nicht</button>
        </div>
      </div>
    )
  return (
    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={topicOf(id).q}>
      {topicOf(id).o.map((t, i) => (
        <button key={t} type="button" data-answer={i} onClick={() => (id === 'pain' && i ? (tick(), setV(i)) : save(i))} className={`${btn} flex items-center justify-center gap-2`}>
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: LEVEL_FILL[i] }} aria-hidden />
          {t}
        </button>
      ))}
    </div>
  )
}

/** Eine passende Nachfrage mit Grund; überspringen geht immer */
function AskRow({ ask }: { ask: Ask }) {
  const skip = useFeelLog((s) => s.skip)
  return (
    <div data-ask={ask.id} className="mt-3 border-t border-line pt-3">
      <div className="flex items-start gap-2"><p className="min-w-0 flex-1 text-[15px] leading-snug font-semibold">{ask.q}</p><button type="button" onClick={() => (tick(), skip(ask.id))} className="-my-2 min-h-11 shrink-0 px-1 text-[12px] text-label underline">Überspringen</button></div>
      <p className="mt-0.5 mb-3 text-[13px] leading-snug text-label">{ask.why}</p>
      <AnswerForm key={ask.id} id={ask.id} at={ask.at} done={() => {}} />
    </div>
  )
}

/** Alle Themen; je Zeile steht die Antwort von heute */
function TopicList() {
  const answers = useFeelLog((s) => s.answers)
  const [open, setOpen] = useState<TopicId | null>(null)
  const today = localDay(useToday().getTime())
  const night = useJournal((s) => eveningOf(s.entries[today]))
  const [late, setLate] = useState(false)
  return (
      <ul className="info-in divide-y divide-line">
        <li>
          <button type="button" data-topic="evening" aria-expanded={late} onClick={() => (tick(), setLate(!late))} className="flex min-h-12 w-full items-center gap-2.5 py-1.5 text-left">
            <span className="min-w-0 flex-1 text-[14px] font-semibold">Alkohol, spätes Essen</span>
            {night != null && <span className="text-right text-[13px] text-label">{EVENINGS[night].t}</span>}
            {late ? <X size={16} className="shrink-0 text-label" aria-hidden /> : night != null ? <Pencil size={14} className="shrink-0 text-label" aria-hidden /> : <Plus size={16} className="shrink-0 text-label" aria-hidden />}
          </button>
          {late && <div className="pb-3"><p className="mb-2 text-[13.5px] text-label">{EVENING_Q}</p><EveningForm done={() => setLate(false)} /></div>}
        </li>
        {TOPICS.map((x) => {
          const a = answers.findLast((q) => q.q === x.id && localDay(q.t) === today)
          const on = open === x.id
          return (
            <li key={x.id}>
              <button type="button" data-topic={x.id} aria-expanded={on} onClick={() => (tick(), setOpen(on ? null : x.id))} className="flex min-h-12 w-full items-center gap-2.5 py-1.5 text-left">
                <span className="min-w-0 flex-1 text-[14px] font-semibold">{x.t}</span>
                {a && <span className="flex min-w-0 items-center gap-1.5 text-right text-[13px] text-label"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: LEVEL_FILL[a.v] }} aria-hidden />{a.at ? `${spotName(a.at)}, ${x.o[a.v].toLowerCase()}` : x.o[a.v]}</span>}
                {on ? <X size={16} className="shrink-0 text-label" aria-hidden /> : a ? <Pencil size={14} className="shrink-0 text-label" aria-hidden /> : <Plus size={16} className="shrink-0 text-label" aria-hidden />}
              </button>
              {on && (
                <div className="pb-3">
                  <p className="mb-2 text-[13.5px] text-label">{x.q}</p>
                  <AnswerForm id={x.id} done={() => setOpen(null)} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
  )
}
