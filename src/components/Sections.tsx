import { useState, type ReactNode } from 'react'
import { Reorder, useDragControls } from 'framer-motion'
import { Check, Eye, EyeOff, GripVertical, Pencil, RotateCcw } from 'lucide-react'
import { tick } from '../lib/haptics'
import { arrange, usePages } from '../store/pageStore'

export interface Section {
  id: string
  title: string
  node: ReactNode
}

/** Abschnitt im Bearbeiten-Modus: echter Inhalt (verkleinert, gesperrt), Griff zum Ziehen, Auge zum Ausblenden – wie auf der Startseite */
function EditItem({ s, page, hidden }: { s: Section; page: string; hidden: boolean }) {
  const ctrl = useDragControls()
  const toggle = usePages((x) => x.toggle)
  return (
    <Reorder.Item value={s.id} dragListener={false} dragControls={ctrl} className="relative" whileDrag={{ scale: 1.02, zIndex: 20 }}>
      <div className="absolute -top-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1">
        <button type="button" aria-label={`${s.title} verschieben`} onPointerDown={(e) => (tick(), ctrl.start(e))} className="grid h-8 w-12 touch-none place-items-center rounded-full border border-line bg-card text-label shadow">
          <GripVertical size={15} className="rotate-90" />
        </button>
      </div>
      <button type="button" onClick={() => (tick(), toggle(page, s.id))} className="absolute -top-2 -right-1 z-10 grid h-8 w-8 place-items-center rounded-full border border-line bg-card text-label shadow" aria-label={hidden ? `${s.title} einblenden` : `${s.title} ausblenden`} aria-pressed={!hidden}>
        {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
      <div className={`pointer-events-none max-h-44 overflow-hidden rounded-[var(--radius-card)] select-none ${hidden ? 'opacity-35 grayscale' : 'animate-[wiggle_0.35s_ease-in-out_infinite_alternate]'}`}>
        {s.node}
      </div>
    </Reorder.Item>
  )
}

/** Abschnitte einer Seite – Reihenfolge und Sichtbarkeit direkt auf der Seite anpassbar (Ziehen am Griff), wie auf der Startseite */
export function Sections({ page, items }: { page: string; title?: string; items: (Section | false | null | undefined)[] }) {
  const list = items.filter(Boolean) as Section[]
  const layout = usePages((s) => s.pages[page])
  const setOrder = usePages((s) => s.setOrder)
  const reset = usePages((s) => s.reset)
  const [edit, setEdit] = useState(false)
  const ids = arrange(
    list.map((x) => x.id),
    layout,
  )
  const byId = Object.fromEntries(list.map((x) => [x.id, x]))
  const hidden = layout?.hidden ?? []
  return (
    <>
      {edit ? (
        <Reorder.Group axis="y" values={ids} onReorder={(o) => setOrder(page, o)} className="space-y-4 pt-2">
          {ids.map((id) => (
            <EditItem key={id} s={byId[id]} page={page} hidden={hidden.includes(id)} />
          ))}
        </Reorder.Group>
      ) : (
        <div className="space-y-3 md:block md:columns-2 md:gap-4 md:space-y-0 [&>div]:md:mb-4 [&>div]:md:break-inside-avoid">
          {ids.filter((id) => !hidden.includes(id)).map((id) => (
            <div key={id}>{byId[id].node}</div>
          ))}
        </div>
      )}
      <div className="mt-3 flex justify-center gap-2">
        <button type="button" onClick={() => (tick(), setEdit(!edit))} className={`flex min-h-10 items-center gap-1.5 rounded-md border px-4 text-xs ${edit ? 'border-text bg-text font-semibold text-bg' : 'border-line text-label'}`}>
          {edit ? <Check size={13} aria-hidden /> : <Pencil size={13} aria-hidden />} {edit ? 'Fertig' : 'Seite anpassen'}
        </button>
        {edit && (
          <button type="button" onClick={() => (tick(), reset(page))} className="flex min-h-10 items-center gap-1.5 rounded-md border border-line px-4 text-xs text-label">
            <RotateCcw size={13} aria-hidden /> Standard
          </button>
        )}
      </div>
    </>
  )
}
