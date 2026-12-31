import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Reorder, useDragControls } from 'framer-motion'
import { GripVertical, Minus, Plus, RotateCcw } from 'lucide-react'
import { ACCENT_LABEL, ACCENTS, WIDGETS } from '../home/widgets'
import { useHasFloors } from './extras/HcCard'
import { tick } from '../lib/haptics'
import { useHome, type Accent, type HeroStyle, type HomePrefs, type TrendRange, type WidgetId, type WidgetItem } from '../store/homeStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { Sheet } from './Sheet'

function Item({ w }: { w: WidgetItem }) {
  const ctrl = useDragControls()
  const { remove, resize } = useHome()
  const def = WIDGETS[w.id]
  const canResize = def.sizes.length > 1
  return (
    <Reorder.Item value={w} dragListener={false} dragControls={ctrl} className="flex min-h-14 items-center gap-2 rounded-xl border border-line bg-card px-2" whileDrag={{ scale: 1.03, boxShadow: '0 8px 24px rgba(0,0,0,.6)' }}>
      <button type="button" aria-label={`${def.title} verschieben`} onPointerDown={(e) => (tick(), ctrl.start(e))} className="grid h-11 w-9 touch-none place-items-center text-label">
        <GripVertical size={18} />
      </button>
      <span className="w-20 shrink-0 overflow-hidden rounded-md border border-line">
        <Thumb id={w.id} mini />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{def.title}</span>
      <button
        type="button"
        disabled={!canResize}
        onClick={() => (tick(), resize(w.id))}
        className="min-h-9 rounded-lg border border-line px-2 text-xs font-semibold disabled:opacity-30"
        aria-label={`Größe von ${def.title}: ${w.size === 'half' ? 'halbe Breite' : 'volle Breite'}`}
      >
        {(def.sizes.includes(w.size) ? w.size : def.sizes[0]) === 'half' ? '½' : '1/1'}
      </button>
      <button type="button" onClick={() => (tick(), remove(w.id))} className="grid h-9 w-9 place-items-center rounded-full bg-rec-red/15 text-rec-red" aria-label={`${def.title} entfernen`}>
        <Minus size={16} />
      </button>
    </Reorder.Item>
  )
}

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; t: string; color?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="mb-4">
      <p className="label mb-2">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            aria-pressed={value === o.v}
            onClick={() => (tick(), onChange(o.v))}
            className={`flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold ${value === o.v ? 'border-text bg-text text-bg' : 'border-line'}`}
          >
            {o.color && <span className="h-3 w-3 rounded-full" style={{ background: o.color }} />}
            {o.t}
          </button>
        ))}
      </div>
    </div>
  )
}

const SWITCHES: { k: keyof HomePrefs; t: string; d: string }[] = [
  { k: 'greeting', t: 'Begrüßung', d: 'Name und Datum oben' },
  { k: 'weekStrip', t: 'Wochenleiste', d: 'Mo–So oben auf der Startseite' },
  { k: 'checkin', t: 'Frage am Morgen', d: 'Wie fit fühlst du dich? Vor den Werten' },
  { k: 'aurora', t: 'Farbschein', d: 'leuchtender Hintergrund bei den Ringen' },
  { k: 'showDeltas', t: 'Vergleich zu Ø 30 Tage', d: 'Plus/Minus unter den Werten' },
  { k: 'compact', t: 'Kompakt', d: 'weniger Abstand zwischen Kacheln' },
]

/** Vorschaubild einer Kachel: echte Kachel verkleinert, erst gerendert wenn sichtbar */
function Thumb({ id, mini }: { id: WidgetId; mini?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [show, setShow] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setShow(true), io.disconnect()))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const C = WIDGETS[id].Comp
  return (
    <div ref={ref} className={`pointer-events-none relative overflow-hidden bg-bg/40 ${mini ? 'h-12' : 'h-24'}`} aria-hidden inert>
      {show && (
        <div className={`absolute top-0 left-0 origin-top-left ${mini ? 'w-[500%] scale-[0.2]' : 'w-[250%] scale-[0.4]'}`}>
          <C />
        </div>
      )}
      {!mini && <div className="absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-card to-transparent" />}
    </div>
  )
}

const CATS: [string, WidgetId[]][] = [
  ['Überblick', ['hero', 'now', 'values', 'training', 'readiness', 'insights', 'tip', 'week', 'lumo', 'phase', 'changes', 'strainChart', 'activities', 'ask']],
  ['Freie Datenfelder', ['field1', 'field2', 'field3', 'field4']],
  ['Erholung & Schlaf', ['hrv', 'rhr', 'resp', 'spo2', 'sleepDur', 'sleepNeed', 'sleepPlan', 'energy', 'felt', 'feel', 'caffeine']],
  ['Training', ['acwr', 'durability', 'form', 'goal', 'points', 'limits', 'suggest', 'window', 'yearago', 'commute', 'gear', 'records']],
  ['Körper & Ziele', ['fitAge', 'weight', 'steps', 'floors', 'kcal', 'league', 'leagues', 'challenges', 'review']],
  ['Glaube & Journal', ['verse', 'blessing', 'psalm', 'gratitude', 'stille', 'sabbath', 'journal', 'habits']],
]

