import { useClockNow } from '../../lib/clock'
import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useDaily, useDayMetrics } from '../../api/queries'
import { useHome } from '../../store/homeStore'
import { useFeelLog } from '../../store/feelStore'
import { useJournal } from '../../store/journalStore'
import { useSettings } from '../../store/settingsStore'
import { useShifts } from '../../store/shiftStore'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { colors, recoveryColor } from '../../theme/tokens'
import { FEEL, feelLevel, feelStats, feelSummary, feelVerdict, MIN_FEEL_N, recLevel, type Level } from '../../utils/feel'
import { localDay, wakeOn } from '../../utils/shifts'
import { usualWake } from '../../utils/sleepPlan'
import { Card } from '../Card'
import { FeelButtons, FeelCard } from '../feel/FeelParts'
import { saveTap, useFeelNow } from '../feel/useFeel'
import { useDataStatus } from './hooks'
import { listDe } from '../../utils/dataStatus'

const TONE: Record<Level, string> = { 0: colors.recRed, 1: colors.recYellow, 2: colors.recGreen }
/** leuchtende Töne für Flächen */
const FILL: Record<Level, string> = { 0: 'var(--g-red)', 1: 'var(--g-yellow)', 2: 'var(--g-green)' }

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

/** Erholung: Bilanz über alle beantworteten Morgen, letzte 14 Tage als Streifen */
export function FeelHistoryCard() {
  const date = useUi((s) => s.date)
  const entries = useJournal((s) => s.entries)
  const rows = useDaily(date, 180)
  const s = useMemo(() => feelStats(entries, rows), [entries, rows])
  if (!s.n) return null
  const last = rows.slice(-14)
  const strip: { t: string; of: (r: (typeof last)[number]) => Level | null }[] = [
    { t: 'Gefühl', of: (r) => (entries[r.date]?.feeling != null ? feelLevel(entries[r.date].feeling!) : null) },
    { t: 'Werte', of: (r) => (r.recovery != null ? recLevel(r.recovery) : null) },
  ]
  return (
    <Card title="Gefühl gegen Daten">
      <p className="text-[14px] leading-snug">{feelSummary(s)}</p>
      <div className="mt-3 space-y-1.5">
        {strip.map((x) => (
          <div key={x.t} className="flex items-center gap-2">
            <span className="w-14 shrink-0 text-[12px] text-label">{x.t}</span>
            <div className="flex flex-1 gap-[3px]">
              {last.map((r) => {
                const l = x.of(r)
                return <span key={r.date} className="h-5 flex-1 rounded-[2px]" style={{ background: l == null ? colors.line : FILL[l] }} />
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] leading-snug text-label">Letzte 14 Tage, rechts der jüngste. Grün gut, Gelb mittel, Rot schlecht, Grau ohne Angabe.</p>
      {s.n >= MIN_FEEL_N && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[['besser', s.better], ['gleich', s.same], ['schlechter', s.worse]].map(([t, v]) => (
            <div key={t} className="rounded-md bg-line/50 px-1 py-1.5">
              <p className="num text-xl">{v}</p>
              <p className="text-[12px] text-label">{t}</p>
            </div>
          ))}
        </div>
      )}
      {s.n >= MIN_FEEL_N && <p className="mt-1.5 text-[12px] text-label">Morgen, an denen du dich besser, gleich oder schlechter gefühlt hast als deine Werte.</p>}
    </Card>
  )
}
