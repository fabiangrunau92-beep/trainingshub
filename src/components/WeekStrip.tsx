import { useShallow } from 'zustand/react/shallow'
import { addDays, format, isAfter, isSameDay, startOfWeek } from 'date-fns'
import { de } from 'date-fns/locale'
import { motion } from 'framer-motion'
import { useSeries } from '../api/queries'
import { tick } from '../lib/haptics'
import { todayStart, useUi } from '../store/uiStore'
import { colors, recoveryColor } from '../theme/tokens'

/** Wochenleiste Mo–So: Erholung als Ring, Strain als Zahl; Wischen = Woche wechseln */
export function WeekStrip() {
  const { date, setDate } = useUi(useShallow((s) => ({ date: s.date, setDate: s.setDate })))
  const monday = startOfWeek(date, { weekStartsOn: 1 })
  const sunday = addDays(monday, 6)
  const series = useSeries(sunday, 7)
  const today = todayStart()

  const shiftWeek = (dir: number) => {
    const next = addDays(date, dir * 7)
    tick()
    setDate(isAfter(next, today) ? today : next)
  }

  return (
    <motion.div
      data-noswipe
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.25}
      onDragEnd={(_, i) => {
        if (i.offset.x < -50) shiftWeek(1)
        else if (i.offset.x > 50) shiftWeek(-1)
      }}
      className="card mb-3 grid touch-pan-y grid-cols-7 gap-0.5 px-1.5 py-2"
      aria-label="Woche, wischen zum Wechseln"
    >
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(monday, i)
        const m = series[i]
        const future = isAfter(d, today)
        const sel = isSameDay(d, date)
        const rec = m?.recovery ?? null
        const c = 2 * Math.PI * 13
        return (
          <button
            key={i}
            type="button"
            disabled={future}
            onClick={() => (tick(), setDate(d))}
            aria-pressed={sel}
            aria-label={`${format(d, 'EEEE d. MMMM', { locale: de })}${rec != null ? `, Erholung ${rec} %` : ''}`}
            className={`flex min-h-16 flex-col items-center gap-0.5 rounded-xl py-1 transition-colors disabled:opacity-30 ${sel ? 'day-on bg-line' : 'active:bg-line/60'}`}
          >
            <span className={`text-[12px] font-semibold uppercase ${sel ? 'text-text' : 'text-label'}`}>{format(d, 'EEEEEE', { locale: de })}</span>
            <span className="relative grid h-8 w-8 place-items-center">
              <svg viewBox="0 0 32 32" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="16" cy="16" r="13" fill="none" stroke={colors.line} strokeWidth="3" />
                {rec != null && (
                  <motion.circle
                    cx="16"
                    cy="16"
                    r="13"
                    fill="none"
                    stroke={recoveryColor(rec)}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={c}
                    initial={{ strokeDashoffset: c }}
                    animate={{ strokeDashoffset: c * (1 - rec / 100) }}
                    transition={{ duration: 0.8, delay: i * 0.04 }}
                  />
                )}
              </svg>
              <span className="num text-xs">{format(d, 'd')}</span>
            </span>
            <span className="num text-[12px]" style={{ color: m && m.strain > 0 ? colors.strain : colors.label }}>
              {future || !m ? '' : m.strain > 0 ? m.strain.toFixed(1).replace('.', ',') : '·'}
            </span>
          </button>
        )
      })}
    </motion.div>
  )
}
