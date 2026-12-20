import { format, isYesterday } from 'date-fns'
import { de } from 'date-fns/locale'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, RefreshCw, Settings, Share2 } from 'lucide-react'
import { tick } from '../lib/haptics'
import { shareElement } from '../lib/share'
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
  const { date, shiftDate, resetDate, notify, setSettingsOpen } = useUi()
  const share = async () => {
    const el = document.getElementById('share-card')
    if (!el) return notify('Teilen nur in der Übersicht')
    try {
      const r = await shareElement(el, `fitness-hub-${format(date, 'yyyy-MM-dd')}.png`)
      if (r === 'downloaded') notify('Bild gespeichert')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') notify('Teilen fehlgeschlagen')
    }
  }
  const today = isTodaySelected(date)

  return (
    <header className="pt-safe fixed inset-x-0 top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto grid h-14 max-w-xl grid-cols-[1fr_auto_1fr] items-center px-2">
        {/* Links: Status-Badge */}
        <button
          type="button"
          onClick={() => {
            tick()
            onRefresh()
          }}
          className="flex items-center gap-2 justify-self-start rounded-full py-1 pr-2 pl-2 active:bg-line/70"
          aria-label="Jetzt synchronisieren"
        >
          <span className="relative flex h-2 w-2 shrink-0">
            <span className={`absolute inline-flex h-full w-full rounded-full ${lastSync ? 'bg-rec-green' : 'bg-label'}`} />
            {syncing && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rec-green" />}
          </span>
          <span className="flex flex-col items-start leading-none">
            <span className="label text-[10px] whitespace-nowrap text-text">Fitness Hub</span>
            <span className="num mt-0.5 text-[10px] font-medium text-label">
              {syncing ? 'Sync …' : lastSync ? format(lastSync, 'HH:mm') : 'offline'}
            </span>
          </span>
          <motion.span animate={{ rotate: syncing ? 360 : 0 }} transition={syncing ? { repeat: Infinity, duration: 0.9, ease: 'linear' } : { duration: 0 }}>
            <RefreshCw size={14} className="text-label" />
          </motion.span>
        </button>

        {/* Mitte: Datums-Selektor */}
        <div className="flex items-center">
          <button type="button" className={iconBtn} onClick={() => (tick(), shiftDate(-1))} aria-label="Vorheriger Tag">
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={() => (tick(), resetDate())} className="num min-w-[92px] text-center text-[13px] tracking-[0.08em]">
            {dayLabel(date)}
          </button>
          <button type="button" className={iconBtn} disabled={today} onClick={() => (tick(), shiftDate(1))} aria-label="Nächster Tag">
            <ChevronRight size={18} />
          </button>
        </div>

        {/* Rechts: Share + Journal */}
        <div className="flex items-center justify-self-end">
          <button type="button" className={iconBtn} onClick={() => (tick(), void share())} aria-label="Teilen">
            <Share2 size={18} />
          </button>
          <button type="button" className={iconBtn} onClick={() => (tick(), setSettingsOpen(true))} aria-label="Einstellungen">
            <Settings size={18} />
          </button>
        </div>
      </div>
    </header>
  )
}
