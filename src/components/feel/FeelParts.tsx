import { Check, ChevronRight, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { success, tick } from '../../lib/haptics'
import { useFeelLog } from '../../store/feelStore'
import { useUi } from '../../store/uiStore'
import { alpha, colors } from '../../theme/tokens'
import { BODY, PAIN_ON, spotName, topicOf, type Ask, type PainOn, type TopicId } from '../../utils/feelAsk'
import { FEELS, FEEL_T, FEEL_V, type FeelId } from '../../utils/feelModel'
import { Card } from '../Card'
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

/** Schätzung der App neben der letzten Eingabe. Ohne frische Eingabe fragt sie: Stimmt’s? */
function Guess({ n }: { n: FeelNow }) {
  const { e, tap } = n
  const why = e.parts.slice(0, 2).map((p) => p.t)
  const tile = 'min-w-0 rounded-md bg-line/50 px-3 py-2'
  if (tap) {
    const g = tap.g
    const near = g && FEEL_V[g] != null && FEEL_V[tap.k] != null && Math.abs(FEEL_V[g]! - FEEL_V[tap.k]!) <= 1
    return (
      <div className="grid grid-cols-2 gap-2">
        <div className={tile}>
          <p className="text-[12px] text-label">Du, {clock(tap.t)} Uhr</p>
          <p className="text-lg leading-tight font-bold" style={{ color: FEEL_COLOR[tap.k] }}>{FEEL_T[tap.k]}</p>
        </div>
        <div className={tile}>
          <p className="text-[12px] text-label">Davor geschätzt</p>
          <p className="text-lg leading-tight font-bold" style={{ color: g ? FEEL_COLOR[g] : undefined }}>{g ? FEEL_T[g] : '–'}</p>
        </div>
        {g && <p className="col-span-2 text-[13px] leading-snug text-label">{g === tap.k ? 'Richtig geschätzt.' : near ? 'Knapp daneben. Ich lerne daraus.' : 'Daneben. Ich lerne daraus.'}</p>}
      </div>
    )
  }
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] text-label">Meine Schätzung</p>
          <p className="text-xl leading-tight font-bold" style={{ color: FEEL_COLOR[e.id] }}>{FEEL_T[e.id]}</p>
        </div>
        <button type="button" data-feel-yes onClick={() => (saveTap(e.id, n), success())} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-md bg-text px-4 text-[13px] font-semibold text-bg">
          <Check size={15} aria-hidden /> Stimmt
        </button>
      </div>
      <p className="mt-1.5 text-[13px] leading-snug text-label">{why.length ? `${why.join('. ')}.` : 'Deine Werte liegen im üblichen Bereich.'}{e.missing.length > 0 && ` Von heute ${e.missing.length > 1 ? 'fehlen' : 'fehlt'} noch: ${e.missing.join(', ')}.`}</p>
    </div>
  )
}

