import { onOpenUi } from '../native/bus'
import { RestDayView, useQuietRest } from '../components/extras/RestDay'
import { PhaseButton } from '../components/extras/Phase'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Palette, Pencil, Plus } from 'lucide-react'
import { format } from 'date-fns'
import { de } from 'date-fns/locale'
import { QuickAdd } from '../components/QuickAdd'
import { TileGrid } from '../home/TileGrid'
import { tick } from '../lib/haptics'
import { useHome } from '../store/homeStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend'
}

/** Startseite als Übersicht: Kacheln frei angeordnet, bearbeitet wird direkt im Raster */
export function Overview() {
  const date = useUi((s) => s.date)
  const setHomeEditOpen = useUi((s) => s.setHomeEditOpen)
  const prefs = useHome((s) => s.prefs)
  const name = useSettings((s) => s.manual.name)
  const [edit, setEdit] = useState(false)
  const [add, setAdd] = useState(false)
  useEffect(() => onOpenUi('add', () => setAdd(true)), [])
  const rest = useQuietRest()
  const quiet = rest.quiet && isTodaySelected(date) && !edit

  return (
    <div className={prefs.compact ? 'space-y-2' : 'space-y-3'}>
      <div className="flex items-end justify-between px-1 pt-1">
        <div className="paper">
          {prefs.greeting && (
            <p className="text-lg font-semibold">
              {greeting()}
              {name ? `, ${name}` : ''}
            </p>
          )}
          <p className="text-xs text-label">{format(date, 'EEEE, d. MMMM', { locale: de })}</p>
        </div>
        <div className="flex gap-1.5">
          {!edit && <PhaseButton />}
          {edit && (
            <button type="button" onClick={() => (tick(), setHomeEditOpen(true))} className="grid h-9 w-9 place-items-center rounded-full border border-line active:bg-line" aria-label="Kacheln und Stil">
              <Palette size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={() => (tick(), setEdit((v) => !v))}
            className={`grid h-9 place-items-center rounded-md border px-3 text-xs font-semibold active:bg-line ${edit ? 'border-text bg-text text-bg' : 'border-line'}`}
            aria-label={edit ? 'Bearbeiten beenden' : 'Startseite bearbeiten'}
          >
            {edit ? <Check size={15} /> : <Pencil size={14} />}
          </button>
        </div>
      </div>

      {quiet && <RestDayView why={rest.why} show={rest.show} />}

      {!quiet && <TileGrid edit={edit} onAdd={() => setHomeEditOpen(true)} />}

      {!edit && <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={() => (tick(), setAdd(true))}
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-20 grid h-11 w-11 place-items-center rounded-full bg-text text-bg shadow-md shadow-black/40"
        aria-label="Coach fragen oder eintragen"
      >
        <Plus size={20} />
      </motion.button>}
      <QuickAdd open={add} onClose={() => setAdd(false)} />
    </div>
  )
}
