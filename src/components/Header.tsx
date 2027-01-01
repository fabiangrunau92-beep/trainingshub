import { useShallow } from 'zustand/react/shallow'
import { format, isYesterday } from 'date-fns'
import { de } from 'date-fns/locale'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, MessageCircle, RefreshCw, Settings } from 'lucide-react'
import { tick } from '../lib/haptics'
import { isTodaySelected, useUi } from '../store/uiStore'

interface Props {
  syncing: boolean
  lastSync: Date | null
  onRefresh: () => void
}

function dayLabel(d: Date): string {
  if (isTodaySelected(d)) return 'HEUTE'
  if (isYesterday(d)) return 'GESTERN'
  return format(d, 'EEE, d. MMM', { locale: de }).toUpperCase()
}

const iconBtn =
  'grid h-10 w-10 place-items-center rounded-full text-text active:bg-line/70 transition-colors disabled:opacity-30'

export function Header({ syncing, lastSync, onRefresh }: Props) {
  const { date, shiftDate, resetDate, setSettingsOpen, openCoach } = useUi(useShallow((s) => ({ date: s.date, shiftDate: s.shiftDate, resetDate: s.resetDate, setSettingsOpen: s.setSettingsOpen, openCoach: s.openCoach })))
  const today = isTodaySelected(date)

  return (
    <header className="pt-safe fixed inset-x-0 top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md" data-bar>
      <div className="mx-auto grid h-14 max-w-xl md:max-w-6xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-1.5">
        {/* Links: Status-Badge */}
        <button
          type="button"
          onClick={() => {
            tick()
            onRefresh()
          }}
          className="flex min-h-11 min-w-0 max-w-full items-center gap-1.5 justify-self-start rounded-full py-1 pr-1.5 pl-1.5 active:bg-line/70"
          aria-label="Jetzt synchronisieren"
        >
          <span className="relative flex h-2 w-2 shrink-0 max-[359px]:hidden">
            <span className={`absolute inline-flex h-full w-full rounded-full ${lastSync ? 'bg-rec-green' : 'bg-label'}`} />
            {syncing && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rec-green" />}
          </span>
          <span className="flex min-w-0 flex-col items-start leading-none">
            <span className="label hidden max-w-full truncate text-[12px] text-text min-[400px]:block">Fitness Hub</span>
            <span className="num mt-0.5 text-[12px] font-medium text-label">
              {syncing ? 'Sync …' : lastSync ? format(lastSync, 'HH:mm') : 'offline'}
            </span>
          </span>
          <motion.span className="shrink-0 max-[359px]:hidden" animate={{ rotate: syncing ? 360 : 0 }} transition={syncing ? { repeat: Infinity, duration: 0.9, ease: 'linear' } : { duration: 0 }}>
            <RefreshCw size={14} className="text-label" />
          </motion.span>
        </button>

        {/* Mitte: Datums-Selektor */}
        <div className="flex items-center">
          <button type="button" className={iconBtn} onClick={() => (tick(), shiftDate(-1))} aria-label="Vorheriger Tag">
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={() => (tick(), resetDate())} className="num min-w-[76px] text-center text-[13px] tracking-[0.08em]">
            {dayLabel(date)}
          </button>
          <button type="button" className={iconBtn} disabled={today} onClick={() => (tick(), shiftDate(1))} aria-label="Nächster Tag">
            <ChevronRight size={18} />
          </button>
        </div>

        {/* Rechts: Einstellungen */}
        <div className="flex items-center justify-self-end">
          {/* unter 360 px fehlt der Platz, dort führt das Plus auf der Startseite zum Coach */}
          <button type="button" className={`${iconBtn} max-[359px]:hidden`} onClick={() => (tick(), openCoach('chat'))} aria-label="Coach fragen">
            <MessageCircle size={18} />
          </button>
          <button type="button" className={iconBtn} onClick={() => (tick(), setSettingsOpen(true))} aria-label="Einstellungen">
            <Settings size={18} />
          </button>
        </div>
      </div>
    </header>
  )
}
