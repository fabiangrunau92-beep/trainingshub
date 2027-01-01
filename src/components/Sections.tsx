import { useState, type ReactNode } from 'react'
import { byChapter, moveInChapters, type ChapterDef } from '../utils/chapters'
import { Chapter } from './Chapter'
import { Reorder, useDragControls } from 'framer-motion'
import { Check, ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, GripVertical, Pencil, RotateCcw } from 'lucide-react'
import { tick } from '../lib/haptics'
import { arrange, usePages } from '../store/pageStore'
import { Sheet } from './Sheet'

export interface Section {
  id: string
  title: string
  node: ReactNode
  /** Thema, zu dem der Abschnitt gehört (id aus `chapters`) */
  ch?: string
  /** als Zeile am Ende seines Themas (ohne Thema: unter „Mehr dazu“), öffnet sich beim Antippen */
  more?: boolean
  /** kurze Zeile darunter */
  hint?: string
  /** steht ganz unten nach „Mehr dazu“ */
  last?: boolean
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
      <div className={`pointer-events-none max-h-32 overflow-hidden rounded-[var(--radius-card)] select-none ${hidden ? 'opacity-35 grayscale' : ''}`} aria-hidden inert>
        {s.node}
      </div>
    </Reorder.Item>
  )
}

/** Details als Zeilen, Inhalt wird erst beim Öffnen gebaut */
function MoreCard({ list, title }: { list: Section[]; title?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const cur = list.find((x) => x.id === open)
  return (
    <>
      <section className={`card px-4 ${title ? 'pt-4 pb-1.5' : 'py-1'}`}>
        {title && <h2 className="label mb-1">{title}</h2>}
        <ul className="divide-y divide-line">
          {list.map((x) => (
            <li key={x.id}>
              <button type="button" data-more={x.id} onClick={() => (tick(), setOpen(x.id))} className="flex min-h-13 w-full items-center gap-2 py-2 text-left active:bg-line/40">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{x.title}</span>
                  {x.hint && <span className="block text-xs leading-snug text-label">{x.hint}</span>}
                </span>
                <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <Sheet open={!!cur} onClose={() => setOpen(null)} title={cur?.title ?? ''}>
        <div className="min-h-24">
          <div className="peer space-y-3">{cur?.node}</div>
          <p className="hidden py-4 text-sm text-label peer-empty:block">Dafür liegen heute noch keine Daten vor.</p>
        </div>
      </Sheet>
    </>
  )
}

/** Abschnitte einer Seite – Reihenfolge und Sichtbarkeit direkt auf der Seite anpassbar (Ziehen am Griff), wie auf der Startseite */
export function Sections({ page, items, chapters = [] }: { page: string; title?: string; items: (Section | false | null | undefined)[]; chapters?: ChapterDef[] }) {
  const list = items.filter(Boolean) as Section[]
  const layout = usePages((s) => s.pages[page])
  const setOrder = usePages((s) => s.setOrder)
  const reset = usePages((s) => s.reset)
  const [edit, setEdit] = useState(false)
  const byId = Object.fromEntries(list.map((x) => [x.id, x]))
  const chOf = (id: string) => (byId[id]?.last ? 'last' : byId[id]?.ch)
  const ids = byChapter(
    arrange(
      list.map((x) => x.id),
      layout,
    ),
    chOf,
  ).flatMap((g) => g.ids)
  const hidden = layout?.hidden ?? []
  const shown = ids.filter((id) => !hidden.includes(id))
  // Themen in ihrer Reihenfolge, dann alles ohne Thema, der Vers ganz unten
  const rank = (id: string) => (id === 'last' ? 2 : id === '' ? 1 : 0)
  const groups = byChapter(shown, chOf).sort((a, b) => rank(a.id) - rank(b.id))
  const toggleEdit = () => (tick(), setEdit(!edit))
  return (
    <>
      {edit && (
        <div className="flex justify-end">
          <button type="button" onClick={toggleEdit} className="flex min-h-10 items-center gap-1.5 rounded-md border border-text bg-text px-3 text-xs font-semibold text-bg">
            <Check size={13} aria-hidden /> Fertig
          </button>
        </div>
      )}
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
              move={(d) => setOrder(page, moveInChapters(ids, id, d, chOf))}
            />
          ))}
        </Reorder.Group>
      ) : (
        <div>
          {groups.map((g) => {
            const def = chapters.find((c) => c.id === g.id)
            const main = g.ids.map((id) => byId[id]).filter((x) => !x.more)
            const more = g.ids.map((id) => byId[id]).filter((x) => x.more)
            return (
              <Chapter key={g.id} title={def?.title} lead={def?.lead}>
                <div className={`space-y-2.5 ${main.length + (more.length ? 1 : 0) > 1 ? 'md:block md:columns-2 md:gap-4 md:space-y-0 [&>div]:md:mb-4 [&>div]:md:break-inside-avoid' : ''}`}>
                  {main.map((x) => (
                    <div key={x.id} data-item={x.id} className="empty:hidden">{x.node}</div>
                  ))}
                  {more.length > 0 && (
                    <div data-item="more">
                      <MoreCard list={more} title={def?.title ? undefined : 'Mehr dazu'} />
                    </div>
                  )}
                </div>
              </Chapter>
            )
          })}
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
