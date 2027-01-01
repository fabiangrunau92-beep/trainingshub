import { Check, ChevronRight, PersonStanding } from 'lucide-react'
import { useStabPage } from '../components/extras/stabSpec'
import { tick } from '../lib/haptics'
import { alpha, colors } from '../theme/tokens'
import { FOCUS } from '../utils/stabi'
import type { CoachNow } from './coachNow'
import { STAB_MIN, stabWeek, type StabDay } from './stability'
import { rel } from './voice'

// oxlint-disable-next-line react/only-export-components -- Zeichen und Titel gehören zusammen
export const stabTitle = (s: Pick<StabDay, 'focus'>) => (s.focus === 'base' ? FOCUS.base.t : `Stabi ${FOCUS[s.focus].t}`)
const open = (s: StabDay) => (tick(), useStabPage.getState().open({ title: stabTitle(s), date: s.date, focus: s.focus, seed: s.seed }))

/** Zeichen im Kalender: grün = gemacht, sonst geplant */
export const StabMark = ({ done, size = 15 }: { done: boolean; size?: number }) => <PersonStanding data-stab={done ? 'done' : 'plan'} size={size} strokeWidth={done ? 2.6 : 2} color={done ? colors.recGreen : colors.violet} className="shrink-0" aria-hidden />

function Line({ s, text, sub, ok = false }: { s: StabDay | null; text: string; sub: string; ok?: boolean }) {
  const c = ok ? colors.recGreen : colors.violet
  const inner = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: alpha(c, 22), color: c }}>{ok ? <Check size={18} strokeWidth={3} aria-hidden /> : <PersonStanding size={20} aria-hidden />}</span>
      <span className="min-w-0 flex-1"><span className="block text-[14px] leading-snug font-semibold">{text}</span><span className="block text-[13px] leading-snug text-label">{sub}</span></span>
      {s && <ChevronRight size={18} className="shrink-0 text-label" aria-hidden />}
    </>
  )
  const cls = 'mb-3 flex min-h-13 w-full items-center gap-3 rounded-lg px-3 py-2 text-left'
  return s ? <button type="button" data-stabrow onClick={() => open(s)} className={`${cls} active:opacity-80`} style={{ background: alpha(c, 9) }}>{inner}</button> : <div data-stabrow className={cls} style={{ background: alpha(c, 9) }}>{inner}</div>
}

/** Becken, Fuß und Stabi der laufenden Woche in einer Zeile; Antippen zeigt die Übungen */
export function StabRow({ now }: { now: CoachNow }) {
  const s = now.stab, day = now.w.from
  if (!s) return null
  if (s.off) return s.off === 'pause' ? null : <Line s={null} text="Becken und Fuß" sub={`Pausiert, solange du als ${s.off === 'sick' ? 'krank' : 'verletzt'} eingetragen bist`} />
  const n = stabWeek(s, day), next = s.days[0], did = s.done.includes(day), week = `${Math.min(n, s.per)} von ${s.per} diese Woche`
  if (!next) return <Line s={null} ok={did || n >= s.per} text="Becken und Fuß" sub={week} />
  const when = rel(next.date, day)
  return did ? <Line s={null} ok text="Stabi für heute geschafft" sub={`${week}, wieder ${when}`} /> : <Line s={next} text={`${stabTitle(next)}, ${when}`} sub={`${STAB_MIN} min, ${week}`} />
}

/** dieselbe Zeile im angetippten Tag */
export const StabDayRow = ({ s }: { s: StabDay }) => <div className="mt-3 -mb-3"><Line s={s} text={stabTitle(s)} sub={`${STAB_MIN} min, Übungen ansehen und starten`} /></div>
