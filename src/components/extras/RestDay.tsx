import { useClockNow, useToday } from '../../lib/clock'
import { alpha, colors } from '../../theme/tokens'
import { wisdomFor } from '../../lib/lumoWisdom'
/**
 * Ruhetag als Zeit mit Gott (automatischer Ruhetag):
 * stille Startseite ohne Zahlen, Gebetsspaziergang statt Training, Dankbarkeitsfrage, sanfter Handy-Pause-Hinweis.
 */
import { useEffect, useState } from 'react'
import { Footprints, Heart } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { tick } from '../../lib/haptics'
import { useFaith } from '../../store/faithStore'
import { useUi } from '../../store/uiStore'
import { JesusWalk } from '../lumo/JesusWalk'
import { useAutoRest } from './hooks'

const SHOW_KEY = 'fh-rest-show'
const PAUSE_KEY = 'fh-rest-pause'

/** heute Ruhetag und Zahlen nicht ausdrücklich eingeblendet? */
export function useQuietRest(): { quiet: boolean; why: string; show: () => void } {
  const now = useToday()
  const day = isoDay(now)
  const auto = useAutoRest(now)
  const [shown, setShown] = useState(() => localStorage.getItem(SHOW_KEY))
  const force = typeof location !== 'undefined' && new URLSearchParams(location.search).has('rest')
  return {
    quiet: (force || !!auto?.rest) && shown !== day,
    why: auto?.why ?? '',
    show: () => (localStorage.setItem(SHOW_KEY, day), setShown(day)),
  }
}

/** nach 10 Minuten in der App am Ruhetag: einmal sanft ans Weglegen erinnern */
export function useRestPhonePause() {
  const now = useToday()
  const auto = useAutoRest(now)
  const notify = useUi((s) => s.notify)
  useEffect(() => {
    const day = isoDay(now)
    if (!auto?.rest || localStorage.getItem(PAUSE_KEY) === day) return
    const t = setTimeout(() => {
      localStorage.setItem(PAUSE_KEY, day)
      notify('Ruhetag: Leg das Handy weg und nimm dir Zeit für Gott und dich.')
    }, 10 * 60000)
    return () => clearTimeout(t)
  }, [auto, now, notify])
}

function Thanks() {
  const day = isoDay(new Date())
  const thanks = useFaith((s) => s.thanks)
  const add = useFaith((s) => s.addThanks)
  const [t, setT] = useState('')
  const week = thanks.filter((x) => x.date > isoDay(new Date(Date.now() - 7 * 864e5))).slice(-7).reverse()
  const today = thanks.some((x) => x.date === day)
  return (
    <div className="card px-3.5 py-3">
      <p className="mb-2 flex items-center gap-2 text-base font-semibold">
        <Heart size={16} className="text-rec-red" aria-hidden /> Wofür bist du heute dankbar?
      </p>
      {!today && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!t.trim()) return
            tick()
            add(day, t.trim())
            setT('')
          }}
        >
          <input value={t} onChange={(e) => setT(e.target.value)} placeholder="Ein Satz genügt" className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-bg px-3 text-sm" aria-label="Dankbar für" />
          <button type="submit" className="min-h-11 rounded-md bg-text px-4 text-sm font-semibold text-bg">
            Danke
          </button>
        </form>
      )}
      {week.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {week.map((x, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-12 shrink-0 text-label">{new Date(x.date + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short' })}</span>
              <span className="min-w-0">{x.t}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** stille Startseite am Ruhetag */
export function RestDayView({ why, show }: { why: string; show: () => void }) {
  const now = useClockNow()
  const evening = now.getHours() >= 17
  const thought = wisdomFor(isoDay(now), ['rest', 'thanks'], 5)
  return (
    <div className="space-y-2.5">
      <div className="card relative overflow-hidden px-3.5 py-3" style={{ background: `linear-gradient(160deg, ${alpha(colors.recYellow, 13)}, transparent 60%), var(--color-card)` }}>
        <p className="label" style={{ color: colors.recYellow }}>
          Ruhetag · Zeit mit Gott
        </p>
        <p className="mt-1 text-xl font-bold">Heute darfst du ruhen.</p>
        <p className="mt-1 text-sm text-label">{why}</p>
        <div className="mt-3 flex justify-center">
          <JesusWalk size={140} />
        </div>
        <p className="mt-3 text-[14px] leading-snug text-text/90">
          {evening ? 'Lass den Tag los.' : 'Nimm dir heute Zeit.'} <span className="font-serif italic">{thought.t}</span> <span className="text-[12px] text-label">(frei nach {thought.ref})</span>
        </p>
      </div>
      <div className="card flex items-start gap-3 px-3.5 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-rec-green/15 text-rec-green">
          <Footprints size={20} aria-hidden />
        </span>
        <div>
          <p className="text-base font-semibold">Gebetsspaziergang statt Training</p>
          <p className="mt-0.5 text-sm text-label">20 bis 40 Minuten ganz locker, ohne Uhr und ohne Tempo. Sprich mit Gott über deine Woche oder geh einfach still.</p>
        </div>
      </div>
      <Thanks />
      <button type="button" onClick={() => (tick(), show())} className="mx-auto flex min-h-10 items-center rounded-md border border-line px-4 text-xs text-label">
        Zahlen heute trotzdem anzeigen
      </button>
    </div>
  )
}
