import { useState } from 'react'
import { BedDouble } from 'lucide-react'
import { hm } from '../lib/format'
import { tick } from '../lib/haptics'
import { PINK, useTonight } from '../lib/useTonight'
import { useSettings } from '../store/settingsStore'
import { colors } from '../theme/tokens'
import { bedtime, LATENCY_MIN, toClock } from '../utils/sleepPlan'
import { Card } from './Card'

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const norm = (m: number) => (m < 12 * 60 ? m + 1440 : m)

/**
 * Zeitleiste: Ziel-Bettzeit → Schlafziel → Weckzeit.
 * Grün = Schlaf, der das Ziel erfüllt; rot = was durch späteres Zubettgehen fehlt.
 */
export function SleepTimeline({ compact = false }: { compact?: boolean }) {
  const t = useTonight()
  const [nowMin] = useState(() => {
    const n = new Date()
    return n.getHours() * 60 + n.getMinutes()
  })
  const [pick, setPick] = useState<number | null>(null)
  if (!t) return null
  const target = norm(t.b.bedMin)
  const wake = t.b.wakeMin + 1440
  const now = norm(nowMin)
  const bed = pick ?? (now > target && now < wake - 120 ? now : target)
  const from = Math.min(target, bed) - 45
  const to = wake + 15
  const pos = (m: number) => `${((m - from) / (to - from)) * 100}%`
  const lostMin = Math.max(0, bed - target)
  const sleepMin = wake - bed - LATENCY_MIN
  const hours = Array.from({ length: 30 }, (_, i) => Math.ceil(from / 60) * 60 + i * 60).filter((m) => m <= to)
  return (
    <div>
      <div className="relative h-8 rounded-full bg-line">
        <div className="absolute inset-y-0 rounded-full" style={{ left: pos(Math.max(bed, target) + LATENCY_MIN), right: `calc(100% - ${pos(wake)})`, background: `linear-gradient(90deg, ${colors.sleep}, ${colors.recGreen})` }} />
        {lostMin > 0 && <div className="absolute inset-y-0 rounded-l-full" style={{ left: pos(target), width: `calc(${pos(bed)} - ${pos(target)})`, background: PINK }} />}
        <div className="absolute -inset-y-1 w-1 rounded bg-white shadow" style={{ left: pos(bed) }} />
      </div>
      <div className="relative mt-1 h-3 text-[9px] text-label">
        {hours.map((m) => (
          <span key={m} className="absolute -translate-x-1/2" style={{ left: pos(m) }}>
            {(m / 60) % 24}
          </span>
        ))}
      </div>
      {!compact && (
        <>
          <input
            type="range"
            min={target - 60}
            max={target + 180}
            step={15}
            value={bed}
            onChange={(e) => setPick(Number(e.target.value))}
            className="mt-2 w-full accent-[#9BB5DA]"
            aria-label="Zubettgehzeit ausprobieren"
          />
          <p className="text-center text-xs">
            Um <b className="num">{toClock(bed)}</b> ins Bett → <b className="num">{hm(sleepMin * 60)} h</b> Schlaf
            {lostMin > 0 ? (
              <span style={{ color: PINK }}> · {hm(lostMin * 60)} h unter Ziel</span>
            ) : (
              <span style={{ color: colors.recGreen }}> · Ziel erreicht</span>
            )}
          </p>
        </>
      )}
    </div>
  )
}

/** Karte: Zubettgehzeit heute, Weckzeit, Ziel */
export function SleepPlanCard() {
  const t = useTonight()
  if (!t) return null
  const { b, wd } = t
  return (
    <Card title="Heute Nacht" action={<BedDouble size={14} className="text-label" aria-hidden />}>
      <div className="mb-3 grid grid-cols-3 text-center">
        <div>
          <p className="text-[10px] text-label">Ins Bett</p>
          <p className="num text-2xl">{toClock(b.bedMin)}</p>
        </div>
        <div>
          <p className="text-[10px] text-label">{t.goalSet ? 'Schlafziel' : 'Bedarf'}</p>
          <p className="num text-2xl">{hm(t.targetH * 3600)}</p>
        </div>
        <div>
          <p className="text-[10px] text-label">{b.free ? `${WD[wd]} frei bis` : `Wecker ${WD[wd]}`}</p>
          <p className="num text-2xl">{toClock(b.wakeMin)}</p>
        </div>
      </div>
      <SleepTimeline />
    </Card>
  )
}

/** Woche: Weckzeiten einstellen, freie Tage */
export function SleepWeek() {
  const wake = useSettings((s) => s.wake)
  const setWake = useSettings((s) => s.setWake)
  const t = useTonight()
  if (!t) return null
  const order = [1, 2, 3, 4, 5, 6, 0]
  return (
    <Card title="Weckzeiten">
      <div className="grid grid-cols-7 gap-1 text-center">
        {order.map((d) => {
          const b = bedtime(wake, d, t.targetH, Math.max(0, -t.bank.balanceH))
          return (
            <div key={d} className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-label">{WD[d]}</span>
              <button
                type="button"
                onClick={() => (tick(), setWake(d, wake[d] ? '' : '06:00'))}
                className={`h-6 w-full rounded-md text-[10px] font-semibold ${wake[d] ? 'bg-line' : 'border border-dashed border-line text-label'}`}
                aria-label={`${WD[d]} ${wake[d] ? 'als frei markieren' : 'Wecker setzen'}`}
              >
                {wake[d] ? 'Wecker' : 'frei'}
              </button>
              {wake[d] ? (
                <label className="relative block w-full">
                  <span className="num block rounded-md border border-line py-0.5 text-center text-[11px]">{wake[d]}</span>
                  <input type="time" value={wake[d]} onChange={(e) => setWake(d, e.target.value)} className="absolute inset-0 h-full w-full opacity-0" aria-label={`Weckzeit ${WD[d]}`} />
                </label>
              ) : (
                <span className="num text-[11px] text-label">{toClock(b.wakeMin)}</span>
              )}
              <span className="num text-[9px] text-label">↓ {toClock(b.bedMin)}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-[10px] text-label">Freie Tage: Ausschlafen nach Schlafschuld, höchstens 2 h länger.</p>
    </Card>
  )
}

