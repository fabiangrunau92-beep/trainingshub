import { useId } from 'react'
import { useWide } from '../lib/useWide'
import { useWidth } from '../lib/useWidth'
import { LINE, LINE_S, MITER, alpha, colors } from '../theme/tokens'
import { fitLabels } from '../utils/buckets'
import { areaUnder, curve, type Pt } from '../utils/curve'
import { tick } from '../lib/haptics'

export interface Slot {
  a: string
  b: string
  full: string
  open?: boolean
  old?: boolean
}
export interface Serie {
  label: string
  kind: 'bar' | 'line'
  values: (number | null)[]
  /** derselbe Zeitraum im Vorjahr: blasse Linie ohne Zahlen */
  prev?: (number | null)[] | null
  /** Wert einer früheren Uhr (grau); ohne Angabe gilt der Zeitraum */
  old?: boolean[]
  color: string
  /** Farbe nach Höhe des Werts */
  colorOf?: (v: number) => string
  /** kurze Zahl am Diagramm und an der Achse */
  fmt: (v: number) => string
  axis?: (v: number) => string
  ticks: number[]
  lo: number
  hi: number
}

const AX = 11
/** Vorjahr: blass in der Farbe der Linie (Grau gehört der früheren Uhr), vor Säulen hell */
export const prevTone = (s: Pick<Serie, 'kind' | 'color'>) => (s.kind === 'bar' ? alpha(colors.text, 70) : alpha(s.color, 50))
const wide = (t: string, size: number) => t.length * size * 0.6 + 1
const TOP = 20

/**
 * Verlauf mit wenigen, lesbaren Marken: schlanke Säulen oder Linie, Zahl direkt am Wert,
 * zwei Zeilen unter der Achse und ein heller Streifen hinter dem gewählten Zeitraum. Bis zu zwei Werte zusammen.
 */
