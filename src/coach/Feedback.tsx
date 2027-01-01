import { Check } from 'lucide-react'
import { useState } from 'react'
import { useIntervals } from '../api/queries'
import { typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useClockNow, useToday } from '../lib/clock'
import { isoDay } from '../api/intervals'
import { useCoachStore } from '../store/coachStore'
import type { Activity } from '../utils/biometricsEngine'
import { askAbout, questionsFor } from './learn'
import { rel } from './voice'

/** Einheit, zu der gerade eine Rückmeldung hilft (nicht nach jeder) */
export function useAskAbout(): Activity | null {
  const { data } = useIntervals()
  const notes = useCoachStore((s) => s.notes)
  const now = useClockNow()
  return data ? askAbout(data.activities, notes, now.getTime()) : null
}

/** Kurze Rückmeldung zu einer Einheit: höchstens drei Fragen, jede darf offen bleiben, jede Antwort lässt sich ändern */
export function Feedback({ a, skip }: { a: Activity; skip?: () => void }) {
  const n = useCoachStore((s) => s.notes[a.id])
  const note = useCoachStore((s) => s.note)
  const qs = questionsFor(a)
  const open = qs.filter((q) => n?.[q.k] == null).length
  return (
    <div>
      <div className="space-y-3">
        {qs.map((q) => (
          <fieldset key={q.k}>
            <legend className="mb-1.5 text-[14px]">{q.q}</legend>
            <div className="flex gap-1.5">
              {q.o.map(([v, t]) => {
                const on = n?.[q.k] === v
                return (
                  <button key={v} type="button" aria-pressed={on} onClick={() => (tick(), note(a.id, a.date, { [q.k]: v }))} className={`min-h-11 min-w-0 flex-1 rounded-md border px-1 text-[13px] leading-tight ${on ? 'border-text bg-text font-semibold text-bg' : 'border-line active:bg-line/60'}`}>
                    {t}
                  </button>
                )
              })}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-2 flex min-h-11 items-center justify-between gap-2">
        <p className="text-[13px] leading-snug text-label">{open === 0 ? 'Danke, das hilft mir beim Planen.' : n && !n.skip ? 'Gespeichert, der Rest ist freiwillig.' : 'Zwei Sekunden reichen, alles ist freiwillig.'}</p>
        {skip && (open === qs.length ? (
          <button type="button" onClick={() => (tick(), skip())} className="min-h-11 shrink-0 px-2 text-[13px] text-label underline underline-offset-4">Diesmal nicht</button>
        ) : open === 0 ? <Check size={18} className="text-rec-green" aria-hidden /> : null)}
      </div>
    </div>
  )
}

/** Karte auf der Coach-Seite; bleibt nach der ersten Antwort stehen, bis die Seite neu geöffnet wird */
export function FeedbackCard() {
  const next = useAskAbout()
  const note = useCoachStore((s) => s.note)
  const day = isoDay(useToday())
  const [a] = useState(next)
  const [gone, setGone] = useState(false)
  if (!a || gone) return null
  return (
    <section className="card p-4">
      <h2 className="label mb-1">Kurze Rückmeldung</h2>
      <p className="mb-3 text-[15px] leading-snug font-semibold">{a.name || typeDe(a.type)}, {rel(a.date, day)}</p>
      <Feedback a={a} skip={() => (note(a.id, a.date, { skip: 1 }), setGone(true))} />
    </section>
  )
}
