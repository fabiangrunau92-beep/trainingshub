import { useState, type ReactNode } from 'react'
import { Reorder, useDragControls } from 'framer-motion'
import { Eye, EyeOff, GripVertical, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { tick } from '../lib/haptics'
import { arrange, usePages } from '../store/pageStore'
import { Sheet } from './Sheet'

export interface Section {
  id: string
  title: string
  node: ReactNode
}

function Row({ id, title, page, hidden }: { id: string; title: string; page: string; hidden: boolean }) {
  const ctrl = useDragControls()
  const toggle = usePages((s) => s.toggle)
  return (
    <Reorder.Item value={id} dragListener={false} dragControls={ctrl} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-card px-2" whileDrag={{ scale: 1.03, boxShadow: '0 8px 24px rgba(0,0,0,.6)' }}>
      <button type="button" aria-label={`${title} verschieben`} onPointerDown={(e) => (tick(), ctrl.start(e))} className="grid h-11 w-9 touch-none place-items-center text-label">
        <GripVertical size={18} />
      </button>
      <span className={`min-w-0 flex-1 truncate text-sm ${hidden ? 'text-label line-through' : 'font-semibold'}`}>{title}</span>
      <button type="button" onClick={() => (tick(), toggle(page, id))} className="grid h-10 w-10 place-items-center rounded-full text-label" aria-label={hidden ? `${title} einblenden` : `${title} ausblenden`} aria-pressed={!hidden}>
        {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </Reorder.Item>
  )
}

/** Abschnitte einer Seite – Reihenfolge und Sichtbarkeit wie auf der Startseite anpassbar */
export function Sections({ page, title, items }: { page: string; title: string; items: (Section | false | null | undefined)[] }) {
  const list = items.filter(Boolean) as Section[]
  const layout = usePages((s) => s.pages[page])
  const setOrder = usePages((s) => s.setOrder)
  const reset = usePages((s) => s.reset)
  const [open, setOpen] = useState(false)
  const ids = arrange(
    list.map((x) => x.id),
    layout,
  )
  const byId = Object.fromEntries(list.map((x) => [x.id, x]))
  const hidden = layout?.hidden ?? []
  return (
    <>
      <div className="space-y-3 md:block md:columns-2 md:gap-4 md:space-y-0 [&>div]:md:mb-4 [&>div]:md:break-inside-avoid">
        {ids.filter((id) => !hidden.includes(id)).map((id) => (
          <div key={id}>{byId[id].node}</div>
        ))}
      </div>
      <button type="button" onClick={() => (tick(), setOpen(true))} className="mx-auto mt-3 flex min-h-10 items-center gap-1.5 rounded-md border border-line px-4 text-xs text-label">
        <SlidersHorizontal size={13} aria-hidden /> Seite anpassen
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`${title} anpassen`}>
        <div data-noswipe>
          <p className="label mb-2">Ziehen zum Verschieben · Auge zum Ausblenden</p>
          <Reorder.Group axis="y" values={ids} onReorder={(o) => setOrder(page, o)} className="mb-4 space-y-1.5">
            {ids.map((id) => (
              <Row key={id} id={id} title={byId[id].title} page={page} hidden={hidden.includes(id)} />
            ))}
          </Reorder.Group>
          <button type="button" onClick={() => (tick(), reset(page))} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm text-label">
            <RotateCcw size={15} aria-hidden /> Standard wiederherstellen
          </button>
        </div>
      </Sheet>
    </>
  )
}
