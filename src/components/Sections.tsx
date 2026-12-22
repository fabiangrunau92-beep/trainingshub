import { useState, type ReactNode } from 'react'
import { Reorder, useDragControls } from 'framer-motion'
import { Check, ChevronDown, ChevronUp, Eye, EyeOff, GripVertical, Pencil, RotateCcw } from 'lucide-react'
import { tick } from '../lib/haptics'
import { arrange, usePages } from '../store/pageStore'

export interface Section {
  id: string
  title: string
  node: ReactNode
}

/** Abschnitt im Bearbeiten-Modus: Leiste mit Name, Pfeilen (hoch/runter), Griff zum Ziehen und Auge über der verkleinerten Vorschau */
function EditItem({ s, page, hidden, move, first, last }: { s: Section; page: string; hidden: boolean; move: (d: -1 | 1) => void; first: boolean; last: boolean }) {
  const ctrl = useDragControls()
  const toggle = usePages((x) => x.toggle)
  const btn = 'grid h-9 w-9 shrink-0 place-items-center rounded-md border border-line bg-card text-label active:bg-line disabled:opacity-30'
  return (
    <Reorder.Item value={s.id} dragListener={false} dragControls={ctrl} className="relative rounded-[var(--radius-card)] border border-dashed border-line p-1.5" whileDrag={{ scale: 1.02, zIndex: 20 }}>
      <div className="mb-1.5 flex items-center gap-1.5">
        <button type="button" aria-label={`${s.title} verschieben`} onPointerDown={(e) => (tick(), ctrl.start(e))} className={`${btn} touch-none`}>
          <GripVertical size={16} />
        </button>
        <span className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${hidden ? 'text-label line-through' : ''}`}>{s.title}</span>
        <button type="button" disabled={first} onClick={() => (tick(), move(-1))} className={btn} aria-label={`${s.title} nach oben`}>
          <ChevronUp size={16} />
        </button>
        <button type="button" disabled={last} onClick={() => (tick(), move(1))} className={btn} aria-label={`${s.title} nach unten`}>
          <ChevronDown size={16} />
        </button>
        <button type="button" onClick={() => (tick(), toggle(page, s.id))} className={btn} aria-label={hidden ? `${s.title} einblenden` : `${s.title} ausblenden`} aria-pressed={!hidden}>
          {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
      <div className={`pointer-events-none max-h-32 overflow-hidden rounded-[var(--radius-card)] select-none ${hidden ? 'opacity-35 grayscale' : ''}`} aria-hidden>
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
  const toggleEdit = () => (tick(), setEdit(!edit))
  return (
    <>
      <div className="flex justify-end">
        <button type="button" onClick={toggleEdit} className={`flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs ${edit ? 'border-text bg-text font-semibold text-bg' : 'border-line text-label'}`}>
          {edit ? <Check size={13} aria-hidden /> : <Pencil size={13} aria-hidden />} {edit ? 'Fertig' : 'Anordnen'}
        </button>
      </div>
      {edit ? (
        <Reorder.Group axis="y" values={ids} onReorder={(o) => setOrder(page, o)} className="space-y-2.5">
          {ids.map((id, i) => (
            <EditItem
              key={id}
              s={byId[id]}
              page={page}
              hidden={hidden.includes(id)}
              first={i === 0}
              last={i === ids.length - 1}
              move={(d) => {
                const o = [...ids]
                ;[o[i], o[i + d]] = [o[i + d], o[i]]
                setOrder(page, o)
              }}
            />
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
        <button type="button" onClick={toggleEdit} className={`flex min-h-10 items-center gap-1.5 rounded-md border px-4 text-xs ${edit ? 'border-text bg-text font-semibold text-bg' : 'border-line text-label'}`}>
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
