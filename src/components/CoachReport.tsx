import { go, type Goal } from '../lib/go'
import { Bed, Footprints, Leaf, Play, Repeat, ThumbsUp, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { hmH, dm } from '../utils/report'
import { STEPS_GOOD } from '../utils/reportCoach'
import { AHEAD, monthEnd, type Coach, type TipItem, type Way, type WeekDay } from '../utils/coachReport'
import { nb } from '../utils/nb'
import { MITER, alpha, colors, fadeY } from '../theme/tokens'
import { useSettings } from '../store/settingsStore'
import { Card } from './Card'
import { ChartBox } from './ChartBox'
import { LumoFace } from './lumo/LumoFace'
import { useLumoLook } from './lumo/useLook'

const BODY = 'text-[15px] leading-normal'
const FORM = { frisch: colors.recGreen, 'im Gleichgewicht': colors.strain2, müde: colors.recYellow }

function Stat({ value, label, sub, c, to }: { to: Goal; value: ReactNode; label: string; sub: string; c: string }) {
  return (
    <div {...go(to)} className="min-w-0 cursor-pointer rounded-lg px-2 py-2.5" style={{ background: alpha(c, 11), boxShadow: `inset 0 0 0 1px ${alpha(c, 22)}` }}>
      <dt className="text-[12px] leading-tight text-label">{label}</dt>
      <dd>
        <span className="num mt-1 block text-2xl leading-none">{value}</span>
        <span className="mt-1.5 block text-[12px] leading-tight font-semibold" style={{ color: c }}>{sub}</span>
      </dd>
    </div>
  )
}

/** Begrüßung des Coachs: Zustand in einem Satz, drei Kennzahlen, dann die Einordnung */
export function CoachNow({ c, day }: { c: Coach; day: string }) {
  const on = useSettings((s) => s.lumo)
  const look = useLumoLook('fitness')
  return (
    <section className="card px-3.5 py-3">
      <div className="flex items-center gap-3">
        {on && (
          <div className="shrink-0" aria-hidden>
            <LumoFace mood="happy" size={56} outfit={look.outfit} extra={look.extra} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="label">Dein Coach am {dm(day)}</p>
          <h3 className="mt-0.5 text-[20px] leading-tight font-bold text-balance">{c.head}</h3>
        </div>
      </div>
      {c.stats && (
        <dl className="mt-4 grid grid-cols-[1.25fr_1fr_1fr] gap-2">
          <Stat to="ctl" label="Fitness" value={Math.round(c.stats.ctl)} sub="Punkte" c={colors.strain2} />
          <Stat to="tsb" label="Form" value={c.stats.form == null ? '–' : `${c.stats.form > 0.5 ? '+' : c.stats.form < -0.5 ? '−' : ''}${Math.abs(Math.round(c.stats.form))}`} sub={c.stats.rested === 'im Gleichgewicht' ? 'in Balance' : (c.stats.rested ?? 'kein Wert')} c={c.stats.rested ? FORM[c.stats.rested] : colors.label} />
          <Stat to="train" label="Training" value={`${(Math.round(c.stats.perWeek * 10) / 10).toLocaleString('de-DE')}×`} sub="je Woche" c={colors.strain} />
        </dl>
      )}
      <div className={`mt-4 space-y-3 ${BODY}`}>{c.now.map((t) => <p key={t}>{nb(t)}</p>)}</div>
    </section>
  )
}

const LETTER = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

/** Eine Zeile des Wochenbilds: Name und Wert links, sieben Säulen rechts */
function Strip({ to, name, value, color, list, strong }: { to: Goal; name: string; value: string; color: string; list: (number | null)[]; strong: (v: number) => boolean }) {
  const max = Math.max(...list.map((v) => v ?? 0)) || 1
  return (
    <div {...go(to)} className="flex cursor-pointer items-end gap-3 py-2 active:bg-line/40">
      <div className="w-[5.75rem] shrink-0">
        <p className="text-[12px] leading-tight text-label">{name}</p>
        <p className="num mt-0.5 text-[15px] leading-tight whitespace-nowrap">{value}</p>
      </div>
      <div className="flex h-9 min-w-0 flex-1 items-end gap-1.5" aria-hidden>
        {list.map((v, i) => (
          <span key={i} className="min-w-0 flex-1 rounded-t-[2px]" style={v ? { height: `${Math.max(10, (v / max) * 100)}%`, background: strong(v) ? fadeY(color) : alpha(color, 38) } : { height: 2, background: colors.line }} />
        ))}
      </div>
    </div>
  )
}

/** Die letzten sieben Tage: drei Zeilen übereinander, damit man sieht, was zusammenfällt */
export function CoachWeek({ text, days, goal, running }: { text: string; days: WeekDay[]; goal: number; /** der letzte Tag läuft noch */ running: boolean }) {
  const known = (k: 'steps' | 'sleep') => days.flatMap((d) => (d[k] != null ? [d[k]] : []))
  const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
  const whole = running ? days.slice(0, -1).flatMap((d) => (d.steps != null ? [d.steps] : [])) : []
  // der laufende Tag würde den Schnitt drücken
  const steps = whole.length ? whole : known('steps')
  const sleep = known('sleep')
  const min = days.reduce((s, d) => s + d.train, 0)
  return (
    <Card title="Letzte 7 Tage" info={<p>Training zählt Aufnahmen ab 10 Minuten. Spaziergänge stecken in den Schritten. Der laufende Tag zählt noch nicht zum Schnitt der Schritte. Kräftig gefärbt sind Tage ab {STEPS_GOOD.toLocaleString('de-DE')} Schritten und Nächte ab deinem Ziel von {hmH(goal)} Stunden.</p>}>
      <p className={BODY}>{nb(text)}</p>
      <div className="mt-3 divide-y divide-line border-t border-line pt-1">
        <Strip to="train" name="Training" value={min ? `${hmH(min / 60)} h` : 'keins'} color={colors.strain} list={days.map((d) => d.train)} strong={() => true} />
        {steps.length > 0 && <Strip to="steps" name="Schritte" value={`Ø ${(Math.round(avg(steps) / 100) * 100).toLocaleString('de-DE')}`} color={colors.recGreen} list={days.map((d) => d.steps)} strong={(v) => v >= STEPS_GOOD} />}
        {sleep.length > 0 && <Strip to="sleepH" name="Schlaf" value={`Ø ${hmH(avg(sleep))} h`} color={colors.sleep} list={days.map((d) => d.sleep)} strong={(v) => v >= goal} />}
      </div>
      <div className="flex gap-3 pt-1 text-[12px] text-label" aria-hidden>
        <span className="w-[5.75rem] shrink-0" />
        <span className="flex min-w-0 flex-1 gap-1.5">
          {days.map((d, i) => <span key={d.date} className={`min-w-0 flex-1 text-center ${i === 6 ? 'font-bold text-text' : ''}`}>{LETTER[new Date(d.date + 'T12:00:00').getDay()]}</span>)}
        </span>
      </div>
    </Card>
  )
}

/** Ausblick: der Monat bisher und zwei Wege für die nächsten vier Wochen. Gerade Linien, keine geglätteten Spitzen. */
export function CoachWay({ way, day }: { way: Way; day: string }) {
  const past = way.past.flatMap((p, i) => (p.v == null ? [] : [[i, p.v] as const]))
  const all = [...past.map((p) => p[1]), ...way.usual, ...(way.then ?? [])]
  const span = Math.max(...all) - Math.min(...all)
  const lo = Math.max(0, Math.min(...all) - Math.max(1.5, span * 0.2))
  const hi = Math.max(...all) + Math.max(1.5, span * 0.2)
  const P = way.past.length - 1
  const x = (i: number) => (i / (P + AHEAD)) * 100
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * 100
  const path = (l: (readonly [number, number])[]) => l.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join('')
  const fut = (l: number[]) => path(l.map((v, i) => [P + i, v] as const))
  const line = { fill: 'none', strokeLinejoin: 'miter', strokeMiterlimit: MITER, strokeLinecap: 'butt', vectorEffect: 'non-scaling-stroke' } as const
  const end = way.usual[AHEAD]
  const top = way.then?.[AHEAD]
  // Zahlen am Rand nicht übereinander: mindestens 18 % Abstand
  const yu = y(end)
  const yt = top == null ? null : Math.min(y(top), yu - 18)
  const rows = [
    ...(top != null && way.n ? [{ c: colors.recGreen, t: `mit ${way.n} ${way.n === 1 ? 'Einheit' : 'Einheiten'} pro Woche`, dash: false }] : []),
    { c: colors.label, t: 'weiter wie zuletzt', dash: true },
  ]
  return (
    <Card to="ctl" title="Dein Weg" info={<p>Gerechnet aus deiner Last der letzten vier Wochen und der Länge deiner üblichen Einheiten, ohne Krafttraining. Die Punkte zeigen, wie viel Training du gewohnt bist, nicht wie schnell du wirst. Es ist eine Rechnung, keine Vorhersage.</p>}>
      <p className={BODY}>{nb(way.text)}</p>
      <div className="mt-4 flex gap-2">
        <div className="min-w-0 flex-1">
          <ChartBox h={128} label={`Fitness heute ${Math.round(way.usual[0])}, bis ${monthEnd(day)} weiter wie zuletzt ${Math.round(end)}${top != null ? `, mit ${way.n} Einheiten pro Woche ${Math.round(top)}` : ''}`}>
            <div className="relative h-full border-b border-line">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
                <rect x={x(P)} y={0} width={100 - x(P)} height={100} fill={alpha(colors.strain2, 7)} />
                {past.length > 1 && <path d={`${path(past)}L${x(past[past.length - 1][0])} 100L${x(past[0][0])} 100Z`} fill={alpha(colors.strain2, 14)} />}
                {way.then && <path d={`${fut(way.then)}${way.usual.map((v, i) => `L${x(P + i).toFixed(2)} ${y(v).toFixed(2)}`).reverse().join('')}Z`} fill={alpha(colors.recGreen, 14)} />}
                <path d={fut(way.usual)} stroke={colors.label} strokeWidth={2} strokeDasharray="4 4" {...line} />
                {way.then && <path d={fut(way.then)} stroke={colors.recGreen} strokeWidth={2.5} {...line} />}
                {past.length > 1 && <path d={path(past)} stroke={colors.strain2} strokeWidth={2.5} {...line} />}
              </svg>
            </div>
          </ChartBox>
          <div className="relative mt-1.5 h-4 text-[12px] leading-tight text-label" aria-hidden>
            <span className="absolute left-0">{dm(way.past[0].date)}</span>
            <span className="absolute -translate-x-1/2 font-bold text-text" style={{ left: `${x(P)}%` }}>{Math.round(way.usual[0])}</span>
            <span className="absolute right-0">{monthEnd(day)}</span>
          </div>
        </div>
        <div className="relative w-7 shrink-0 self-start" aria-hidden>
          <ChartBox h={128} label="">
            <span className="num absolute -translate-y-1/2 text-[15px] text-label" style={{ top: `${yu}%` }}>{Math.round(end)}</span>
            {yt != null && <span className="num absolute -translate-y-1/2 text-[15px]" style={{ top: `${yt}%`, color: colors.recGreen }}>{Math.round(top!)}</span>}
          </ChartBox>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5 text-[13px]">
        {rows.map((r) => (
          <li key={r.t} className="flex items-center gap-2">
            <span className="w-5 shrink-0" style={{ borderTop: `2.5px ${r.dash ? 'dashed' : 'solid'} ${r.c}` }} aria-hidden />
            <span className="min-w-0 flex-1 text-label">{r.t}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

const TIP: Record<TipItem['icon'], [LucideIcon, string]> = {
  rest: [Leaf, colors.recYellow],
  go: [Play, colors.strain],
  rhythm: [Repeat, colors.strain2],
  sleep: [Bed, colors.sleep],
  walk: [Footprints, colors.recGreen],
  keep: [ThumbsUp, colors.recGreen],
}

/** Höchstens drei Tipps, jeder mit seinem Grund */
export function CoachTips({ tips }: { tips: TipItem[] }) {
  return (
    <section className="card px-4 py-1.5">
      <ol className="divide-y divide-line">
        {tips.map((t) => {
          const [Icon, c] = TIP[t.icon]
          return (
            <li key={t.title} className="flex gap-3 py-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: alpha(c, 16), color: c }} aria-hidden>
                <Icon size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] leading-snug font-bold">{t.title}</h3>
                <p className="mt-0.5 text-[14px] leading-snug text-label">{nb(t.why)}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
