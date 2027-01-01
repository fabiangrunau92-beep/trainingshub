import { useIntervals, usePaceCurves, useSportZones } from '../api/queries'
import { criticalSpeed, HARD_HR, type CriticalSpeed } from '../utils/criticalSpeed'
import { clockS, paceS } from '../utils/predict'
import { isTodaySelected, useUi } from '../store/uiStore'
import { Card } from './Card'

const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
const pace = (mps: number) => paceS(1000 / mps)

/** Vergleich mit dem Bestwert des Jahres in s/km */
const against = (now: CriticalSpeed, best: CriticalSpeed | null) => (best && best.date !== now.date ? Math.round(1000 / now.cs - 1000 / best.cs) : 0)

/** Dauertempo (Critical Speed) aus den Bestzeiten im Training */
export function CriticalSpeedCard() {
  const { data } = useIntervals()
  const today = useUi((s) => isTodaySelected(s.date))
  const { data: curves } = usePaceCurves()
  const lthr = useSportZones('Run')?.lthr ?? null
  if (!data || !curves?.length || !lthr) return null
  const { now, best, year } = criticalSpeed(curves, data.activities, lthr)
  const c = now ?? best
  const need = Math.ceil(HARD_HR * lthr)
  const slower = now ? against(now, best) : 0
  const rank = !year ? '' : slower >= 3 ? ` Zu deinem besten Wert der letzten 12 Monate fehlen ${slower} Sekunden pro Kilometer.` : now?.date === best?.date ? ' Das ist dein bester Wert der letzten 12 Monate.' : ''
  return (
    <Card to="pace" title="Dein Dauertempo" info={c && <p>Geschätzt aus {c.distM / 1000} km in {clockS(c.sec)}, Spanne {pace(c.hi)} bis {pace(c.lo)} /km. Warst du dabei nicht am Limit, liegt dein echtes Dauertempo höher.</p>}>
      {c && (
        <div className="flex items-baseline justify-between gap-2">
          <p className={`num text-3xl ${now ? '' : 'text-label'}`}>
            {pace(c.cs)} <span className="text-sm font-medium text-label">/km</span>
          </p>
          <p className="text-right text-[12px] leading-tight text-label">{now ? 'Stand' : 'zuletzt am'} {dm(c.date)}</p>
        </div>
      )}
      <p data-tempo className={`text-[13.5px] leading-snug ${c ? 'mt-2' : ''}`}>
        {now
          ? `Dieses Tempo kannst du nach der Schätzung lange halten, darüber wirst du deutlich schneller müde.${rank}`
          : `In den letzten 90 Tagen war kein Lauf über 3 oder 5\u00a0km hart genug, deshalb gibt es gerade keinen aktuellen Wert. Dafür braucht es einen zügigen Lauf ab 3\u00a0km mit einem Puls von im Schnitt mindestens ${need}.`}
      </p>
      {!today && <p className="mt-2 text-[12px] text-label">Stand heute, nicht vom gewählten Tag.</p>}
    </Card>
  )
}
