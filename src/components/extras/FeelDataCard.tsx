import { useClockNow } from '../../lib/clock'
import { isoDay } from '../../api/intervals'
import { useDayMetrics } from '../../api/queries'
import { useHome } from '../../store/homeStore'
import { useFeelLog } from '../../store/feelStore'
import { useJournal } from '../../store/journalStore'
import { useSettings } from '../../store/settingsStore'
import { useShifts } from '../../store/shiftStore'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { colors, recoveryColor } from '../../theme/tokens'
import { FEEL, feelLevel, feelVerdict, type Level } from '../../utils/feel'
import { localDay, wakeOn } from '../../utils/shifts'
import { usualWake } from '../../utils/sleepPlan'
import { Card } from '../Card'
import { FeelButtons, FeelCard } from '../feel/FeelParts'
import { saveTap, useFeelNow } from '../feel/useFeel'
import { useDataStatus } from './hooks'
import { listDe } from '../../utils/dataStatus'

const TONE: Record<Level, string> = { 0: colors.recRed, 1: colors.recYellow, 2: colors.recGreen }

export const useFeeling = (day: string) => useJournal((s) => s.entries[day]?.feeling ?? null)

/** Ist die Frage heute noch offen? Bis 14 Uhr, nach einem Tagschlaf bis 4 Stunden nach dem Aufstehen */
export function useFeelOpen(date: Date): boolean {
  const day = isoDay(date)
  const f = useFeeling(day)
  const on = useHome((s) => s.prefs.checkin)
  const shifts = useShifts((s) => s.shifts)
  const wake = useSettings((s) => s.wake)
  const now = useClockNow()
  const min = now.getHours() * 60 + now.getMinutes()
  const log = useFeelLog((s) => s.log)
  return on && f == null && !log.some((x) => localDay(x.t) === day) && isTodaySelected(date) && min < Math.max(14 * 60, wakeOn(shifts, day, usualWake(wake), 8) + 240)
}

/** Die Frage am Morgen, bewusst ohne Werte und ohne Schätzung daneben */
export function FeelAsk({ inSheet = false }: { inSheet?: boolean }) {
  const n = useFeelNow()
  return (
    <fieldset data-feelask className={inSheet ? '' : 'card p-4'}>
      <legend className={inSheet ? 'mb-3 text-[16px] font-bold' : 'label float-left mb-3 w-full'}>Wie fühlst du dich gerade?</legend>
      <div className="clear-both"><FeelButtons pick={(k) => saveTap(k, n, true)} /></div>
      <p className="mt-2 text-[12px] leading-snug text-label">Erst tippen, dann die Werte ansehen. Danach siehst du, ob beides zusammenpasst.</p>
    </fieldset>
  )
}

/** Gefühl neben Erholung mit Einordnung; null ohne Antwort */
export function FeelResult({ date, inSheet = false }: { date: Date; inSheet?: boolean }) {
  const day = isoDay(date)
  const f = useFeeling(day)
  const m = useDayMetrics(date)
  const st = useDataStatus(date)
  if (f == null) return null
  const r = m?.recovery ?? null
  const v = m && feelVerdict(f, m)
  const tile = 'min-w-0 rounded-md bg-line/50 px-3 py-2'
  const body = (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div className={tile}>
          <p className="text-[12px] text-label">Dein Gefühl</p>
          <p className="text-lg leading-tight font-bold" style={{ color: TONE[feelLevel(f)] }}>{FEEL[f - 1]}</p>
        </div>
        <div className={tile}>
          <p className="text-[12px] text-label">Erholung</p>
          <p className="num text-lg leading-tight" style={{ color: r != null ? recoveryColor(r) : undefined }}>{r != null ? `${Math.round(r)} %` : '–'}</p>
        </div>
      </div>
      {v ? (
        <>
          <p className="mt-2.5 text-[14px] leading-snug font-semibold">{v.title}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-label">{v.text}</p>
        </>
      ) : (
        <p className="mt-2.5 text-[13px] leading-snug text-label">{st?.missing.length ? `Es ${st.missing.length > 1 ? 'fehlen' : 'fehlt'} noch ${listDe(st.missing)}. ` : ''}Der Vergleich erscheint, sobald die Erholung berechnet ist.</p>
      )}
    </>
  )
  if (inSheet) return <div className="rounded-lg border border-line p-3">{body}</div>
  return (
    <div data-feel>
      <Card
        title="Gefühl gegen Daten"
      >
        {body}
      </Card>
    </div>
  )
}

/** Startseite: heute Schätzung und Knöpfe, an früheren Tagen das Ergebnis */
export function FeelTile() {
  const date = useUi((s) => s.date)
  return isTodaySelected(date) ? <FeelCard home /> : <FeelResult date={date} />
}