/** Karte „Gefühl gegen Daten“: vorn auf Heute und oben im Reiter Gefühl */
export function FeelCard({ home = false }: { home?: boolean }) {
  const n = useFeelNow()
  const setTab = useUi((s) => s.setTab)
  if (!n) return null
  const open = () => (tick(), setTab('feel'))
  const c = n.today.length
  return (
    <div data-feel>
      <Card
        title={home ? 'Gefühl gegen Daten' : 'Wie fühlst du dich gerade?'}
        action={home && <button type="button" data-feel-open onClick={open} className="-my-3 -mr-1 flex min-h-11 items-center gap-0.5 px-1 text-[12px] font-semibold text-label">Mehr <ChevronRight size={15} aria-hidden /></button>}
      >
        {home ? <div onClick={open} className="cursor-pointer [&_button]:cursor-auto"><div onClick={(e) => (e.target as HTMLElement).closest('button') && e.stopPropagation()}><Guess n={n} /></div></div> : <Guess n={n} />}
        <p className="mt-3 mb-2 text-[13px] text-label">{n.tap ? 'Hat sich etwas geändert? Tippe neu, so oft du willst.' : 'Oder tippe, wie es wirklich ist:'}</p>
        <FeelButtons on={n.tap?.k} pick={(k) => saveTap(k, n)} />
        {home && n.tap && n.tips[0] && <p className="mt-3 text-[13.5px] leading-snug">{n.tips[0].t}</p>}
        {home && n.ask && (
          <button type="button" onClick={open} className="mt-3 flex min-h-11 w-full items-center gap-2 border-t border-line pt-2 text-left text-[13.5px] font-semibold">
            <span className="min-w-0 flex-1">{n.ask.q}</span>
            <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
          </button>
        )}
        {!home && c > 0 && <p className="mt-2 text-[12px] text-label">{c === 1 ? 'Eine Eingabe heute' : `${c} Eingaben heute`}</p>}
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
          <div className="relative mx-auto aspect-[1/2] w-full max-w-[9.5rem]">
            <svg viewBox="0 0 100 200" className="absolute inset-0 h-full w-full" fill="none" stroke={colors.line} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="50" cy="14" r="11" fill={colors.line} stroke="none" />
              <path d="M50 25v10" strokeWidth="9" />
              <path d="M32 40h36l-4 34 3 22H33l3-22Z" fill={colors.line} strokeWidth="12" />
              <path d="M28 42 18 72l-3 30M72 42l10 30 3 30" strokeWidth="10" />
              <path d="M39 104l-1 42v42M61 104l1 42v42" strokeWidth="15" />
              <path d="M37 191h-5M63 191h5" strokeWidth="11" />
            </svg>
            {BODY[v].map((p) => (
              <button key={p.id} type="button" data-spot={p.id} aria-label={spotName(p.id)} onClick={() => (tick(), pick(p.id))} className="absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                <span className="h-3 w-3 rounded-full border-2" style={{ borderColor: colors.card, background: 'var(--g-red)' }} />
              </button>
            ))}
          </div>
          <div className="mx-auto mt-0.5 flex max-w-[9.5rem] justify-between text-[12px] text-label" aria-hidden>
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

/** Eine passende Frage mit Grund; überspringen geht immer */
export function AskCard({ ask }: { ask: Ask }) {
  const skip = useFeelLog((s) => s.skip)
  return (
    <div data-ask={ask.id}>
      <Card title="Kurze Frage" action={<button type="button" onClick={() => (tick(), skip(ask.id))} className="-my-3 min-h-11 px-1 text-[12px] text-label underline">Überspringen</button>}>
        <p className="text-[15px] leading-snug font-semibold">{ask.q}</p>
        <p className="mt-0.5 mb-3 text-[13px] leading-snug text-label">{ask.why}</p>
        <AnswerForm key={ask.id} id={ask.id} at={ask.at} done={() => {}} />
      </Card>
    </div>
  )
}

/** Was die Schätzung hebt oder drückt, in Stufen */
export function PartsCard({ n }: { n: FeelNow }) {
  const { parts, missing } = n.e
  const max = Math.max(0.5, ...parts.map((p) => Math.abs(p.v)))
  return (
    <Card title="Woran es liegen könnte">
      {parts.length === 0 && <p className="text-[14px] leading-snug">Kein Wert sticht heute heraus, alles liegt nah an deinem üblichen Bereich.</p>}
      <ul className="space-y-2.5">
        {parts.slice(0, 6).map((p) => {
          const c = p.v > 0 ? 'var(--g-green)' : 'var(--g-red)'
          return (
            <li key={p.key}>
              <span className="flex items-start gap-2 text-[13.5px] leading-snug">
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full" style={{ background: alpha(c, 25) }}>
                  {p.v > 0 ? <Plus size={11} aria-label="hebt" /> : <Minus size={11} aria-label="drückt" />}
                </span>
                <span className="min-w-0 flex-1">{p.t}</span>
              </span>
              <span className="mt-1 ml-6 block h-1.5 overflow-hidden rounded-full bg-line/60" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${(Math.abs(p.v) / max) * 100}%`, background: c }} />
              </span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-[12px] leading-snug text-label">
        Plus hebt die Schätzung, Minus drückt sie. {n.b.model.days < 14 ? 'Noch überwiegen allgemeine Startregeln, mit jeder Eingabe zählt mehr deine Erfahrung.' : `Gelernt aus ${n.b.model.taps} Eingaben an ${n.b.model.days} Tagen.`} Das sind mögliche Gründe, kein Beweis.
        {missing.length > 0 && ` Ohne ${missing.join(', ')} von heute ist die Schätzung gröber.`}
      </p>
    </Card>
  )
}
