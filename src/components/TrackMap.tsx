import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ChevronRight, Minus, Plus } from 'lucide-react'
import { useTracks, useTrackSync } from '../api/tracks'
import { useIntervals } from '../api/queries'
import { typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { cells, homeBox, linesOf, union, type Box, type Kind } from '../utils/tracks'
import { isoDay } from '../api/intervals'
import type { Sight } from '../lib/geo/sights'
import { SightNote } from './SightNote'
import { drawn, fit, glide, K_MAX, K_MIN, loadBase, paint, snapshot, spotAt, type Base, type Drawn, type Snap, type Spot, type View } from './mapPaint'
import { Segmented } from './Segmented'

/** Abstand eines Fingertipps zur Strecke in Bildpunkten */
function away(l: Drawn, v: View, w: number, h: number, px: number, py: number): number {
  let best = Infinity
  for (const { p } of l.shapes)
    for (let i = 2; i < p.length; i += 2) {
      const ax = (p[i - 2] - v.x) * v.k + w / 2 - px
      const ay = (p[i - 1] - v.y) * v.k + h / 2 - py
      const dx = (p[i] - p[i - 2]) * v.k
      const dy = (p[i + 1] - p[i - 1]) * v.k
      const L = dx * dx + dy * dy
      const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy))
    }
  return best
}

