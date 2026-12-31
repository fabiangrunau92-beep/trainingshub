import { onOpenUi } from '../native/bus'
import { RestDayView, useQuietRest } from '../components/extras/RestDay'
import { PhaseButton } from '../components/extras/Phase'
import { useShallow } from 'zustand/react/shallow'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, GripVertical, Maximize2, Minimize2, Palette, Pencil, Plus, X } from 'lucide-react'
import { format } from 'date-fns'
import { de } from 'date-fns/locale'
import { closestCenter, DndContext, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { FeelAsk, useFeelOpen } from '../components/extras/FeelDataCard'
import { QuickAdd } from '../components/QuickAdd'
import { WIDGETS } from '../home/widgets'
import { tick } from '../lib/haptics'
import { Chapter } from '../components/Chapter'
import { HOME_CHAPTERS, homeChapter, useHome, type WidgetItem } from '../store/homeStore'
import { byChapter } from '../utils/chapters'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend'
}

function Tile({ w, edit }: { w: WidgetItem; edit: boolean }) {
  const { remove, resize } = useHome()
  const def = WIDGETS[w.id]
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: w.id, disabled: !edit })
  if (!def) return null
  // alle Kacheln quer in voller Breite (Fold/Tablet: zwei nebeneinander)
  const size = 'full'
  return (
    <div
      data-tile
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={`relative ${size === 'full' ? 'col-span-2' : 'col-span-1'} ${edit ? '' : 'last:odd:col-span-full has-[>div:empty]:hidden'}`}
    >
      <div data-item={w.id} className={`h-full [&>*]:h-full ${edit ? `pointer-events-none select-none ${isDragging ? 'scale-[1.03] opacity-90' : 'animate-[wiggle_0.35s_ease-in-out_infinite_alternate]'}` : ''}`}>
        <def.Comp />
      </div>
      {edit && (
        <>
          <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} className="absolute -top-1.5 left-1/2 z-10 grid h-7 w-10 -translate-x-1/2 touch-none place-items-center rounded-full border border-line bg-card text-label" aria-label={`${def.title} verschieben`}>
            <GripVertical size={14} className="rotate-90" />
          </button>
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => (tick(), remove(w.id))} className="absolute -top-1.5 -left-1.5 z-10 grid h-7 w-7 place-items-center rounded-full border border-line bg-card text-label" aria-label={`${def.title} entfernen`}>
            <X size={14} />
          </button>
          {false && (
            <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => (tick(), resize(w.id))} className="absolute -top-1.5 -right-1.5 z-10 grid h-7 w-7 place-items-center rounded-full border border-line bg-card text-label" aria-label={`${def.title} Größe ändern`}>
              {size === 'full' ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** Startseite: Kacheln; Bearbeiten-Modus mit Drag & Drop direkt im Raster */
export function Overview() {
  const date = useUi((s) => s.date)
  const { setJournalOpen, setHomeEditOpen } = useUi(useShallow((s) => ({ setJournalOpen: s.setJournalOpen, setHomeEditOpen: s.setHomeEditOpen })))
  const { widgets: saved, prefs, setWidgets } = useHome()
  // jedes Thema steht zusammen, auch wenn Kacheln später dazukamen
  const groups = byChapter(saved.map((w) => w.id), homeChapter)
  const widgets = groups.flatMap((g) => g.ids.map((id) => saved.find((w) => w.id === id)!))
  const name = useSettings((s) => s.manual.name)
  const asking = useFeelOpen(date)
  const [edit, setEdit] = useState(false)
  const [add, setAdd] = useState(false)
  useEffect(() => onOpenUi('add', () => setAdd(true)), [])
  useEffect(() => onOpenUi('journal', () => setJournalOpen(true)), [setJournalOpen])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor, { activationConstraint: { distance: 4 } }))
  const onEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = widgets.findIndex((w) => w.id === active.id)
    const to = widgets.findIndex((w) => w.id === over.id)
    tick()
    setWidgets(arrayMove(widgets, from, to))
  }
  const gap = prefs.compact ? 'gap-2' : 'gap-3'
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

      {!quiet && !edit && asking && !widgets.some((w) => w.id === 'felt') && <FeelAsk />}

      {!quiet && (
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
        <SortableContext items={widgets.map((w) => w.id)} strategy={rectSortingStrategy}>
          {!edit && (
            <div className="pb-20">
              {groups.map((g) => (
                <Chapter key={g.id} title={HOME_CHAPTERS.find((c) => c.id === g.id)?.title}>
                  <div className={`grid grid-flow-row-dense grid-cols-2 md:grid-cols-4 ${gap}`}>
                    {widgets.filter((w) => g.ids.includes(w.id)).map((w) => (
                      <Tile key={w.id} w={w} edit={false} />
                    ))}
                  </div>
                </Chapter>
              ))}
            </div>
          )}
          {edit && (
          <div className={`grid grid-flow-row-dense grid-cols-2 pb-20 md:grid-cols-4 ${gap}`}>
            {widgets.map((w) => (
              <Tile key={w.id} w={w} edit />
            ))}
              <button type="button" onClick={() => (tick(), setHomeEditOpen(true))} className="col-span-1 flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-xs text-label active:bg-line/50">
                <Plus size={18} /> Kachel
              </button>
          </div>
          )}
        </SortableContext>
      </DndContext>
      )}

      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={() => (tick(), setAdd(true))}
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-20 grid h-11 w-11 place-items-center rounded-full bg-text text-bg shadow-md shadow-black/40"
        aria-label="Eintragen"
      >
        <Plus size={20} />
      </motion.button>
      <QuickAdd open={add} onClose={() => setAdd(false)} />
    </div>
  )
}
