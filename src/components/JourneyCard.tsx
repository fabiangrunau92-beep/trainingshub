import { useEffect, useMemo, useRef, useState } from 'react'
import { Bike, Footprints, Timer, type LucideIcon } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { hm, hoursDe } from '../lib/format'
import { tick } from '../lib/haptics'
import type { Sight } from '../lib/geo/sights'
import { useWide } from '../lib/useWide'
import { useExtras } from '../store/extrasStore'
import { useHealth } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { homePlace, legOf, ROUTE, smooth, stopsFrom, yearKm, yearsOf, type Leg, type Stop, type YearKm } from '../utils/journey'
import { boxOf, type Kind } from '../utils/tracks'
import { Card, Skeleton } from './Card'
import { Segmented } from './Segmented'
import { SightNote } from './SightNote'
import { drawn, fit, loadBase, paint, spotAt, type Base, type Spot } from './mapPaint'

const num = (v: number) => Math.round(v).toLocaleString('de-DE')

function WayMap({ leg, stops, kind, base }: { leg: Leg; stops: Stop[]; kind: Kind; base: Base }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const wide = useWide()
  const home = stops[0]
  const spots = useRef<Spot[]>([])
  const [sight, setSight] = useState<Sight | null>(null)
  const look = useSettings((s) => `${s.theme}${s.font}`)
  useEffect(() => {
    const el = cv.current
    if (!el) return
    const line = drawn({ id: 'weg', date: '', kind, act: null, segs: [Int32Array.from(smooth(leg.done).flat().map((v) => Math.round(v * 1e5)))] })
    const b = boxOf(line)
    // nächste Station mit ins Bild, sonst wirkt der Weg schon fertig
    const box = leg.next ? { s: Math.min(b.s, leg.next.lat), n: Math.max(b.n, leg.next.lat), w: Math.min(b.w, leg.next.lon), e: Math.max(b.e, leg.next.lon) } : b
    const marks = [
      { n: '', ...leg.here, here: true },
      { ...home },
      ...(leg.last.km > 0 ? [leg.last] : []),
      ...(leg.next ? [leg.next] : []),
    ]
    const via = stops.filter((s) => s.km > 0 && s.km < leg.last.km)
    const draw = () => {
      if (!el.clientWidth) return
      spots.current = paint(el, fit(box, el.clientWidth, el.clientHeight, 58), base, [line], 'weg', marks, via)
      el.dataset.spots = spots.current.map((s) => `${Math.round(s.x)},${Math.round(s.y)}`).join(' ')
    }
    const ro = new ResizeObserver(draw)
    ro.observe(el)
    // Systemeinstellung hell/dunkel ändert die Farben ohne neues Rendern
    const mo = new MutationObserver(draw)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      ro.disconnect()
      mo.disconnect()
    }
  }, [leg, stops, home, kind, base, look])
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-line">
        <canvas
          ref={cv}
          data-way
          className="block w-full"
          style={{ height: wide ? 420 : 330 }}
          role="img"
          aria-label={`Karte: Weg von ${home.n} bis ${leg.last.n}`}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const hit = spotAt(spots.current, e.clientX - r.left, e.clientY - r.top)
            if (hit) tick()
            setSight(hit)
          }}
        />
      </div>
      {sight ? <SightNote sight={sight} /> : <p className="text-[12px] text-label">Tippe auf ein Symbol für einen kurzen Fakt.</p>}
    </div>
  )
}

type What = 'ride' | 'run' | 'steps'
const WHAT: Record<What, { t: string; icon: LucideIcon; kind: Kind; by: string }> = {
  ride: { t: 'Rad', icon: Bike, kind: 'ride', by: 'mit dem Rad' },
  run: { t: 'Laufen', icon: Timer, kind: 'foot', by: 'gelaufen' },
  steps: { t: 'Schritte', icon: Footprints, kind: 'foot', by: 'zu Fuß' },
}
const kmOf = (y: YearKm, w: What) => (w === 'ride' ? y.ride : w === 'run' ? y.run : y.foot)
const secOf = (y: YearKm, w: What) => (w === 'ride' ? y.rideSec : w === 'run' ? y.runSec : 0)
const day = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })

function note(y: YearKm, w: What): string {
  if (w === 'run') return ''
  if (w === 'ride') return y.indoor >= 1 ? `Davon ${num(y.indoor)} km auf der Rolle.` : ''
  return [
    y.stepsFrom && `${num(y.steps)} Schritte${y.stepsFrom.slice(5) > '01-01' ? `, gezählt ab ${day(y.stepsFrom)}` : ''}.`,
    y.walked >= 1 && `${num(y.walked)} km aus aufgezeichneten Läufen und Spaziergängen an Tagen ohne Schrittzahl.`,
  ].filter(Boolean).join(' ')
}