export function HistoryChart({ slots, series, height = 180, band, sel, onSel, label }: { slots: Slot[]; series: Serie[]; height?: number; band?: [number, number] | null; sel?: number; onSel?: (i: number) => void; label: string }) {
  const id = useId()
  const big = useWide()
  const [ref, w] = useWidth<HTMLDivElement>()
  const n = slots.length
  const [one, two] = series
  const H = big ? Math.round(height * 1.35) : height
  const F = big ? 13 : 12
  const axisW = (s: Serie) => Math.max(...s.ticks.map((t) => wide((s.axis ?? s.fmt)(t), AX))) + 6
  const L = axisW(one)
  // gleiche Skala: eine Achse genügt
  const right = two && (two.lo !== one.lo || two.hi !== one.hi)
  const R = right ? axisW(two) : 4
  const foot = slots.some((s) => s.b) ? 36 : 21
  const step = Math.max(1, (w - L - R) / Math.max(1, n))
  const x = (i: number) => L + (i + 0.5) * step
  const y = (s: Serie, v: number) => TOP + (1 - (v - s.lo) / (s.hi - s.lo || 1)) * (H - TOP)
  const cur = Math.min(n - 1, sel ?? n - 1)
  const bw = Math.min(big ? 22 : 16, Math.max(4, step * 0.44))
  const was = (s: Serie, i: number) => s.old?.[i] ?? !!slots[i].old
  const col = (s: Serie, i: number) => (was(s, i) ? colors.label : s.colorOf ? s.colorOf(s.values[i]!) : s.color)
  const tones = [...new Set(series.filter((s) => s.kind === 'bar').flatMap((s) => s.values.flatMap((v, i) => (v == null ? [] : [col(s, i)]))))]

  // Zahlen: der gewählte, der letzte, der höchste und der tiefste Wert zuerst, die übrigen nur, wo Platz ist
  const back = Array.from({ length: n }, (_, k) => n - 1 - k)
  const xs = slots.map((_, i) => x(i))
  const nums = (s: Serie) => {
    const have = back.filter((i) => s.values[i] != null)
    const byV = [...have].sort((a, b) => s.values[b]! - s.values[a]!)
    return fitLabels(xs, s.values.map((v) => (v == null ? 0 : wide(s.fmt(v), F))), [cur, ...(have.length ? [have[0], byV[0], byV[byV.length - 1]] : []), ...have], 2)
  }
  // Achse: gleichmäßig jede k-te Beschriftung vom Ende her, dazu die gewählte
  const aw = slots.map((s) => Math.max(wide(s.a, F), /^\d+$/.test(s.b) && s.b.length < 3 ? wide(s.b, F) : 0))
  const every = Math.max(1, Math.ceil((Math.max(...aw) + 9) / step))
  const la = fitLabels(xs, aw, [cur, ...back.filter((k) => (n - 1 - k) % every === 0)])
  // zweite Zeile nur, wo sie sich gegenüber der vorigen Beschriftung ändert (Tageszahl, Monat, Jahr)
  const shown = [...la].sort((p, q) => p - q)
  const fresh = shown.filter((i, k) => slots[i].b && (i === cur || !k || slots[shown[k - 1]].b !== slots[i].b))
  const lb = fitLabels(xs, slots.map((s) => wide(s.b, F)), [cur, ...fresh].filter((i) => slots[i].b))

  const lines = series.filter((s) => s.kind === 'line')
  const runs = (s: Serie) => {
    const out: { old: boolean; p: Pt[] }[] = []
    s.values.forEach((v, i) => {
      if (v == null) return
      const go = i > 0 && s.values[i - 1] != null && was(s, i - 1) === was(s, i)
      if (go) out[out.length - 1].p.push([x(i), y(s, v)])
      else out.push({ old: was(s, i), p: [[x(i), y(s, v)]] })
    })
    return out
  }
  const prevRuns = (s: Serie) => (s.prev ?? []).reduce<Pt[][]>((out, v, i, l) => {
    if (v != null) i && l[i - 1] != null ? out[out.length - 1].push([x(i), y(s, v)]) : out.push([[x(i), y(s, v)]])
    return out
  }, [])
  /** Zahl unter den Punkt, wenn die andere Linie an dieser Stelle höher liegt */
  const under = (s: Serie, i: number) => {
    const o = series.find((q) => q !== s)
    if (s.kind !== 'line') return false
    if (!o) {
      // im Tal steht die Zahl unter dem Punkt, sonst läge sie auf der Linie
      const [p, c, q] = [s.values[i - 1], s.values[i], s.values[i + 1]]
      return c != null && p != null && q != null && c < p && c < q && y(s, c) < H - 18
    }
    if (o.kind !== 'line') return false
    const [a, b] = [s.values[i], o.values[i]]
    if (a == null || b == null) return false
    const [ya, yb] = [y(s, a), y(o, b)]
    // genug Platz zwischen den Linien: Zahl über die Spitze oder unter das Tal, nicht auf die Linie
    if (Math.abs(ya - yb) >= 40) {
      const [p, q] = [s.values[i - 1] ?? a, s.values[i + 1] ?? a]
      if (a >= p && a >= q) return false
      if (a <= p && a <= q) return ya < H - 18
    }
    return (ya > yb || (ya === yb && s === two)) && ya < H - 18
  }
  const pick = (cx: number, box: DOMRect) => {
    const i = Math.floor(((cx - box.left) / box.width * w - L) / step)
    if (i >= 0 && i < n) (tick(), onSel?.(i))
  }
  const said = (i: number) => `${slots[i].full}: ${series.map((s) => `${s.label} ${s.values[i] == null ? 'kein Wert' : s.fmt(s.values[i]!)}${s.prev?.[i] != null ? `, im Vorjahr ${s.fmt(s.prev[i]!)}` : ''}`).join(', ')}`
  const act = onSel
    ? { role: 'slider' as const, tabIndex: 0, 'aria-valuemin': 0, 'aria-valuemax': n - 1, 'aria-valuenow': cur, 'aria-valuetext': n ? said(cur) : '', onClick: (e: React.MouseEvent<HTMLDivElement>) => pick(e.clientX, e.currentTarget.getBoundingClientRect()), onKeyDown: (e: React.KeyboardEvent) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) (e.preventDefault(), onSel(Math.max(0, Math.min(n - 1, cur + d)))) } }
    : { role: 'img' as const }
  if (!n) return null
  return (
    <div ref={ref} data-history aria-label={label} className={onSel ? 'cursor-pointer' : undefined} {...act}>
      <svg viewBox={`0 0 ${w} ${H + foot}`} width="100%" className="draw num block overflow-visible" aria-hidden>
        <defs>
          {tones.map((c, k) => (
            <linearGradient key={c} id={`${id}b${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={c} />
              <stop offset="1" stopColor={c} stopOpacity={0.55} />
            </linearGradient>
          ))}
          {lines.map((s) => (
            <linearGradient key={s.label} id={`${id}l${series.indexOf(s)}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity={two ? 0.16 : 0.28} />
              <stop offset="1" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <rect x={L + cur * step + 0.5} y={2} width={Math.max(4, step - 1)} height={H + foot - 4} rx={6} fill={colors.text} opacity={0.09} />
        {band && <rect x={L} width={w - L - R} y={Math.max(TOP, y(one, band[1]))} height={Math.max(1, Math.min(H, y(one, band[0])) - Math.max(TOP, y(one, band[1])))} fill={one.color} opacity={0.1} />}
        {one.ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={w - R} y1={y(one, t)} y2={y(one, t)} stroke={colors.line} strokeDasharray={t === one.lo ? undefined : '2 4'} />
            <text x={L - 6} y={y(one, t) + 4} textAnchor="end" fontSize={AX} fill={colors.label}>{(one.axis ?? one.fmt)(t)}</text>
          </g>
        ))}
        {right && two.ticks.map((t) => (
          <text key={t} x={w - R + 6} y={y(two, t) + 4} fontSize={AX} fill={colors.label}>{(two.axis ?? two.fmt)(t)}</text>
        ))}
        {series.filter((s) => s.kind === 'bar').map((s) => s.values.map((v, i) => {
          if (v == null) return null
          const top = Math.min(H - 2, y(s, v))
          const r = Math.min(1.5, H - top)
          return <path key={i} className="tone" opacity={slots[i].open ? 0.7 : 1} fill={`url(#${id}b${tones.indexOf(col(s, i))})`} d={`M${x(i) - bw / 2},${H}V${top + r}Q${x(i) - bw / 2},${top} ${x(i) - bw / 2 + r},${top}H${x(i) + bw / 2 - r}Q${x(i) + bw / 2},${top} ${x(i) + bw / 2},${top + r}V${H}Z`} />
        }))}
        {series.map((s) => s.prev && <g key={`${s.label}v`} data-prev fill="none" stroke={prevTone(s)} strokeWidth={LINE_S} strokeLinejoin="miter" strokeMiterlimit={MITER}>{prevRuns(s).map((p) => <path key={p[0][0]} d={p.length > 1 ? curve(p) : `M${p[0][0] - 4} ${p[0][1]}h8`} />)}</g>)}
        {lines.map((s) => (
          <g key={s.label}>
            {runs(s).map((r) => r.p.length === 1 ? (
              // Tag ohne Nachbarn: kurzer Strich statt Punkt
              <line key={r.p[0][0]} x1={r.p[0][0] - 4} x2={r.p[0][0] + 4} y1={r.p[0][1]} y2={r.p[0][1]} stroke={r.old ? colors.label : s.color} strokeWidth={LINE} />
            ) : (
              <g key={r.p[0][0]}>
                {!r.old && <path d={areaUnder(r.p, H)} fill={`url(#${id}l${series.indexOf(s)})`} />}
                <path d={curve(r.p)} fill="none" stroke={r.old ? colors.label : s.color} strokeWidth={LINE} strokeLinejoin="miter" strokeMiterlimit={MITER} />
              </g>
            ))}
          </g>
        ))}
        {series.map((s) => {
          const show = nums(s)
          const o = series.find((q) => q !== s)
          return s.values.map((v, i) => {
            if (v == null || !show.has(i)) return null
            const py = y(s, v)
            const t = s.fmt(v)
            const tw = wide(t, F)
            let ty = under(s, i) ? py + 16 : py - (s.kind === 'line' ? 7 : 5)
            let inside = false
            // Säule neben Linie: Zahl rutscht in die Säule, wenn sie sonst auf Punkt oder Schild der Linie läge
            if (s.kind === 'bar' && o?.values[i] != null) {
              const ly = y(o, o.values[i]!)
              if (ty > ly - 24 && ty - 10 < ly + 7) {
                ty = Math.max(py, ly + 6) + 15
                inside = true
              }
            }
            // Zahl nicht auf eine höhere Nachbarsäule setzen
            if (s.kind === 'bar' && !inside && i !== cur && s.values.some((q, k) => q != null && k !== i && Math.abs(x(k) - x(i)) < (tw + bw) / 2 - 1 && y(s, q) < ty - 1)) return null
            const pill = (s.kind === 'line' && o?.kind === 'bar') || inside
            return (
              <g key={i}>
                {pill && <rect x={x(i) - tw / 2 - 3} y={ty - F + 0.5} width={tw + 6} height={F + 4} rx={4} fill={colors.card} opacity={0.88} />}
                <text x={x(i)} y={ty} textAnchor="middle" fontSize={F} fontWeight={i === cur ? 700 : 500} fill={two ? (s.colorOf && s.kind === 'line' ? colors.text : s.kind === 'line' ? s.color : colors.text) : i === cur ? colors.text : colors.label} stroke={pill ? 'none' : colors.card} strokeWidth={pill ? 0 : 3} paintOrder="stroke">{t}</text>
              </g>
            )
          })
        })}
        {slots.map((s, i) => {
          const on = i === cur
          const st = { textAnchor: 'middle' as const, fontSize: F, fontWeight: on ? 700 : 400, fill: on ? colors.text : colors.label }
          return (
            <g key={i}>
              {la.has(i) && <text x={x(i)} y={H + 15} {...st}>{s.a}</text>}
              {lb.has(i) && <text x={x(i)} y={H + 30} {...st}>{s.b}</text>}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Legende für zwei Werte: Balkenstück oder Strich wie im Diagramm */
export function HistoryKey({ series }: { series: Serie[] }) {
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-label">
      {series.map((s) => (
        <span key={s.label} className="flex items-center gap-1.5">
          <span className={s.kind === 'bar' ? 'h-2.5 w-4 rounded-sm' : 'h-0.5 w-4'} style={{ background: s.color }} aria-hidden />
          {s.label}
        </span>
      ))}
    </div>
  )
}
