import { Activity as ActIcon, ChevronRight } from 'lucide-react'
import { de1, hm, typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { activityLoad, strainFromLoad, type Activity } from '../utils/biometricsEngine'
import { Card } from './Card'

export function ActivityList({ acts }: { acts: Activity[] }) {
  const openWorkout = useUi((s) => s.openWorkout)
  return (
    <Card title="Aktivitäten">
        {acts.length === 0 ? (
          <p className="text-sm text-label">Keine Aktivität an diesem Tag.</p>
        ) : (
          <ul className="-mx-2">
            {acts.map((a) => {
              const load = activityLoad(a)
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => (tick(), openWorkout(a.id))} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-left active:bg-line/60">
                    <span className="num grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 text-xs" style={{ borderColor: colors.strain }}>
                      {load != null ? de1(strainFromLoad(load)) : <ActIcon size={16} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{a.name || typeDe(a.type)}</span>
                      <span className="block text-xs text-label">
                        {typeDe(a.type)} · {a.start.slice(11, 16)} · {hm(a.durationSec)} h{a.avgHr ? ` · Ø ${Math.round(a.avgHr)} bpm` : ''}
                      </span>
                    </span>
                    <ChevronRight size={16} className="text-label" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
  )
}
