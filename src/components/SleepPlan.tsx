import { BedDouble } from 'lucide-react'
import { hoursDe } from '../lib/format'
import { useSettings } from '../store/settingsStore'
import { colors } from '../theme/tokens'
import { bedtime, deltaIfBed, toClock, toMin } from '../utils/sleepPlan'
import { Card } from './Card'
import { PINK, useTonight } from '../lib/useTonight'
import { useState } from 'react'

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const FROM = 20 * 60
const TO = 25 * 60

/** Zeitleiste 20–1 Uhr: grün = Bedarf gedeckt, pink = neue Schlafschuld */
export function SleepTimeline({ compact = false }: { compact?: boolean }) {
  const t = useTonight()
  const [nowMin] = useState(() => {
    const now = new Date()
    return now.getHours() * 60 + now.getMinutes() + (now.getHours() < 5 ? 1440 : 0)
  })
  if (!t) return null
  const { b } = t
  const steps = Array.from({ length: (TO - FROM) / 15 }, (_, i) => FROM + i * 15)
  const pos = (min: number) => `${((min - FROM) / (TO - FROM)) * 100}%`
  const bed = b.bedMin < 12 * 60 ? b.bedMin + 1440 : b.bedMin
  const late = bed + 60
  return (
    <div>
      <div className="relative h-7 overflow-hidden rounded-full">
        <div className="flex h-full">
          {steps.map((s) => {
            const d = deltaIfBed(b, s % 1440)
            const a = Math.min(1, -d / 2.5)
            return <div key={s} className="h-full flex-1" style={{ background: d >= -0.01 ? colors.recGreen : PINK, opacity: d >= -0.01 ? 0.85 : 0.35 + a * 0.65 }} />
          })}
        </div>
        {bed >= FROM && bed <= TO && <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: pos(bed) }} />}
        {nowMin >= FROM && nowMin <= TO && <div className="absolute inset-y-0 w-0.5 bg-black/60" style={{ left: pos(nowMin) }} />}
      </div>
      <div className="mt-1 flex justify-between text-[9px] text-label">
        {[20, 21, 22, 23, 0, 1].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      {!compact && late <= TO && (
        <p className="mt-1 text-[11px] text-label">
          Um {toClock(late)} im Bett: <span style={{ color: PINK }}>−{hoursDe(-deltaIfBed(b, late % 1440))}</span> neue Schlafschuld
        </p>
      )}
    </div>
  )
}

/** Karte: Zubettgehzeit heute, Weckzeit, Ausschlaf-Empfehlung */
export function SleepPlanCard() {
  const t = useTonight()
  if (!t) return null
  const { b, bank, wd } = t
  const debt = Math.max(0, -bank.balanceH)
  return (
    <Card title="Schlafplan heute Nacht" action={<BedDouble size={14} className="text-label" aria-hidden />}>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] text-label">ins Bett um</p>
          <p className="num text-3xl">{toClock(b.bedMin)}</p>
        </div>
        <div className="text-right text-xs">
          <p className="text-label">{b.free ? `${WD[wd]} frei · ausschlafen bis` : `Wecker ${WD[wd]}`}</p>
          <p className="num text-lg">{toClock(b.wakeMin)}</p>
          <p className="text-[10px] text-label">Bedarf {hoursDe(b.needMin / 60)}</p>
        </div>
      </div>
      <div className="mt-3">
        <SleepTimeline />
      </div>
      {debt >= 1 && !b.free && <p className="mt-2 text-[11px]">Schuld {hoursDe(debt)}: Heute 30 min früher ins Bett baut sie ab, ohne den Rhythmus zu verschieben.</p>}
    </Card>
  )
}

/** Woche: Weckzeiten einstellen, freie Tage, Zubettgehzeiten */
export function SleepWeek() {
  const wake = useSettings((s) => s.wake)
  const setWake = useSettings((s) => s.setWake)
  const t = useTonight()
  if (!t) return null
  const order = [1, 2, 3, 4, 5, 6, 0]
  return (
    <Card title="Wochenplan">
      <ul className="space-y-1">
        {order.map((d) => {
          const b = bedtime(wake, d, 8 + t.need.strainH, Math.max(0, -t.bank.balanceH))
          return (
            <li key={d} className="grid grid-cols-[2rem_1fr_auto_auto] items-center gap-2 text-sm">
              <span className="text-label">{WD[d]}</span>
              <span className="text-[11px] text-label">
                Bett {toClock(b.bedMin)}
                {b.free ? ' · ausschlafen' : ''}
              </span>
              <input
                type="time"
                value={wake[d]}
                onChange={(e) => setWake(d, e.target.value)}
                className="num min-h-9 rounded-lg border border-line bg-transparent px-1.5 text-sm"
                aria-label={`Weckzeit ${WD[d]}`}
              />
              <button type="button" onClick={() => setWake(d, wake[d] ? '' : toClock(toMin('06:00')))} className={`min-h-9 rounded-lg border px-2 text-[11px] ${wake[d] ? 'border-line text-label' : 'border-text'}`}>
                {wake[d] ? 'frei?' : 'frei'}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[10px] text-label">Weckzeiten stellst du hier ein. Intervals liefert keine Uhrzeiten von der Uhr.</p>
    </Card>
  )
}
