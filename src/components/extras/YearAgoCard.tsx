import { ChevronDown, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { isoDay } from '../../api/intervals'
import { useIntervals } from '../../api/queries'
import { de1, hm, typeDe } from '../../lib/format'
import { tick } from '../../lib/haptics'
import { isTodaySelected, useUi } from '../../store/uiStore'
import type { Activity } from '../../utils/biometricsEngine'
import { yearAgo, yearVerdict } from '../../utils/yearAgo'
import { Card } from '../Card'

const facts = (a: Activity) => [typeDe(a.type), a.durationSec ? `${hm(a.durationSec)} h` : '', a.distanceM ? `${de1(a.distanceM / 1000)} km` : ''].filter(Boolean).join(' · ')

export function ActRow({ a, year }: { a: Activity; year?: boolean }) {
  const open = useUi((s) => s.openWorkout)
  return (
    <li>
      <button type="button" onClick={() => (tick(), open(a.id))} className="flex min-h-12 w-full items-center gap-2 py-2 text-left active:bg-line/40">
        {year && <span className="num w-11 shrink-0 text-[14px]">{a.date.slice(0, 4)}</span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{a.name || typeDe(a.type)}</span>
          <span className="block text-xs leading-snug text-label">{facts(a)}</span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
      </button>
    </li>
  )
}

/** Heute vor einem Jahr: Einheiten des Tages, Trainingsstand damals gegen heute, derselbe Tag in früheren Jahren */
export function YearAgoCard() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const [more, setMore] = useState(false)
  const y = useMemo(() => (data ? yearAgo(data.activities, data.wellness, isoDay(date)) : null), [data, date])
  if (!y) return null
  const { then: a, now: b } = y
  const n = (v: number | null) => (v == null ? '–' : Math.round(v).toLocaleString('de-DE'))
  const rows = [
    { t: 'Fitnesspunkte', u: '', a: n(a.ctl), b: n(b.ctl), on: a.ctl != null },
    { t: 'Radleistung', u: 'W', a: n(a.eftp), b: n(b.eftp), on: a.eftp != null && b.eftp != null },
    { t: 'Training in 7 Tagen', u: 'h', a: a.sec ? hm(a.sec) : '0:00', b: b.sec ? hm(b.sec) : '0:00', on: true },
    { t: 'Strecke seit 1. Januar', u: 'km', a: n(a.km), b: n(b.km), on: a.km > 0 },
  ].filter((r) => r.on)
  const verdict = yearVerdict(y)
  const label = new Date(y.day + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div data-yearago>
      <Card title={isTodaySelected(date) ? 'Heute vor einem Jahr' : 'Ein Jahr davor'}>
        <p className="-mt-2 text-[12px] text-label">{label}</p>
        {y.acts.length ? (
          <ul className="divide-y divide-line">{(more ? y.acts : y.acts.slice(0, 1)).map((x) => <ActRow key={x.id} a={x} />)}</ul>
        ) : (
          <p className="mt-2 text-[14px] leading-snug">An dem Tag hast du nicht trainiert.</p>
        )}
        {verdict && <p className="mt-2 text-[14px] leading-snug">{verdict}</p>}
        <button type="button" data-yearago-more aria-expanded={more} onClick={() => (tick(), setMore(!more))} className="mt-1 -mb-2 flex min-h-11 w-full items-center gap-2 text-left text-[13px] font-semibold"><span className="flex-1">Vergleich mit heute{y.earlier.length > 0 && ' und frühere Jahre'}</span><ChevronDown size={16} className={`text-label transition-transform ${more ? 'rotate-180' : ''}`} aria-hidden /></button>
        {more && <table className="mt-3 w-full border-t border-line text-[13px]">
          <thead>
            <tr className="text-[12px] text-label">
              <td className="pt-2" />
              <th scope="col" className="pt-2 pl-2 text-right font-normal">damals</th>
              <th scope="col" className="pt-2 pl-2 text-right font-normal">jetzt</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.t}>
                <th scope="row" className="py-1 text-left font-normal text-label">{r.t}{r.u && ` (${r.u})`}</th>
                <td className="num py-1 pl-2 text-right text-[14px] whitespace-nowrap">{r.a}</td>
                <td className="num py-1 pl-2 text-right text-[14px] whitespace-nowrap">{r.b}</td>
              </tr>
            ))}
          </tbody>
        </table>}
        {more && y.earlier.length > 0 && (
          <div className="mt-2 border-t border-line pt-2">
            <p className="label">Derselbe Tag in früheren Jahren</p>
            <ul className="divide-y divide-line">{y.earlier.slice(0, 3).map((x) => <ActRow key={x.id} a={x} year />)}</ul>
          </div>
        )}
      </Card>
    </div>
  )
}
