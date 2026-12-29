import { useMemo, useState } from 'react'
import { isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { de1, hm } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { monday, SPORT_RE } from '../utils/sport'
import { Card } from './Card'

type Sp = 'all' | 'run' | 'ride' | 'other'
const SP_LABEL: Record<Sp, string> = { all: 'Alle', run: 'Laufen', ride: 'Rad', other: 'Sonstige' }
const isSp = (a: Activity, s: Sp) => (s === 'all' ? true : s === 'other' ? !SPORT_RE.run.test(a.type) && !SPORT_RE.ride.test(a.type) : SPORT_RE[s].test(a.type))
const sum = (l: Activity[], f: (a: Activity) => number | null | undefined) => l.reduce((s, a) => s + (f(a) ?? 0), 0)

/** Wochenübersicht im Stil eines Trainingsprotokolls: diese Woche je Sportart, Vergleich zur Vorwoche, 12 Wochen Verlauf */
export function WeekSummary() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const [sp, setSp] = useState<Sp>('all')
  const end = isoDay(date)
  const r = useMemo(() => {
    const acts = (data?.activities ?? []).filter((a) => isSp(a, sp) && a.date <= end)
    const m0 = monday(end)
    const weeks = Array.from({ length: 12 }, (_, i) => {
      const start = addDaysIso(m0, -7 * (11 - i))
      const l = acts.filter((a) => a.date >= start && a.date < addDaysIso(start, 7))
      return { start, n: l.length, h: sum(l, (a) => a.durationSec) / 3600, km: sum(l, (a) => a.distanceM) / 1000, hm: sum(l, (a) => a.elevationM), load: sum(l, (a) => a.load) }
    })
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = addDaysIso(m0, i)
      return { d, h: sum(acts.filter((a) => a.date === d), (a) => a.durationSec) / 3600 }
    })
    // laufende Woche gegen dieselben Wochentage der Vorwoche, sonst stünde bis Sonntag fast immer ein Minus
    const l = acts.filter((a) => a.date >= addDaysIso(m0, -7) && a.date <= addDaysIso(end, -7))
    const before = { n: l.length, h: sum(l, (a) => a.durationSec) / 3600, km: sum(l, (a) => a.distanceM) / 1000, hm: sum(l, (a) => a.elevationM) }
    return { weeks, before, days, has: (s: Sp) => (data?.activities ?? []).some((a) => isSp(a, s)) }
  }, [data, sp, end])
  const cur = r.weeks[11]
  const prev = r.before
  const avg4 = r.weeks.slice(7, 11)
  const a4 = (k: 'h' | 'km') => avg4.reduce((s, w) => s + w[k], 0) / 4
  const maxH = Math.max(...r.weeks.map((w) => w.h), 0.1)
  const maxD = Math.max(...r.days.map((d) => d.h), 0.1)
  const showKm = sp !== 'other' && cur.km + r.weeks[10].km > 0
  const delta = (v: number, p: number) => (p > 0 ? Math.round(((v - p) / p) * 100) : null)
  const stats = [
    { k: 'Einheiten', v: String(cur.n), d: cur.n - prev.n, abs: true },
    { k: 'Zeit', v: hm(cur.h * 3600), d: delta(cur.h, prev.h) },
    ...(showKm ? [{ k: 'Distanz', v: `${de1(cur.km)} km`, d: delta(cur.km, prev.km) }] : []),
    ...(cur.hm > 0 ? [{ k: 'Höhenmeter', v: `${Math.round(cur.hm)} m`, d: delta(cur.hm, prev.hm) }] : []),
  ]
  const opts = (['all', 'run', 'ride', 'other'] as Sp[]).filter((s) => s === 'all' || r.has(s))
  const WD = ['M', 'D', 'M', 'D', 'F', 'S', 'S']
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-y-1">
        <h2 className="label">Diese Woche <span className="font-normal normal-case tracking-normal">· gegen dieselben Tage letzte Woche</span></h2>
        <div className="flex gap-1" role="tablist" aria-label="Sportart">
          {opts.map((s) => (
            <button key={s} type="button" role="tab" aria-selected={sp === s} onClick={() => (tick(), setSp(s))} className={`min-h-7 rounded px-2 text-xs font-semibold ${sp === s ? 'bg-text text-bg' : 'text-label'}`}>
              {SP_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      <div className={`grid gap-2 ${stats.length > 3 ? 'grid-cols-4' : 'grid-cols-3'}`}>
        {stats.map((s) => (
          <div key={s.k}>
            <p className="text-[12px] text-label">{s.k}</p>
            <p className="num text-[17px] leading-tight whitespace-nowrap">{s.v}</p>
            {s.d != null && s.d !== 0 && (
              <p className="num text-[12px] whitespace-nowrap" style={{ color: s.d > 0 ? colors.recGreen : colors.recRed }} title="gegen dieselben Tage der letzten Woche">
                {s.d > 0 ? '▲ ' : '▼ '}
                {Math.abs(s.d)}
                {s.abs ? '' : ' %'}
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 flex h-10 items-end gap-1" aria-label="Trainingszeit je Wochentag">
        {r.days.map((d, i) => (
          <div key={d.d} className="flex flex-1 flex-col items-center gap-0.5">
            <div className="w-full rounded-t-sm" style={{ height: `${d.h ? Math.max(4, (d.h / maxD) * 28) : 2}px`, background: d.h ? colors.strain : 'var(--color-line)' }} />
            <span className={`text-[12px] ${d.d === end ? 'font-bold text-text' : 'text-label'}`}>{WD[i]}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 border-t border-line pt-2">
        <div className="flex items-baseline justify-between text-[12px] text-label">
          <span>12 Wochen · Zeit</span>
          <span>
            Ø 4 Wochen: <span className="num text-text">{hm(a4('h') * 3600)} h</span>
            {showKm && (
              <>
                {' '}· <span className="num text-text">{de1(a4('km'))} km</span>
              </>
            )}
          </span>
        </div>
        <div className="mt-1.5 flex h-12 items-end gap-[3px]">
          {r.weeks.map((w, i) => (
            <div key={w.start} className="flex-1 rounded-t-sm" title={`${w.start}: ${hm(w.h * 3600)} h`} style={{ height: `${w.h ? Math.max(3, (w.h / maxH) * 48) : 2}px`, background: i === 11 ? colors.strain : alpha(colors.strain, 40) }} />
          ))}
        </div>
      </div>
    </Card>
  )
}