/** Jahressummen für Rad, Laufen und Schritte; die gewählte steht als Weg ab dem Heimatort auf der Karte */
export function JourneyCard() {
  const date = isoDay(useUi((s) => s.date))
  const { data } = useIntervals()
  const hc = useHealth((s) => s.daily)
  const place = useExtras((s) => s.place)
  const [base, setBase] = useState<Base | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const [what, setWhat] = useState<What>('ride')
  useEffect(() => {
    let live = true
    void loadBase().then((b) => live && setBase(b))
    return () => {
      live = false
    }
  }, [])
  const now = date.slice(0, 4)
  const years = useMemo(() => (data ? yearsOf(data.activities, date).slice(-3) : []), [data, date])
  const year = pick && years.includes(pick) ? pick : now
  const y = useMemo(() => (data ? yearKm(data, hc, year === now ? date : `${year}-12-31`) : null), [data, hc, date, year, now])
  const stops = useMemo(() => {
    if (!data || !base) return null
    const home = homePlace(data.activities, base.places) ?? (place && place.name !== 'Mein Standort' ? { n: place.name, lat: place.lat, lon: place.lon } : ROUTE[0])
    return stopsFrom(home)
  }, [data, base, place])
  const list = y ? (Object.keys(WHAT) as What[]).filter((w) => kmOf(y, w) >= 1 || secOf(y, w) >= 60) : []
  const cur = list.includes(what) ? what : list[0]
  const leg = useMemo(() => (stops && y && cur ? legOf(stops, kmOf(y, cur)) : null), [stops, y, cur])
  if (!y) return null
  const sec = cur ? secOf(y, cur) : 0
  const how = cur ? note(y, cur) : ''
  return (
    <Card title={`Dein Jahr ${year}`}>
      {years.length > 1 && (
        <div className="mb-3">
          <Segmented label="Jahr" value={year} onChange={setPick} options={years.map((v) => ({ v, t: v }))} />
        </div>
      )}
      {!cur && <p className="text-sm text-label">In diesem Jahr gibt es noch keine Kilometer.</p>}
      {cur && (
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label="Auf der Karte zeigen">
          {list.map((w) => {
            const { t, icon: I, kind } = WHAT[w]
            const on = w === cur
            const c = kind === 'ride' ? colors.strain : colors.violet
            return (
              <button key={w} type="button" role="radio" aria-checked={on} data-journey={w} onClick={() => (tick(), setWhat(w))} className="min-w-0 rounded-md border px-1 py-2 text-center active:bg-line/40" style={{ borderColor: on ? c : colors.line, background: on ? alpha(c, 12) : undefined }}>
                <I size={18} className="mx-auto" style={{ color: c }} aria-hidden />
                <span className="mt-1 block text-[12px] text-label">{t}</span>
                <span className="num block text-lg leading-tight whitespace-nowrap">
                  {num(kmOf(y, w))} <span className="text-[13px]">km</span>
                </span>
                <span className="block text-[12px] text-label">{w === 'steps' ? 'geschätzt' : secOf(y, w) < 36000 ? `${hm(secOf(y, w))} h` : `${num(secOf(y, w) / 3600)} Stunden`}</span>
              </button>
            )
          })}
        </div>
      )}
      {cur && leg && stops && base ? (
        <div className="mt-3">
          <p className="text-base leading-snug font-semibold">
            Von {stops[0].n} {leg.last.km > 0 ? `bis ${leg.last.n}` : `Richtung ${leg.next?.n}`}
          </p>
          <p className="mb-2 text-[13px] leading-snug text-label">
            {num(leg.km)} km{sec >= 60 ? ` in ${hoursDe(sec / 3600)}` : ''} {WHAT[cur].by}
            {leg.next ? `, ${year === now ? 'noch' : 'es fehlten'} ${num(Math.max(1, leg.next.km - leg.km))} km bis ${leg.next.n}` : ', Ziel erreicht'}.
          </p>
          <WayMap key={`${cur}${year}`} leg={leg} stops={stops} kind={WHAT[cur].kind} base={base} />
          <p className="mt-1.5 text-[12px] leading-snug text-label">Entfernungen zwischen den Städten: Luftlinie plus 20 %, geschätzt.</p>
          {how && <p className="mt-1.5 text-[12px] leading-snug text-label">{how}</p>}
        </div>
      ) : (
        cur && <Skeleton className="mt-3 h-56" />
      )}
    </Card>
  )
}
