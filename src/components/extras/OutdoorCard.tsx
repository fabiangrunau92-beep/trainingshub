import { useEffect, useMemo, useState } from 'react'
import { isoDay } from '../../api/intervals'
import { tick } from '../../lib/haptics'
import { useTonight } from '../../lib/useTonight'
import { useExtras } from '../../store/extrasStore'
import { useSettings } from '../../store/settingsStore'
import { useShifts } from '../../store/shiftStore'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { alpha, fadeY } from '../../theme/tokens'
import { addDaysIso } from '../../utils/biometricsEngine'
import { bestOutdoor, dutyBlock, freeSlots, sunTimes, type OutWindow, type Slot } from '../../utils/outdoor'
import { KIND_LABEL, minOfDay, shiftOn, wakeOn, type Shift } from '../../utils/shifts'
import { LATENCY_MIN, toClock, usualWake } from '../../utils/sleepPlan'
import type { Hour } from '../../utils/weather'
import { Card } from '../Card'
import { Sheet } from '../Sheet'
import { PlaceSearch } from './ExtrasSettings'
import { useForecast, useStop } from './hooks'

/** Mitte Deutschlands: für das Tageslicht genau genug, solange kein Ort gewählt ist */
const MIDDLE = { lat: 51.2, lon: 10.4 }

/** Uhrzeit beim Öffnen und bei jeder Rückkehr in die App (kein Zeitgeber, spart Strom) */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const f = () => document.visibilityState === 'visible' && setNow(new Date())
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])
  return now
}

interface Plan {
  today: boolean
  win: OutWindow | null
  sun: Slot | null
  shift: Shift | null
  hours: Hour[]
  nowMin: number | null
}
/** Fenster für heute; ist heute nichts mehr frei, das für morgen */
function useOutdoor(): Plan | null {
  const now = useNow()
  const t = useTonight()
  const wake = useSettings((s) => s.wake)
  const shifts = useShifts((s) => s.shifts)
  const place = useExtras((s) => s.place)
  const { data } = useForecast()
  return useMemo(() => {
    if (!t) return null
    const day = isoDay(now)
    const usual = usualWake(wake)
    const at = (d: string, bed: number, from: number): Plan => {
      const { lat, lon } = place ?? MIDDLE
      const shift = shiftOn(shifts, d)
      const sun = sunTimes(d, lat, lon)
      const hours = (data ?? []).filter((h) => h.t.startsWith(d))
      return { today: d === day, shift, sun, hours, nowMin: d === day ? from : null, win: bestOutdoor(freeSlots(shifts.filter((s) => s.day === d), wakeOn(shifts, d, usual, t.targetH), bed, from), sun, hours) }
    }
    const today = at(day, t.b.bedMin, now.getHours() * 60 + now.getMinutes())
    if (today.win) return today
    const next = addDaysIso(day, 1)
    return at(next, wakeOn(shifts, addDaysIso(day, 2), usual, t.targetH) - t.targetH * 60 - LATENCY_MIN, 0)
  }, [now, t, wake, shifts, place, data])
}

const clock = (s: Slot) => `${toClock(s.from)} bis ${toClock(s.to)}`

function describe({ win, sun }: Plan): string {
  if (!win) return ''
  const w = win.wx
  const wx = w ? `${Math.round(w.temp)}\u00a0°C, ${Math.round(w.rain)}\u00a0% Regenrisiko${w.wind >= 30 ? ` und Wind bis ${Math.round(w.wind)}\u00a0km/h` : ''}` : ''
  const dark = !sun ? 'Dunkel' : win.from >= sun.to ? `Dunkel, die Sonne geht um ${toClock(sun.to)} Uhr unter` : win.to <= sun.from ? `Dunkel, die Sonne geht um ${toClock(sun.from)} Uhr auf` : 'Teils dunkel'
  const head = win.kind === 'good' ? (w ? 'Es ist hell und trocken' : 'Es ist hell') : win.kind === 'dark' ? (w ? `${dark}, aber trocken` : dark) : win.kind === 'wet' ? 'Es ist hell, aber nicht sicher trocken' : `${dark}, und nicht sicher trocken`
  const span = win.span.to - win.span.from > win.to - win.from ? ` Ähnlich gut passt es von ${clock(win.span)}\u00a0Uhr.` : ''
  return `${head}${wx ? ` bei ${wx}` : ''}.${span}`
}

const FROM = 5 * 60
const TO = 23 * 60
const x = (m: number) => ((Math.min(TO, Math.max(FROM, m)) - FROM) / (TO - FROM)) * 100
const bar = (s: Slot) => ({ left: `${x(s.from)}%`, width: `${x(s.to) - x(s.from)}%` })