function MapCanvas({ lines, sel, onSelect }: { lines: Drawn[]; sel: string | null; onSelect: (id: string | null) => void }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const view = useRef<View | null>(null)
  /** solange der Nutzer nicht selbst schiebt, folgt der Ausschnitt den geladenen Strecken */
  const own = useRef(false)
  const spots = useRef<Spot[]>([])
  const [sight, setSight] = useState<Sight | null>(null)
  const [base, setBase] = useState<Base | null>(null)
  const fingers = useRef(new Map<number, [number, number]>())
  const moved = useRef(0)
  const raf = useRef(0)
  const snap = useRef<Snap | null>(null)
  const rest = useRef(0)

  const draw = useCallback(() => {
    cancelAnimationFrame(raf.current)
    clearTimeout(rest.current)
    raf.current = requestAnimationFrame(() => {
      const el = cv.current
      if (!el || !el.clientWidth) return
      if (!view.current || !own.current) {
        const b = homeBox(lines.map((l) => l.box))
        view.current = fit(b ?? { s: 47.3, w: 5.9, n: 55, e: 15 }, el.clientWidth, el.clientHeight)
      }
      spots.current = paint(el, view.current, base, lines, sel)
      snap.current = null
    })
  }, [base, lines, sel])
  /** in Bewegung nur das fertige Bild verschieben, in Ruhe neu zeichnen */
  const drift = useCallback(() => {
    cancelAnimationFrame(raf.current)
    clearTimeout(rest.current)
    raf.current = requestAnimationFrame(() => {
      const el = cv.current
      const v = view.current
      if (!el || !v) return
      if (!snap.current || !glide(el, snap.current, v)) {
        snap.current = snapshot(el, v, base, lines, sel)
        glide(el, snap.current, v)
      }
      rest.current = window.setTimeout(draw, 160)
    })
  }, [draw, base, lines, sel])

  useEffect(() => {
    void loadBase().then(setBase)
  }, [])
  useEffect(() => {
    draw()
    const ro = new ResizeObserver(draw)
    if (cv.current) ro.observe(cv.current)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf.current)
      clearTimeout(rest.current)
    }
  }, [draw])

  const zoom = useCallback(
    (f: number, px?: number, py?: number) => {
      const el = cv.current
      const v = view.current
      if (!el || !v) return
      own.current = true
      const k = Math.min(K_MAX, Math.max(K_MIN, v.k * f))
      const ox = (px ?? el.clientWidth / 2) - el.clientWidth / 2
      const oy = (py ?? el.clientHeight / 2) - el.clientHeight / 2
      view.current = { x: v.x + ox / v.k - ox / k, y: v.y + oy / v.k - oy / k, k }
      drift()
    },
    [drift],
  )
  useEffect(() => {
    const el = cv.current
    if (!el) return
    const wheel = (e: WheelEvent) => (e.preventDefault(), zoom(Math.exp(-e.deltaY / 400), e.offsetX, e.offsetY))
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoom])

  const at = (e: PointerEvent): [number, number] => {
    const r = (cv.current as HTMLCanvasElement).getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    if (!fingers.current.size) moved.current = 0
    fingers.current.set(e.pointerId, at(e))
    if (fingers.current.size > 1) moved.current = 99
  }
  const move = (e: PointerEvent) => {
    const f = fingers.current
    const a = f.get(e.pointerId)
    const v = view.current
    if (!a || !v) return
    const b = at(e)
    f.set(e.pointerId, b)
    const other = [...f].find(([id]) => id !== e.pointerId)?.[1]
    const n = f.size
    moved.current += Math.hypot(b[0] - a[0], b[1] - a[1])
    if (moved.current < 8) return
    own.current = true
    view.current = { ...v, x: v.x - (b[0] - a[0]) / n / v.k, y: v.y - (b[1] - a[1]) / n / v.k }
    if (other) zoom(Math.hypot(b[0] - other[0], b[1] - other[1]) / Math.max(1, Math.hypot(a[0] - other[0], a[1] - other[1])), (b[0] + other[0]) / 2, (b[1] + other[1]) / 2)
    else drift()
  }
  const up = (e: PointerEvent) => {
    const [px, py] = at(e)
    const tap = fingers.current.delete(e.pointerId) && e.type === 'pointerup' && moved.current < 8
    const el = cv.current
    const v = view.current
    if (!tap || !el || !v) return
    const place = spotAt(spots.current, px, py)
    setSight(place)
    if (place) {
      tick()
      onSelect(null)
      return
    }
    let best: [number, string] | null = null
    // bei gleichem Abstand gewinnt die neueste Strecke
    for (const l of lines) {
      const d = away(l, v, el.clientWidth, el.clientHeight, px, py)
      if (d < 18 && (!best || d <= best[0] + 0.5)) best = [d, l.id]
    }
    if (best) tick()
    onSelect(best?.[1] ?? null)
  }
  const show = (b: Box | null) => {
    const el = cv.current
    if (!b || !el) return
    tick()
    own.current = true
    view.current = fit(b, el.clientWidth, el.clientHeight)
    draw()
  }
  const btn = 'grid h-11 w-11 place-items-center rounded-md border border-line bg-card text-text active:bg-line'
  return (
    <div>
      <div className="relative overflow-hidden rounded-lg border border-line">
        <canvas
          ref={cv}
          data-map
          className="block h-[min(56vh,460px)] w-full touch-none"
          role="img"
          aria-label={`Karte mit ${lines.length} Strecken`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        <div className="absolute right-2 bottom-2 flex flex-col gap-1.5">
          <button type="button" className={btn} onClick={() => (tick(), zoom(1.8))} aria-label="Karte vergrößern">
            <Plus size={18} />
          </button>
          <button type="button" className={btn} onClick={() => (tick(), zoom(1 / 1.8))} aria-label="Karte verkleinern">
            <Minus size={18} />
          </button>
        </div>
      </div>
      {sight && (
        <div className="mt-2">
          <SightNote sight={sight} />
        </div>
      )}
      <div className="mt-2 flex gap-2">
        {([['Meine Gegend', homeBox], ['Alle Strecken', union]] as [string, (b: Box[]) => Box | null][]).map(([t, f]) => (
          <button key={t} type="button" disabled={!lines.length} onClick={() => show(f(lines.map((l) => l.box)))} className="min-h-11 flex-1 rounded-md border border-line px-2 text-[13px] font-semibold active:bg-line/40 disabled:opacity-40">
            {t}
          </button>
        ))}
      </div>
    </div>
  )
}

const dayDe = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
const num = (v: number) => Math.round(v).toLocaleString('de-DE')