/** Bearbeitungsmenü der Startseite */
export function HomeEditor() {
  const { homeEditOpen, setHomeEditOpen, notify } = useUi(useShallow((s) => ({ homeEditOpen: s.homeEditOpen, setHomeEditOpen: s.setHomeEditOpen, notify: s.notify })))
  const { widgets, prefs, setWidgets, add, setPref, reset } = useHome()
  const hasFloors = useHasFloors()
  const missing = (Object.keys(WIDGETS) as WidgetId[]).filter((id) => !widgets.some((w) => w.id === id) && (id !== 'floors' || hasFloors))

  return (
    <Sheet open={homeEditOpen} onClose={() => setHomeEditOpen(false)} title="Startseite bearbeiten">
      <div data-noswipe>
        <p className="label mb-2">Deine Kacheln · ziehen zum Verschieben</p>
        <Reorder.Group axis="y" values={widgets} onReorder={setWidgets} className="mb-5 space-y-1.5">
          {widgets.map((w) => (
            <Item key={w.id} w={w} />
          ))}
        </Reorder.Group>

        {missing.length > 0 &&
          [...CATS, ['Weitere', missing.filter((id) => !CATS.some(([, l]) => l.includes(id)))] as [string, WidgetId[]]].map(([cat, ids]) => {
            const list = ids.filter((id) => missing.includes(id))
            if (!list.length) return null
            return (
              <div key={cat}>
                <p className="label mb-2">{cat}</p>
                <div className="mb-4 grid grid-cols-2 gap-1.5">
                  {list.map((id) => (
                    <button key={id} type="button" onClick={() => (tick(), add(id, WIDGETS[id].sizes[0]))} className="relative overflow-hidden rounded-xl border border-dashed border-line text-left active:bg-line/60" aria-label={`${WIDGETS[id].title} hinzufügen`}>
                      <Thumb id={id} />
                      <span className="flex items-center gap-1.5 px-2 py-1.5">
                        <Plus size={14} className="shrink-0 text-rec-green" />
                        <span className="truncate text-xs font-semibold">{WIDGETS[id].title}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )
          })}

        <p className="label mb-3 border-t border-line pt-4">Stil</p>
        <Choice<HeroStyle> label="Ringe oben" value={prefs.heroStyle} onChange={(v) => setPref('heroStyle', v)} options={[{ v: 'rings', t: 'Drei Ringe' }, { v: 'focus', t: 'Fokus Erholung' }, { v: 'bars', t: 'Balken' }]} />
        <Choice<Accent>
          label="Akzentfarbe"
          value={prefs.accent}
          onChange={(v) => setPref('accent', v)}
          options={(['zone', 'blue', 'green', 'violet', 'mono'] as Accent[]).map((a) => ({ v: a, t: ACCENT_LABEL[a], color: a === 'zone' ? `conic-gradient(${colors.recRed}, ${colors.recYellow}, ${colors.recGreen})` : ACCENTS[a] }))}
        />
        <Choice<TrendRange> label="Trendlinien in Kacheln" value={prefs.trendRange} onChange={(v) => setPref('trendRange', v)} options={[{ v: 7, t: '7 Tage' }, { v: 14, t: '14 Tage' }, { v: 30, t: '30 Tage' }]} />

        <div className="mb-5 divide-y divide-line rounded-xl border border-line">
          {SWITCHES.map((s) => {
            const on = prefs[s.k] as boolean
            return (
              <button key={s.k} type="button" role="switch" aria-checked={on} onClick={() => (tick(), setPref(s.k, !on as never))} className="flex min-h-14 w-full items-center gap-3 px-3 text-left">
                <span className="flex-1">
                  <span className="block text-sm">{s.t}</span>
                  <span className="block text-xs text-label">{s.d}</span>
                </span>
                <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-rec-green' : 'bg-line'}`}>
                  <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all" style={{ left: on ? 22 : 2 }} />
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={() => (reset(), notify('Startseite zurückgesetzt'))} className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-semibold active:bg-line">
            <RotateCcw size={15} /> Zurücksetzen
          </button>
          <button type="button" onClick={() => setHomeEditOpen(false)} className="min-h-12 flex-1 rounded-xl bg-text text-sm font-semibold text-bg">
            Fertig
          </button>
        </div>
      </div>
    </Sheet>
  )
}
