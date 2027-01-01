import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useDaily } from '../../api/queries'
import { tick } from '../../lib/haptics'
import { hm } from '../../lib/format'
import { useShifts } from '../../store/shiftStore'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { dutyCompare, dutyVerdict, groupName, MIN_NIGHTS, type Diff, type DutyKey, type DutyStat, type Stat } from '../../utils/dutyCompare'
import { Card } from '../Card'
import { MoreView } from '../Findings'

const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±')
const COLS: { k: DutyKey; t: string; show: (v: number) => string; diff: (d: number) => string; up: 1 | -1 }[] = [
  { k: 'sleepH', t: 'Schlaf', show: (v) => `${hm(v * 3600)} h`, diff: (d) => `${sign(Math.round(d * 60))}${Math.abs(Math.round(d * 60))} min`, up: 1 },
  { k: 'hrv', t: 'HRV', show: (v) => `${Math.round(v)} ms`, diff: (d) => `${sign(Math.round(d))}${Math.abs(Math.round(d))} ms`, up: 1 },
  { k: 'rhr', t: 'Ruhepuls', show: (v) => `${Math.round(v)} bpm`, diff: (d) => `${sign(Math.round(d))}${Math.abs(Math.round(d))} bpm`, up: -1 },
]
const tone = (d: Diff, up: 1 | -1) => (!d.clear ? colors.label : d.d * up > 0 ? colors.recGreen : colors.recRed)
const dayDe = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })

function details(x: DutyStat, free: DutyStat): [string, string][] {
  const span = (s: Stat, u: string, f: (v: number) => string | number = Math.round) => `${f(s.min)} bis ${f(s.max)} ${u}`
  const out: [string, string][] = [['Gemessene Nächte danach', String(x.nights)]]
  if (x.sleepBefore) {
    const d = x !== free && free.sleepBefore ? Math.round((x.sleepBefore.mean - free.sleepBefore.mean) * 60) : null
    out.push(['Schlaf in der Nacht davor', `${hm(x.sleepBefore.mean * 3600)} h${d == null ? '' : ` (${sign(d)}${Math.abs(d)} min)`}`])
  }
  if (x.after.sleepH) out.push(['Schlaf danach, Spanne', span(x.after.sleepH, 'h', (v) => hm(v * 3600))])
  if (x.after.hrv) out.push(['HRV danach, Spanne', span(x.after.hrv, 'ms')])
  if (x.after.rhr) out.push(['Ruhepuls danach, Spanne', span(x.after.rhr, 'bpm')])
  if (x.load) out.push(['Trainingslast am selben Tag', String(Math.round(x.load.mean))])
  return out
}

/** Welcher Dienst kostet am meisten: Schlaf, HRV und Ruhepuls am Morgen nach jeder Dienstart, verglichen mit freien Tagen */
export function DutyCompareCard() {
  const date = useUi((s) => s.date)
  const { shifts, to } = useShifts()
  const rows = useDaily(date, 180)
  const [open, setOpen] = useState<string | null>(null)
  const list = useMemo(() => dutyCompare(shifts, rows, (d) => !to || d <= to), [shifts, rows, to])
  const free = list.at(-1)
  if (!free) return null
  const verdict = dutyVerdict(list, shifts)
  return (
    <Card to="duty" title="Dienste im Vergleich">
      <p className="text-[14px] leading-snug">{verdict ?? `Der Vergleich startet, sobald nach einer Dienstart und nach freien Tagen je ${MIN_NIGHTS} Nächte gemessen sind.`}</p>
      <ul className="mt-2 divide-y divide-line">
        {list.map((x) => {
          const ready = COLS.some((c) => x.after[c.k])
          const on = open === x.group && ready
          const rec = x.after.recovery
          const head = (
            <span className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-[13.5px] font-semibold">{groupName(x.group, shifts)}</span>
              <span className="ml-auto text-[12.5px] text-label">
                {!ready ? (
                  <>{Math.min(x.nights, MIN_NIGHTS)} von {MIN_NIGHTS} Nächten{x.readyOn && `, komplett ${dayDe(x.readyOn)}`}</>
                ) : rec ? (
                  <>Erholung <span className="num text-[13.5px] text-text">{Math.round(rec.mean)} %</span></>
                ) : (
                  <>{x.nights} Nächte</>
                )}
              </span>
            </span>
          )
          if (!ready) return <li key={x.group} className="py-2.5 last:pb-0">{head}</li>
          return (
            <li key={x.group} className="py-2.5 last:pb-0">
              <button type="button" aria-expanded={on} data-duty={x.group} onClick={() => (tick(), setOpen(on ? null : x.group))} className="block w-full text-left active:opacity-80">
                {head}
                <span className="mt-1.5 flex items-end gap-1">
                  <span className="grid min-w-0 flex-1 grid-cols-3 gap-2">
                    {COLS.map((c) => {
                      const v = x.after[c.k]
                      const d = x.diff[c.k]
                      return (
                        <span key={c.k} className="min-w-0">
                          <span className="block text-[12px] text-label">{c.t}</span>
                          <span className="num block text-[14px]">{v ? c.show(v.mean) : '–'}</span>
                          {d && <span className="num block text-[12px]" style={{ color: tone(d, c.up) }}>{c.diff(d.d)}</span>}
                        </span>
                      )
                    })}
                  </span>
                  <ChevronDown size={15} className={`mb-0.5 shrink-0 text-label ${on ? 'rotate-180' : ''}`} aria-hidden />
                </span>
              </button>
              {on && <MoreView m={{ rows: details(x, free) }} />}
            </li>
          )
        })}
      </ul>
      <p className="mt-2.5 text-[12px] leading-snug text-label">Werte am Morgen danach, letzte 180 Tage. Kleine Zahl: Abstand zu freien Tagen, farbig bei klarem Unterschied.</p>
    </Card>
  )
}