function Stat({ v, t }: { v: string; t: ReactNode }) {
  return (
    <div className="min-w-0 rounded-md bg-line/50 px-1 py-1.5 text-center">
      <p className="num text-xl">{v}</p>
      <p className="text-[12px] leading-tight text-label">{t}</p>
    </div>
  )
}

/** Deine Landkarte: alle Strecken im Freien übereinander */
export function TrackMap() {
  const { data } = useIntervals()
  const { have, left, error } = useTracks()
  useTrackSync(data?.activities, data?.removed)
  const openWorkout = useUi((s) => s.openWorkout)
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [year, setYear] = useState('all')
  const [sel, setSel] = useState<string | null>(null)
  const all = useMemo(() => (data && have ? linesOf(data.activities, data.removed ?? [], have).map(drawn) : []), [data, have])
  const lines = useMemo(() => all.filter((l) => (kind === 'all' || l.kind === kind) && (year === 'all' || l.date.startsWith(year))), [all, kind, year])
  const stats = useMemo(() => {
    const from = addDaysIso(isoDay(new Date()), -30)
    const seen = cells(lines)
    return { fields: seen.size, fresh: seen.size - cells(lines.filter((l) => l.date <= from)).size }
  }, [lines])
  const kinds = new Set(all.map((l) => l.kind))
  const years = [...new Set(all.map((l) => l.date.slice(0, 4)))]
  const hit = lines.find((l) => l.id === sel) ?? null
  if (!data) return null
  if (have && !left && !all.length) return <p className="py-4 text-sm text-label">{error ? `${error}.` : 'Noch keine Einheit mit GPS-Strecke in Intervals.'}</p>
  return (
    <div className="space-y-3">
      {(kinds.size > 1 || years.length > 1) && (
        <div className="flex flex-wrap gap-2">
          {kinds.size > 1 && <Segmented label="Sportart" value={kind} onChange={setKind} options={[{ v: 'all', t: 'Alle' }, { v: 'ride', t: 'Rad' }, { v: 'foot', t: 'Zu Fuß' }]} />}
          {years.length > 1 && <Segmented label="Jahr" value={year} onChange={setYear} options={[{ v: 'all', t: 'Gesamt' }, ...years.slice(-3).map((y) => ({ v: y, t: y }))]} />}
        </div>
      )}
      <MapCanvas lines={lines} sel={hit?.id ?? null} onSelect={setSel} />
      {left > 0 && <p className="text-[13px] text-label" role="status">Strecken werden einmalig geladen, noch {left}.</p>}
      {error && <p className="text-[13px] text-label" role="status">{error}.</p>}
      {hit ? (
        <button type="button" disabled={!hit.act} onClick={() => hit.act && openWorkout(hit.act.id)} className="flex min-h-13 w-full items-center gap-2 rounded-md border border-line px-3 py-2 text-left active:bg-line/40">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold break-words">{hit.act?.name || typeDe(hit.kind === 'ride' ? 'Ride' : 'Walk')}</span>
            <span className="block text-[12px] text-label">
              {dayDe(hit.date)}
              {hit.act?.distanceM ? `, ${num(hit.act.distanceM / 1000)} km` : ''}
            </span>
          </span>
          {hit.act && <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />}
        </button>
      ) : (
        <p className="text-[13px] text-label">Tippe auf eine Strecke für die Einheit oder auf ein Symbol für einen kurzen Fakt.</p>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Stat v={num(lines.length)} t="Strecken" />
        <Stat v={num(stats.fields)} t="km² entdeckt" />
        <Stat v={num(stats.fresh)} t="km² neu in 30 Tagen" />
      </div>
      {lines[0] && (
        <p className="text-[12px] leading-snug text-label">
          Blau ist Rad, Lila zu Fuß, seit {dayDe(lines[0].date)}. Entdeckt sind alle Felder von 1 × 1 km, durch die eine Strecke führt. Zwift-Strecken fehlen, weil es diese Orte nicht gibt. Karte: Natural Earth, Orte: GeoNames (CC BY 4.0).
        </p>
      )}
    </div>
  )
}
