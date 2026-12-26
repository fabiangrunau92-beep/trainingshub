import { useEffect, useMemo, useRef, useState } from 'react'
import { Bike, Footprints } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { useWide } from '../lib/useWide'
import { useExtras } from '../store/extrasStore'
import { useHealth } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { homePlace, legOf, ROUTE, stopsFrom, yearKm, type Leg, type Place, type YearKm } from '../utils/journey'
import { boxOf, type Kind } from '../utils/tracks'
import { Card, Skeleton } from './Card'
import { drawn, fit, loadBase, paint, type Base } from './mapPaint'

const num = (v: number) => Math.round(v).toLocaleString('de-DE')

function WayMap({ leg, home, kind, base }: { leg: Leg; home: Place; kind: Kind; base: Base }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const wide = useWide()
  const look = useSettings((s) => `${s.theme}${s.font}`)
  useEffect(() => {
    const el = cv.current
    if (!el) return
    const line = drawn({ id: 'weg', date: '', kind, act: null, segs: [Int32Array.from(leg.done.flat().map((v) => Math.round(v * 1e5)))] })
    const b = boxOf(line)
    // nächste Station mit ins Bild, sonst wirkt der Weg schon fertig
    const box = leg.next ? { s: Math.min(b.s, leg.next.lat), n: Math.max(b.n, leg.next.lat), w: Math.min(b.w, leg.next.lon), e: Math.max(b.e, leg.next.lon) } : b
    const marks = [
      { n: '', ...leg.here, here: true },
      { ...home },
      ...(leg.last.km > 0 ? [leg.last] : []),
      ...(leg.next ? [leg.next] : []),
    ]
    const draw = () => el.clientWidth > 0 && paint(el, fit(box, el.clientWidth, el.clientHeight, 44), base, [line], 'weg', marks)
    const ro = new ResizeObserver(draw)
    ro.observe(el)
    // Systemeinstellung hell/dunkel ändert die Farben ohne neues Rendern
    const mo = new MutationObserver(draw)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      ro.disconnect()
      mo.disconnect()
    }
  }, [leg, home, kind, base, look])
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <canvas ref={cv} className="block w-full" style={{ height: wide ? 240 : 170 }} role="img" aria-label={`Karte: Weg von ${home.n} bis ${leg.last.n}`} />
    </div>
  )
}

function Block({ kind, leg, home, base, y }: { kind: Kind; leg: Leg; home: Place; base: Base; y: YearKm }) {
  const I = kind === 'ride' ? Bike : Footprints
  const c = kind === 'ride' ? colors.strain : colors.violet
  const day = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })
  const how =
    kind === 'ride'
      ? y.indoor >= 1 ? `Davon ${num(y.indoor)} km auf der Rolle.` : ''
      : [
          y.stepsFrom && `${num(y.steps)} Schritte${y.stepsFrom.slice(5) > '01-01' ? `, gezählt ab ${day(y.stepsFrom)}` : ''}.`,
          y.walked >= 1 && `${num(y.walked)} km aus aufgezeichneten Läufen und Spaziergängen an Tagen ohne Schrittzahl.`,
        ].filter(Boolean).join(' ')
  return (
    <div data-journey={kind}>
      <div className="mb-2 flex items-start gap-2.5">
        <I size={20} className="mt-0.5 shrink-0" style={{ color: c }} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug font-semibold">
            Von {home.n} {leg.last.km > 0 ? `bis ${leg.last.n}` : `Richtung ${leg.next?.n}`}
          </p>
          <p className="text-[13px] leading-snug text-label">
            <span className="num text-text">{num(leg.km)} km</span> {kind === 'ride' ? 'mit dem Rad' : 'zu Fuß'}
            {leg.next ? `, noch ${num(Math.max(1, leg.next.km - leg.km))} km bis ${leg.next.n}` : ', Ziel erreicht'}
          </p>
        </div>
      </div>
      <WayMap leg={leg} home={home} kind={kind} base={base} />
      {how && <p className="mt-1.5 text-[12px] leading-snug text-label">{how}</p>}
    </div>
  )
}

/** So weit wärst du in diesem Jahr gekommen: Rad und Schritte als Weg ab dem Heimatort */
export function JourneyCard() {
  const date = isoDay(useUi((s) => s.date))
  const { data } = useIntervals()
  const hc = useHealth((s) => s.daily)
  const place = useExtras((s) => s.place)
  const [base, setBase] = useState<Base | null>(null)
  useEffect(() => {
    let live = true
    void loadBase().then((b) => live && setBase(b))
    return () => {
      live = false
    }
  }, [])
  const y = useMemo(() => (data ? yearKm(data, hc, date) : null), [data, hc, date])
  const way = useMemo(() => {
    if (!data || !base || !y) return null
    const home = homePlace(data.activities, base.places) ?? (place && place.name !== 'Mein Standort' ? { n: place.name, lat: place.lat, lon: place.lon } : ROUTE[0])
    const stops = stopsFrom(home)
    return { home, ride: legOf(stops, y.ride), foot: legOf(stops, y.foot) }
  }, [data, base, y, place])
  if (!y || (y.ride < 1 && y.foot < 1)) return null
  return (
    <Card title={`Dein Weg ${date.slice(0, 4)}`}>
      {way && base ? (
        <div className="space-y-4">
          {y.ride >= 1 && <Block kind="ride" leg={way.ride} home={way.home} base={base} y={y} />}
          {y.foot >= 1 && <Block kind="foot" leg={way.foot} home={way.home} base={base} y={y} />}
        </div>
      ) : (
        <Skeleton className="h-96" />
      )}
    </Card>
  )
}
