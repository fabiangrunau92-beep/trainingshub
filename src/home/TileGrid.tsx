/** Raster der Startseite. Im Bearbeiten-Modus folgt die Kachel am Griff dem Finger, die anderen rücken sofort zur Seite. */
import { motion } from 'framer-motion'
import { Maximize2, Minimize2, Move, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as Press } from 'react'
import { tick } from '../lib/haptics'
import { useHome, type WidgetItem } from '../store/homeStore'
import { moveTo, widths } from './layout'
import { TileSize } from './tileSize'
import { WIDGETS } from './widgets'

/** Randzone, in der die Seite beim Ziehen mitläuft */
const EDGE = 96

function Body({ w, size, onEmpty }: { w: WidgetItem; size: 'half' | 'full'; onEmpty: (id: string, empty: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const C = WIDGETS[w.id].Comp
  // nur der direkte Inhalt zählt: eine Kachel, die gerade nichts zu zeigen hat, gibt ihren Platz frei
  useLayoutEffect(() => {
    const el = ref.current!
    const see = () => onEmpty(w.id, !el.firstElementChild)
    see()
    const mo = new MutationObserver(see)
    mo.observe(el, { childList: true })
    return () => mo.disconnect()
  }, [w.id, onEmpty])
  return (
    <div ref={ref} data-item={w.id} className="peer h-full [&>*]:h-full">
      <TileSize.Provider value={size}><C /></TileSize.Provider>
    </div>
  )
}

const ROUND = 'absolute z-10 grid h-11 w-11 place-items-center rounded-full'
const DOT = 'grid h-7 w-7 place-items-center rounded-full border border-line bg-card text-text shadow-sm shadow-black/40'

export function TileGrid({ edit, onAdd }: { edit: boolean; onAdd: () => void }) {
  const { widgets, prefs, setWidgets, remove, resize } = useHome()
  const items = useMemo(() => widgets.flatMap((w) => (!WIDGETS[w.id] ? [] : w.size === 'half' && !WIDGETS[w.id].sizes.includes('half') ? [{ ...w, size: 'full' as const }] : [w])), [widgets])
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set())
  const onEmpty = useCallback((id: string, empty: boolean) => setGone((s) => {
    if (s.has(id) === empty) return s
    const n = new Set(s)
    if (empty) n.add(id)
    else n.delete(id)
    return n
  }), [])
  /** Reihenfolge während des Ziehens; gespeichert wird beim Loslassen */
  const [live, setLive] = useState<WidgetItem[] | null>(null)
  const [drag, setDrag] = useState<string | null>(null)
  const list = live ?? items
  const size = useMemo(() => widths(list, edit ? new Set() : gone), [list, gone, edit])
  const place = useMemo(() => new Map(list.map((w, i) => [w.id, i])), [list])
  const box = useRef<HTMLDivElement>(null)
  const held = useRef<{ id: string; list: WidgetItem[]; x: number; y: number; dx: number; dy: number; over: string | null; at: number } | null>(null)
  const stop = useRef<(() => void) | null>(null)

  const tileOf = (id: string) => box.current?.querySelector<HTMLElement>(`[data-tile="${id}"]`)
  /** gezogene Kachel unter dem Finger halten; die Zoomstufe der Schriftgröße herausrechnen */
  const follow = () => {
    const h = held.current
    const el = h && tileOf(h.id)
    if (!h || !el) return
    const r = el.getBoundingClientRect()
    const z = r.width / el.offsetWidth || 1
    ;(el.firstElementChild as HTMLElement).style.transform = `translate(${(h.x - h.dx - r.left) / z}px, ${(h.y - h.dy - r.top) / z}px) scale(1.03)`
  }
  useLayoutEffect(follow)
  useEffect(() => () => stop.current?.(), [])
  useEffect(() => {
    if (!edit) stop.current?.()
  }, [edit])

  const start = (id: string) => (e: Press<HTMLButtonElement>) => {
    if (e.button || held.current) return
    const el = tileOf(id)
    if (!el) return
    const r = el.getBoundingClientRect()
    held.current = { id, list: items, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, over: null, at: 0 }
    const me = e.pointerId
    const scroller = el.closest<HTMLElement>('[data-scroll]')
    tick()
    setDrag(id)
    setLive(items)
    let raf = 0
    const look = () => {
      const h = held.current!
      follow()
      const over = document.elementsFromPoint(h.x, h.y).map((x) => x.closest<HTMLElement>('[data-tile]')?.dataset.tile).find((x) => x && x !== id) ?? null
      if (!over) h.over = null
      // erst wieder tauschen, wenn der Finger die Kachel verlassen hat und die anderen stehen
      if (!over || over === h.over || performance.now() - h.at < 200) return
      h.over = over
      h.at = performance.now()
      h.list = moveTo(h.list, id, over)
      tick()
      setLive(h.list)
    }
    const run = () => {
      const h = held.current
      if (!h) return
      const s = scroller?.getBoundingClientRect()
      if (scroller && s) {
        const by = h.y < s.top + EDGE + 40 ? h.y - (s.top + EDGE + 40) : h.y > s.bottom - EDGE - 40 ? h.y - (s.bottom - EDGE - 40) : 0
        if (by) {
          scroller.scrollTop += by / 9
          look()
        }
      }
      raf = requestAnimationFrame(run)
    }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== me || !held.current) return
      held.current.x = ev.clientX
      held.current.y = ev.clientY
      look()
    }
    const end = (ok: boolean) => {
      const h = held.current
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      stop.current = null
      held.current = null
      const inner = tileOf(id)?.firstElementChild as HTMLElement | null | undefined
      if (inner) inner.style.transform = ''
      if (ok && h && h.list !== items) setWidgets(h.list)
      setLive(null)
      setDrag(null)
    }
    const up = (ev: PointerEvent) => ev.pointerId === me && end(true)
    const cancel = (ev: PointerEvent) => ev.pointerId === me && end(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    stop.current = () => end(false)
    raf = requestAnimationFrame(run)
  }

  const step = (id: string, by: number) => {
    const to = items[items.findIndex((w) => w.id === id) + by]
    if (to) (tick(), setWidgets(moveTo(items, id, to.id)))
  }

  return (
    <div ref={box} data-noswipe={edit || undefined} className={`grid grid-cols-2 pb-20 md:grid-cols-4 ${edit ? 'gap-3.5' : prefs.compact ? 'gap-2' : 'gap-2.5'}`}>
      {items.map((w) => {
        const def = WIDGETS[w.id]
        const sz = size.get(w.id) ?? 'full'
        const on = drag === w.id
        return (
          <motion.div
            key={w.id}
            data-tile={w.id}
            layout={edit && !on ? 'position' : false}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ order: place.get(w.id) }}
            className={`relative min-w-0 ${sz === 'half' ? 'col-span-1' : 'col-span-2'} ${!edit && gone.has(w.id) ? 'hidden' : ''} ${on ? 'pointer-events-none z-20' : ''}`}
          >
            <div className={`relative h-full ${on ? 'opacity-90' : ''}`}>
              <div inert={edit} className={`h-full ${edit ? 'opacity-60 select-none' : ''}`}>
                <div className={edit && gone.has(w.id) ? 'hidden' : 'h-full'}><Body w={w} size={sz} onEmpty={onEmpty} /></div>
                {edit && gone.has(w.id) && <p className="card grid min-h-20 place-items-center py-3 pr-14 pl-6 text-left text-[13px] text-label">{def.title}: erscheint, sobald es etwas zu zeigen gibt</p>}
              </div>
              {edit && (
                <>
                  <button
                    type="button"
                    onPointerDown={start(w.id)}
                    onKeyDown={(e) => {
                      const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]
                      if (by) (e.preventDefault(), step(w.id, by))
                    }}
                    className={`${ROUND} top-1.5 right-1.5 touch-none border border-line bg-card text-text shadow-md shadow-black/40`}
                    aria-label={`${def.title} verschieben`}
                  >
                    <Move size={18} aria-hidden />
                  </button>
                  <button type="button" onClick={() => (tick(), remove(w.id))} className={`${ROUND} -top-3 -left-3`} aria-label={`${def.title} entfernen`}><span className={DOT}><X size={14} aria-hidden /></span></button>
                  {def.sizes.length > 1 && (
                    <button type="button" onClick={() => (tick(), resize(w.id))} className={`${ROUND} -right-3 -bottom-3`} aria-label={`${def.title} ${w.size === 'half' ? 'breiter' : 'schmaler'} machen`}>
                      <span className={DOT}>{w.size === 'half' ? <Maximize2 size={13} aria-hidden /> : <Minimize2 size={13} aria-hidden />}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )
      })}
      {edit && (
        <button type="button" onClick={() => (tick(), onAdd())} style={{ order: list.length }} className="col-span-2 flex min-h-16 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-[13px] font-semibold text-label active:bg-line/50">
          <Plus size={18} aria-hidden /> Kachel hinzufügen
        </button>
      )}
    </div>
  )
}
