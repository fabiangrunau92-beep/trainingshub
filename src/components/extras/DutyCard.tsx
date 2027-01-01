import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useDaily, useIntervals } from '../../api/queries'
import { hm } from '../../lib/format'
import { useShifts } from '../../store/shiftStore'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { addDaysIso } from '../../utils/biometricsEngine'
import { dutyForm, dutyWeek, streakAt } from '../../utils/duty'
import { dutyCompare, dutyVerdict } from '../../utils/dutyCompare'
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
  const verdict = useMemo(() => dutyVerdict(dutyCompare(shifts, rows, (d) => !to || d <= to), shifts), [shifts, rows, to])
  if (!shifts.length || !data) return null
  const wk = dutyWeek(shifts, day)
  const train = data.activities.filter((a) => a.date <= day && a.date > addDaysIso(day, -7)).reduce((s, a) => s + (a.durationSec ?? 0), 0)
  const streak = streakAt(shifts, day)
  const today = shiftOn(shifts, day)
  // Pause oder Limit erreicht: kein Zeitfenster und kein Abschlag mehr nennen
  const cut = stop ? null : dutyForm(shifts, day)
  const next = Array.from({ length: 7 }, (_, i) => addDaysIso(day, i)).filter((d) => !to || d <= to)
  const tile = 'rounded-md bg-line/50 px-1 py-1.5 text-center'
  return (
    <Card to="duty" title="Dienst und Belastung">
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
          <p className="text-[12px] text-label">{streak === 1 ? 'Dienst' : 'Dienste'} in Folge</p>
        </div>
      </div>
      <p className="mt-1.5 text-[12px] text-label">Letzte 7 Tage, {wk.n} {wk.n === 1 ? 'Dienst' : 'Dienste'}</p>
      <p className="mt-2.5 border-l-2 pl-2.5 text-[13px] leading-snug" style={{ borderColor: cut ? colors.recYellow : colors.strain }}>
        {today ? `Dein ${KIND_LABEL[today.kind]} geht von ${toClock(minOfDay(today.start))} bis ${toClock(minOfDay(today.end))} Uhr. ` : `${isTodaySelected(date) ? 'Heute' : 'An diesem Tag'} hast du keinen Dienst. `}
        {stop}
        {!stop && win && `Zum Trainieren bleibt Zeit von ${toClock(win.from)} bis ${toClock(win.to)} Uhr${win.hardUntil == null ? ', aber nur locker' : win.hardUntil < win.to ? `, harte Einheiten besser nur bis ${toClock(win.hardUntil)} Uhr` : ''}. `}
        {today && !win && !stop && 'Für Training bleibt daneben kein sinnvolles Zeitfenster. '}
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
      {verdict && <p className="mt-3 border-t border-line pt-3 text-[13px] leading-snug text-label">{verdict}</p>}
    </Card>
  )
}
