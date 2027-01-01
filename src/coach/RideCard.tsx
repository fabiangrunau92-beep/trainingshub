import { Bike } from 'lucide-react'
import { Card } from '../components/Card'
import { Chip } from '../components/Chip'
import { Sparkline } from '../components/Sparkline'
import { useShifts } from '../store/shiftStore'
import { colors } from '../theme/tokens'
import { nb } from '../utils/nb'
import type { CoachNow } from './coachNow'
import { rested } from './performance'
import { rideGoal, rideText } from './rideGoal'

/** Ziel „am Rad besser werden“: Schwelle, Watt bei gleichem Puls und was die Woche dafür tut */
export function RideCard({ now }: { now: CoachNow }) {
  const shifts = useShifts((s) => s.shifts)
  const g = now.data && rideGoal(rested(now.data.activities, shifts), now.data.wellness, now.w, now.p.day)
  if (!g) return null
  const d = g.delta
  return (
    <div data-ridegoal>
      <Card title="Am Rad besser werden" action={<Bike size={18} color={colors.strain} aria-hidden />} info={<><p>Die Schwelle ist die Leistung, die du etwa eine Stunde halten könntest. Intervals schätzt sie aus deinen Fahrten (eFTP), sie steigt nur, wenn du dich auch mal richtig anstrengst.</p><p>Harte und lange Einheiten legt der Plan zuerst aufs Rad, weil dort der Aufprall vom Laufen fehlt. Mindestens vier von zehn Ausdauereinheiten sollen Fahrten sein, solange kein Laufziel ansteht. Das sind eigene Regeln.</p></>}>
        {g.ftp != null && (
          <div className="mb-3 flex items-end gap-4">
            <div className="shrink-0">
              <p className="text-[12px] text-label">Geschätzte Schwelle</p>
              <p className="flex items-baseline gap-1"><span className="num text-3xl leading-tight">{g.ftp}</span><span className="text-sm text-label">W</span></p>
              {d != null && <Chip c={d >= 3 ? colors.recGreen : d <= -3 ? colors.recYellow : colors.label}>{d > 0 ? '+' : d < 0 ? '−' : '±'}{Math.abs(d)} W in 6 Wochen</Chip>}
            </div>
            <div className="min-w-0 flex-1"><Sparkline values={g.series} color={colors.strain} height={56} /><p className="mt-1 text-right text-[12px] text-label">6 Monate</p></div>
          </div>
        )}
        <div className="space-y-1.5 text-[14.5px] leading-relaxed">{rideText(g).map((t) => <p key={t}>{nb(t)}</p>)}</div>
      </Card>
    </div>
  )
}
