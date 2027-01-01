import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { dayOf } from '../../api/dayCache'
import { useDayMetrics, useIntervals } from '../../api/queries'
import { useToday } from '../../lib/clock'
import { success, tick } from '../../lib/haptics'
import { useHome } from '../../store/homeStore'
import { EVENINGS, eveningOf, eveningOpen, useJournal } from '../../store/journalStore'
import { useShifts } from '../../store/shiftStore'
import { colors } from '../../theme/tokens'
import { MIN_SIDE } from '../../utils/feelModel'
import { nightEndingOn } from '../../utils/shifts'
import { habitImpact, type HabitImpact } from '../../utils/trends'
import { Card } from '../Card'

export const EVENING_Q = 'Vor dem Schlafen Alkohol oder spät gegessen?'

/** Fragt der Coach gerade danach? Erst mit dem Erholungswert des Tages, sonst wäre nach Mitternacht oder im Nachtdienst unklar, welche gemeint ist */
export function useEveningOpen(): boolean {
  const today = useToday()
  const day = isoDay(today)
  const slept = useDayMetrics(today)?.recovery != null
  const on = useHome((s) => s.prefs.checkin)
  return useJournal((s) => on && slept && eveningOpen(s.entries[day], s.skip, day))
}

/** Vier Antworten, ein Tipp genügt */
export function EveningForm({ done }: { done: () => void }) {
  const day = isoDay(useToday())
  const at = useJournal((s) => eveningOf(s.entries[day]))
  const answer = useJournal((s) => s.answer)
  return (
    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={EVENING_Q}>
      {EVENINGS.map((o, i) => (
        <button key={o.t} type="button" data-evening={i} aria-pressed={at === i} onClick={() => (answer(day, i), success(), done())} className="min-h-11 rounded-md border px-2 py-1.5 text-[13px] leading-tight font-semibold active:bg-line" style={{ borderColor: at === i ? colors.text : colors.line }}>{o.t}</button>
      ))}
    </div>
  )
}

/** Kurze Frage in der Karte des Coaches; überspringen geht immer */
export function EveningAsk({ done }: { done: () => void }) {
  const day = isoDay(useToday())
  const skip = useJournal((s) => s.skipEvening)
  return (
    <div data-ask="evening" className="mt-3 border-t border-line pt-3">
      <div className="mb-2 flex items-start gap-2"><p className="min-w-0 flex-1 text-[15px] leading-snug font-semibold">{EVENING_Q}</p><button type="button" onClick={() => (tick(), skip(day))} className="-my-2 min-h-11 shrink-0 px-1 text-[12px] text-label underline">Überspringen</button></div>
      <EveningForm done={done} />
    </div>
  )
}

/** Nach der Antwort: kurz stehen lassen, damit ein Vertipper sofort zu ändern ist */
export function EveningDone({ change }: { change: () => void }) {
  const day = isoDay(useToday())
  const at = useJournal((s) => eveningOf(s.entries[day]))
  if (at == null) return null
  return (
    <p className="mt-2 flex items-center gap-2 border-t border-line pt-1 text-[13.5px]" role="status">
      <span className="min-w-0 flex-1">Vor dem Schlafen: <b className="font-semibold">{EVENINGS[at].t}</b></span>
      <button type="button" onClick={() => (tick(), change())} className="min-h-11 shrink-0 px-1 text-[12px] text-label underline">Ändern</button>
    </p>
  )
}

const daysN = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`

/** Alle Gewohnheiten gegen den Erholungswert; Morgen nach einem Nachtdienst zählen nicht */
export function useHabitImpact(): HabitImpact[] {
  const { data } = useIntervals()
  const entries = useJournal((s) => s.entries)
  const shifts = useShifts((s) => s.shifts)
  return useMemo(() => (data ? habitImpact(Object.keys(entries).sort().map((d) => dayOf(data, d)), entries, (d) => !!nightEndingOn(shifts, d)) : []), [data, entries, shifts])
}

/** Was die Antworten zeigen: Erholungswert am Morgen danach, mit und ohne */
export function HabitCard() {
  const all = useHabitImpact()
  const side = (h: HabitImpact) => Math.min(h.withN, h.withoutN)
  const list = all.filter((h) => h.withN + h.withoutN).sort((a, b) => +b.clear - +a.clear || side(b) - side(a))
  if (!list.length) return null
  return (
    <Card title="Gewohnheiten und Erholung" info={<p>Ich vergleiche deinen Erholungswert am Morgen danach, mit und ohne, aus allen Tagen mit Antwort. Morgen nach einem Nachtdienst zählen nicht mit. Das ist ein Zusammenhang, keine Ursache: Auch Training, Uhrzeit und Anlass können dahinterstecken. Ältere Einträge aus dem Journal zählen mit.</p>}>
      <ul className="-my-1 divide-y divide-line">
        {list.map((h) => (
          <li key={h.key} className="py-2.5" data-habit={h.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold">{h.label}</span>
              {h.delta != null && h.clear && <span className="num shrink-0" style={{ color: h.delta >= 0 ? colors.recGreen : colors.recRed }}>{h.delta >= 0 ? '+' : '−'}{Math.abs(h.delta)} Punkte</span>}
            </div>
            <p className="mt-0.5 text-[13px] leading-snug text-label">
              {h.delta == null ? `Noch zu wenig: ${daysN(h.withN)} ja, ${h.withoutN} nein. Ab je ${MIN_SIDE} vergleiche ich.` : `${h.clear ? 'Klarer Unterschied beim Erholungswert' : 'Kein klarer Unterschied beim Erholungswert'}, ${daysN(h.withN)} ja und ${h.withoutN} nein.`}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Notizen aus dem früheren Journal, nur zum Nachlesen */
export function OldNotesCard() {
  const entries = useJournal((s) => s.entries)
  const notes = Object.entries(entries).filter(([, e]) => e.note).sort(([a], [b]) => (a < b ? 1 : -1))
  if (!notes.length) return null
  return (
    <Card title="Frühere Notizen">
      <ul className="-my-2 divide-y divide-line">
        {notes.map(([d, e]) => <li key={d} className="py-2.5 text-[14px] leading-snug break-words whitespace-pre-line"><span className="block text-[12px] text-label">{new Date(`${d}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</span>{e.note}</li>)}
      </ul>
    </Card>
  )
}
