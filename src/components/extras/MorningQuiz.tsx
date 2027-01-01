import { Check } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isoDay } from '../../api/intervals'
import { success, tick } from '../../lib/haptics'
import { useCoachStore } from '../../store/coachStore'
import { useJournal, type HabitKey } from '../../store/journalStore'
import { alpha, colors } from '../../theme/tokens'
import { addDaysIso } from '../../utils/biometricsEngine'
import { topicOf } from '../../utils/feelAsk'
import { learnedLine, morningAsks, type MorningAsk } from '../../utils/morningAsk'
import { nb } from '../../utils/nb'
import { useHabitImpact } from '../feel/Evening'
import { AnswerForm } from '../feel/FeelParts'
import { useFeelNow } from '../feel/useFeel'

/** Fragen für heute aus Werten, Training, Gespräch und bisherigen Antworten */
function useMorningAsks(today: Date, on: boolean): MorningAsk[] {
  const n = useFeelNow()
  const entries = useJournal((s) => s.entries)
  const chat = useCoachStore((s) => s.chat)
  const impact = useHabitImpact()
  const day = isoDay(today)
  return useMemo(() => {
    if (!on || !n) return []
    const before = n.b.ctx.acts.get(addDaysIso(day, -1)) ?? []
    return morningAsks({ day, now: n.now, entries, sleepPct: n.e.s.sleepPct, hrvZ: n.e.s.hrvZ, loadBefore: before.reduce((s, a) => s + a.load, 0), trained: before.some((a) => a.load >= 20), asks: n.asks, chat, impact })
  }, [on, n, entries, chat, impact, day])
}

/** Alle Fragen auf einer Seite, jede mit einem Tipp; offen lassen ist erlaubt */
function MorningQuiz({ list: now, day }: { list: MorningAsk[]; day: string }) {
  // die Auswahl steht, solange das Blatt offen ist, auch wenn eine Antwort die Reihenfolge ändern würde
  const [list] = useState(now)
  const [v, setV] = useState<Partial<Record<HabitKey, 0 | 1>>>({})
  const [told, setTold] = useState<string[]>([])
  const morning = useJournal((s) => s.morning)
  const some = Object.keys(v).length + told.length > 0
  const save = () => (success(), morning(day, list.flatMap((a) => (a.kind === 'habit' ? [a.id] : [])), v))
  // mit X oder Zurück geschlossen: gegebene Antworten gehen nicht verloren
  const keep = useRef({ v, save: () => {} })
  useEffect(() => { keep.current = { v, save: () => morning(day, list.flatMap((a) => (a.kind === 'habit' ? [a.id] : [])), v) } })
  useEffect(() => () => { if (Object.keys(keep.current.v).length && !useJournal.getState().entries[day]?.shown) keep.current.save() }, [day])
  return (
    <div data-quiz>
      <h3 className="headline text-[18px] leading-tight font-bold">{list.length === 1 ? 'Eine kurze Frage' : `${list.length} kurze Fragen`}</h3>
      {list.length > 5 && <p className="mt-1 text-[13px] leading-snug text-label">Am Anfang frage ich mehr. Was ich über dich weiß, kommt seltener.</p>}
      <ul className="mt-2 divide-y divide-line">
        {list.map((a, k) => (
          <li key={a.id} data-quiz-q={a.id} className="py-3">
            {a.kind === 'habit' ? (
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1"><p className="text-[15px] leading-snug font-semibold">{a.q}</p>{a.why && a.why !== list[k - 1]?.why && <p className="mt-0.5 text-[12.5px] leading-snug text-label">{nb(a.why)}</p>}</div>
                <div className="flex shrink-0 gap-1.5" role="group" aria-label={a.q}>
                  {([0, 1] as const).map((x) => {
                    const on = v[a.id] === x
                    return <button key={x} type="button" aria-pressed={on} onClick={() => { tick(); const { [a.id]: old, ...rest } = v; setV(old === x ? rest : { ...v, [a.id]: x }) }} className={`min-h-11 min-w-12 rounded-md border px-2 text-[14px] ${on ? 'font-bold' : 'text-label'}`} style={{ borderColor: on ? colors.strain : colors.line, background: on ? alpha(colors.strain, 20) : undefined }}>{x ? 'Ja' : 'Nein'}</button>
                  })}
                </div>
              </div>
            ) : (
              <>
                <p className="text-[15px] leading-snug font-semibold">{a.q}</p>
                <p className="mt-0.5 mb-2 text-[12.5px] leading-snug text-label">{nb(a.why)}</p>
                {told.includes(a.id) ? <p className="flex min-h-11 items-center gap-1.5 text-[14px]" role="status"><Check size={16} color={colors.recGreen} aria-hidden />{topicOf(a.id).t} gespeichert</p> : <AnswerForm id={a.id} at={a.at} done={() => setTold([...told, a.id])} />}
              </>
            )}
          </li>
        ))}
      </ul>
      <button type="button" data-quiz-done onClick={save} className={`mt-2 min-h-12 w-full rounded-md font-semibold ${some ? 'bg-text text-bg' : 'border border-line text-label'}`}>{some ? 'Fertig' : 'Überspringen'}</button>
    </div>
  )
}

/** Erst die Fragen, dann die Werte; rechnet nur, solange das Blatt offen ist. `veil` meldet, ob die Werte dahinter verdeckt bleiben */
export function QuizGate({ today, on, veil, children }: { today: Date; on: boolean; veil: (v: boolean) => void; children: ReactNode }) {
  const asks = useMorningAsks(today, on)
  const open = asks.length > 0
  useLayoutEffect(() => {
    veil(open)
    return () => veil(false)
  }, [open, veil])
  const top = useRef<HTMLDivElement>(null)
  // nach den Fragen steht das Blatt wieder am Anfang, nicht mitten in den Werten
  const was = useRef(open)
  useLayoutEffect(() => {
    if (was.current && !open) top.current?.closest('[role="dialog"]')?.scrollTo(0, 0)
    was.current = open
  }, [open])
  return <div ref={top}>{open ? <MorningQuiz list={asks} day={isoDay(today)} /> : children}</div>
}

/** Was aus den Antworten von heute schon wurde, ein Satz */
export function MorningLearned({ day }: { day: string }) {
  const asked = useJournal((s) => s.entries[day]?.asked)
  const impact = useHabitImpact()
  const line = learnedLine(Object.keys(asked ?? {}) as HabitKey[], impact)
  return line ? <div data-learned className="rounded-lg px-3 py-2.5" style={{ background: alpha(colors.strain, 10) }}><p className="text-[13px] font-semibold" style={{ color: colors.strain }}>Das lerne ich gerade</p><p className="mt-0.5 text-[14px] leading-snug">{nb(line)}</p></div> : null
}
