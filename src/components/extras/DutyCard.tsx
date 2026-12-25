import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useDaily, useIntervals } from '../../api/queries'
import { hm } from '../../lib/format'
import { useShifts } from '../../store/shiftStore'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { addDaysIso } from '../../utils/biometricsEngine'
import { dutyEffects, dutyForm, dutyVerdict, dutyWeek, GROUP, MIN_DAYS, streakAt } from '../../utils/duty'
import { KIND_LABEL, minOfDay, shiftOn, type ShiftKind } from '../../utils/shifts'
import { toClock } from '../../utils/sleepPlan'
import { Card } from '../Card'
import { useStop, useTrainWindow } from './hooks'

const SHORT: Record<ShiftKind, string> = { frueh: 'Früh', tag: 'Tag', spaet: 'Spät', nacht: 'Nacht' }
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

/** Dienst und Training zusammen: Woche, kommende Dienste, freies Fenster heute, eigener Vergleich */
export function DutyCard() {
  const date = useUi((s) => s.date)
  const { shifts, to } = useShifts()
  const { data } = useIntervals()
  const rows = useDaily(date, 180)
  const win = useTrainWindow(date)
  const stop = useStop(date)
  const day = isoDay(date)
  const effects = useMemo(() => dutyEffects(shifts, rows), [shifts, rows])
  if (!shifts.length || !data) return null
  const wk = dutyWeek(shifts, day)
  const train = data.activities.filter((a) => a.date <= day && a.date > addDaysIso(day, -7)).reduce((s, a) => s + (a.durationSec ?? 0), 0)
  const streak = streakAt(shifts, day)
  const today = shiftOn(shifts, day)
  // Pause oder Limit erreicht: kein Zeitfenster und kein Abschlag mehr nennen
  const cut = stop ? null : dutyForm(shifts, day)
  const verdict = dutyVerdict(effects)
  const next = Array.from({ length: 7 }, (_, i) => addDaysIso(day, i)).filter((d) => !to || d <= to)
  const tile = 'rounded-md bg-line/50 px-1 py-1.5 text-center'
  return (
    <Card title="Dienst und Belastung">
      <div className="grid grid-cols-3 gap-2">
        <div className={tile}>
          <p className="num text-xl">{hm(wk.hours * 3600)}</p>
          <p className="text-[12px] text-label">h Dienst</p>
        </div>
        <div className={tile}>
          <p className="num text-xl">{hm(train)}</p>
          <p className="text-[12px] text-label">h Training</p>
        </div>
        <div className={tile}>
          <p className="num text-xl">{streak}</p>
          <p className="text-[12px] text-label">in Folge</p>
        </div>
      </div>
      <p className="mt-1.5 text-[12px] text-label">Letzte 7 Tage, {wk.n} {wk.n === 1 ? 'Dienst' : 'Dienste'}</p>
      <p className="mt-2.5 border-l-2 pl-2.5 text-[13px] leading-snug" style={{ borderColor: cut ? colors.recYellow : colors.strain }}>
        {today ? `${KIND_LABEL[today.kind]} ${toClock(minOfDay(today.start))} bis ${toClock(minOfDay(today.end))} Uhr. ` : `${isTodaySelected(date) ? 'Heute' : 'An diesem Tag'} kein Dienst. `}
        {stop}
        {!stop && win && `Zeit für Training: ${toClock(win.from)} bis ${toClock(win.to)} Uhr${win.hardUntil == null ? ', nur locker' : win.hardUntil < win.to ? `, harte Einheiten bis ${toClock(win.hardUntil)} Uhr` : ''}. `}
        {today && !win && !stop && 'Kein sinnvolles Zeitfenster für Training. '}
        {cut?.why}
      </p>
      {next.length > 0 && (
        <ul className="mt-3 grid gap-1" style={{ gridTemplateColumns: `repeat(${next.length}, minmax(0, 1fr))` }} aria-label="Dienste der nächsten Tage">
          {next.map((d) => {
            const s = shiftOn(shifts, d)
            return (
              <li key={d} className={`rounded-md py-1.5 text-center ${s ? 'bg-line/50' : 'bg-rec-green/10'}`}>
                <span className="block text-[12px] text-label">{WD[new Date(d + 'T12:00:00').getDay()]}</span>
                <span className="block text-[12px] font-semibold">{s ? SHORT[s.kind] : 'frei'}</span>
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-3 border-t border-line pt-3">
        <p className="mb-1.5 text-[13px] font-semibold">Am Morgen danach</p>
        {effects.length > 0 && (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[12px] text-label">
                <th className="py-1 text-left font-normal">nach</th>
                <th className="py-1 text-right font-normal">Erholung</th>
                <th className="py-1 text-right font-normal">Schlaf</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {effects.map((x) => (
                <tr key={x.group}>
                  <td className="py-1.5">{GROUP[x.group]}</td>
                  <td className="num py-1.5 text-right">{x.recovery ? `${Math.round(x.recovery.mean)} %` : '–'}</td>
                  <td className="num py-1.5 text-right">{x.sleepH ? `${hm(x.sleepH.mean * 3600)} h` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-1.5 text-[13px] leading-snug text-label">{verdict ?? `Für den Vergleich braucht es mindestens ${MIN_DAYS} gemessene Morgen nach einer Dienstart und nach freien Tagen.`}</p>
      </div>
    </Card>
  )
}
