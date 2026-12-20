import { useEffect, useRef } from 'react'
import { useSettings } from '../store/settingsStore'
import { DEFAULT_KINDS, KINDS, kindById, SLOTS } from './catalog'
import { draw, PX, type WSize } from './render'
import { useWidgetData } from './useWidgetData'

function Preview({ size, kind }: { size: WSize; kind: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const d = useWidgetData()
  useEffect(() => {
    if (ref.current && d) draw(ref.current, size, kindById(kind).build(d, size))
  }, [d, size, kind])
  const [w, h] = PX[size]
  return <canvas ref={ref} className="rounded-2xl" style={{ width: size === 'small' ? 120 : 240, aspectRatio: `${w} / ${h}` }} aria-label="Vorschau" />
}

/** Einstellungen → Widgets: Inhalt je Platz wählen, mit Vorschau */
export function WidgetSettings() {
  const kinds = useSettings((s) => s.widgetKinds)
  const setKind = useSettings((s) => s.setWidgetKind)
  return (
    <div className="space-y-4">
      <p className="text-[11px] text-label">Startbildschirm lange drücken → Widgets → Fitness Hub. Den Inhalt jedes Platzes wählst du hier, neue Inhalte kommen per Update.</p>
      {SLOTS.map((s) => {
        const cur = kinds[s.id] ?? DEFAULT_KINDS[s.id]
        const opts = KINDS.filter((k) => k.sizes.includes(s.size))
        return (
          <div key={s.id} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{s.name}</span>
              <select value={cur} onChange={(e) => setKind(s.id, e.target.value)} className="min-h-9 max-w-[60%] rounded-lg border border-line bg-card px-2 text-sm" aria-label={`Inhalt ${s.name}`}>
                {['Körper', 'Schlaf', 'Training', 'Glaube', 'Kombi'].map((g) => (
                  <optgroup key={g} label={g}>
                    {opts.filter((k) => k.group === g).map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <Preview size={s.size} kind={cur} />
          </div>
        )
      })}
    </div>
  )
}