/** Tagesleiste: Dienst, Tageslicht und Regenrisiko untereinander, das Fenster als Rahmen darüber */
function Strip({ p }: { p: Plan }) {
  const rows = [p.shift && 'Dienst', p.sun && 'Hell', p.hours.length > 0 && 'Regen'].filter((r): r is string => !!r)
  return (
    <div className="mt-3 flex gap-2" aria-hidden>
      <div className="shrink-0 space-y-1.5 text-[12px] text-label">
        {rows.map((r) => (
          <p key={r} className="flex h-5 items-center">{r}</p>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative space-y-1.5">
          {rows.map((r) => (
            <div key={r} className="relative h-5 overflow-hidden rounded-[5px] bg-line/50">
              {r === 'Dienst' && <span className="absolute inset-y-0 rounded-[4px]" style={{ ...bar({ from: minOfDay(p.shift!.start), to: p.shift!.kind === 'nacht' ? dutyBlock(p.shift!).to : minOfDay(p.shift!.end) }), background: `repeating-linear-gradient(115deg, ${alpha('var(--color-label)', 62)} 0 5px, ${alpha('var(--color-label)', 44)} 5px 10px)` }} />}
              {r === 'Hell' && <span className="absolute inset-y-0 rounded-[4px]" style={{ ...bar(p.sun!), background: `linear-gradient(90deg, ${alpha('var(--g-yellow)', 30)}, ${alpha('var(--g-yellow)', 90)} 35% 65%, ${alpha('var(--g-yellow)', 30)})` }} />}
              {r === 'Regen' && p.hours.map((h) => { const m = +h.t.slice(11, 13) * 60; return m >= FROM && m < TO && <span key={h.t} className="absolute bottom-0" style={{ ...bar({ from: m, to: m + 60 }), height: `${h.rain}%`, background: fadeY('var(--g-strain)') }} /> })}
            </div>
          ))}
          {p.nowMin != null && p.nowMin > FROM && p.nowMin < TO && <span className="absolute inset-y-0 w-px bg-text/70" style={{ left: `${x(p.nowMin)}%` }} />}
          {p.win && <span className="absolute -inset-y-1 rounded-[6px] border-2" style={{ ...bar(p.win), borderColor: 'var(--g-green)', background: alpha('var(--g-green)', 14) }} />}
        </div>
        <div className="relative mt-1.5 h-4 text-[12px] text-label">
          {[6, 10, 14, 18, 22].map((h) => (
            <span key={h} className="absolute -translate-x-1/2" style={{ left: `${x(h * 60)}%` }}>{h}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Wann heute Zeit für draußen ist: zwischen Dienst und Schlaf, möglichst hell und trocken. Kein Trainingsplan. */
export function OutdoorCard({ inSheet = false }: { inSheet?: boolean }) {
  const date = useUi((s) => s.date)
  const p = useOutdoor()
  const place = useExtras((s) => s.place)
  const sick = useExtras((s) => s.phase?.kind === 'sick')
  const stop = useStop(date)
  const f = useForecast()
  const known = useShifts((s) => !!s.granted)
  const [open, setOpen] = useState(false)
  if (!p || sick || !isTodaySelected(date)) return null
  const { win, shift } = p
  const body = (
    <>
      {!p.today && <p className="mb-1 text-[13px] leading-snug text-label">Für heute ist kein Fenster mehr frei, morgen passt es am besten von</p>}
      {win ? (
        <>
          <p className="headline text-[19px] leading-tight font-bold">{clock(win)} Uhr</p>
          <p className="mt-1 text-[14px] leading-snug">{describe(p)}</p>
        </>
      ) : (
        <p className="text-[14px] leading-snug">Neben Dienst und Schlaf bleibt keine Dreiviertelstunde am Stück frei.</p>
      )}
      {!inSheet && <Strip p={p} />}
      {p.today && win && stop && <p className="mt-2 text-[13px] leading-snug">Training ist heute nicht mehr dran, ein Spaziergang passt.</p>}
      <p className="mt-2 text-[12px] leading-snug text-label">
        {shift ? `Eingerechnet ist dein ${KIND_LABEL[shift.kind]} von ${toClock(minOfDay(shift.start))} bis ${toClock(minOfDay(shift.end))} Uhr mit Zeit für den Weg.` : known ? 'Kein Dienst.' : 'Ohne Dienstplan gerechnet.'}
        {place && p.hours.length > 0 && ` Wetter: ${place.name}.`}
        {place && !p.hours.length && (f.isFetching ? ' Wetter wird geladen.' : ' Wetter gerade nicht abrufbar.')}
      </p>
      {!place && !inSheet && (
        <button type="button" onClick={() => (tick(), setOpen(true))} className="mt-3 min-h-11 w-full rounded-md border border-line px-3 text-sm font-semibold active:bg-line/40">
          Ort wählen, damit Regen mitzählt
        </button>
      )}
    </>
  )
  if (inSheet)
    return (
      <div className="rounded-lg border border-line p-3">
        <p className="label mb-2">Bestes Zeitfenster draußen</p>
        {body}
      </div>
    )
  return (
    <div data-outdoor>
      <Card title="Bestes Zeitfenster draußen">{body}</Card>
      <Sheet open={open && !place} onClose={() => setOpen(false)} title="Ort fürs Wetter">
        <PlaceSearch />
      </Sheet>
    </div>
  )
}
