import { motion } from 'framer-motion'
import { ChevronRight, Pencil, Plus } from 'lucide-react'
import { format } from 'date-fns'
import { de } from 'date-fns/locale'
import { isoDay } from '../api/intervals'
import { MoonScene } from '../components/Illustrations'
import { WIDGETS } from '../home/widgets'
import { tick } from '../lib/haptics'
import { useHome } from '../store/homeStore'
import { useJournal } from '../store/journalStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend'
}

/** Startseite: frei anordenbare Kacheln (Bearbeiten über den Stift) */
export function Overview() {
  const date = useUi((s) => s.date)
  const { setJournalOpen, setHomeEditOpen } = useUi()
  const { widgets, prefs } = useHome()
  const name = useSettings((s) => s.manual.name)
  const checkedIn = useJournal((s) => s.entries[isoDay(date)]?.feeling != null)
  const gap = prefs.compact ? 'gap-2' : 'gap-3'

  return (
    <div className={prefs.compact ? 'space-y-2' : 'space-y-3'}>
      {prefs.greeting && (
        <div className="flex items-end justify-between px-1 pt-1">
          <div>
            <p className="text-xl font-semibold">
              {greeting()}
              {name ? `, ${name}` : ''}
            </p>
            <p className="text-xs text-label">{format(date, "EEEE, d. MMMM", { locale: de })}</p>
          </div>
          <button type="button" onClick={() => (tick(), setHomeEditOpen(true))} className="grid h-10 w-10 place-items-center rounded-full border border-line active:bg-line" aria-label="Startseite bearbeiten">
            <Pencil size={16} />
          </button>
        </div>
      )}

      {prefs.checkin && isTodaySelected(date) && !checkedIn && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => (tick(), setJournalOpen(true))}
          className="card flex min-h-16 w-full items-center gap-3 overflow-hidden px-3 text-left"
        >
          <MoonScene size={56} />
          <span className="flex-1">
            <span className="block text-sm font-semibold">Morning-Check-in</span>
            <span className="block text-xs text-label">Wie fühlst du dich? 20 Sekunden.</span>
          </span>
          <ChevronRight size={18} className="text-label" />
        </motion.button>
      )}

      <div id="share-card" className={`grid grid-cols-2 ${gap}`}>
        {widgets.map((w) => {
          const def = WIDGETS[w.id]
          if (!def) return null
          const size = def.sizes.includes(w.size) ? w.size : def.sizes[0]
          return (
            <motion.div key={w.id} layout className={size === 'full' ? 'col-span-2' : 'col-span-1'}>
              <def.Comp />
            </motion.div>
          )
        })}
      </div>

      <button type="button" onClick={() => (tick(), setHomeEditOpen(true))} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm text-label active:bg-line/50">
        <Pencil size={15} /> Startseite bearbeiten
      </button>

      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={() => (tick(), setJournalOpen(true))}
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-20 grid h-14 w-14 place-items-center rounded-full bg-text text-bg shadow-lg shadow-black/60"
        aria-label="Journal-Eintrag"
      >
        <Plus size={26} />
      </motion.button>
    </div>
  )
}
