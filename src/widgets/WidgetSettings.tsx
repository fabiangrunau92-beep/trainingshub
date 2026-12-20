import { useEffect, useRef } from 'react'
import { useSettings } from '../store/settingsStore'
import { DEFAULT_KINDS, KINDS, kindById, SLOTS } from './catalog'
import { dims, draw, type WSize } from './render'
import { useWidgetData } from './useWidgetData'

function Preview({ size, kind, aspect, width }: { size: WSize; kind: string; aspect?: number; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const d = useWidgetData()
  useEffect(() => {
    if (ref.current && d) draw(ref.current, size, kindById(kind).build(d, size), aspect)
  }, [d, size, kind, aspect])
  const [w, h] = dims(size, aspect)
  return <canvas ref={ref} className="rounded-xl" style={{ width: width ?? (size === 'small' ? 150 : 300), maxWidth: '100%', aspectRatio: `${w} / ${h}` }} aria-label="Vorschau" />
}

/** Testwand (?wall): alle Inhalte in allen Größen und Seitenverhältnissen */
export function WidgetWall() {
  const AS: Record<WSize, number[]> = { small: [1, 0.8, 1.3], medium: [2, 1.6, 2.6], large: [1, 0.75, 1.3] }
  return (
    <div className="flex flex-wrap items-start gap-3 bg-black p-3">
      {KINDS.flatMap((k) => k.sizes.flatMap((sz) => AS[sz].map((a) => <Preview key={k.id + sz + a} size={sz} kind={k.id} aspect={a} width={sz === 'small' ? 170 : 340} />)))}
    </div>
  )
}

/** Einstellungen → Widgets: Inhalt je Platz wählen, mit Vorschau */
export function WidgetSettings() {
  const kinds = useSettings((s) => s.widgetKinds)
  const setKind = useSettings((s) => s.setWidgetKind)
  return (
    <div className="space-y-3">
      <p className="text-[11.5px] leading-snug text-label">Startbildschirm lange drücken → Widgets → Fitness Hub. Den Inhalt jedes Platzes wählst du hier, neue Inhalte kommen per Update.</p>
      {SLOTS.map((s) => {
        const cur = kindById(kinds[s.id] ?? DEFAULT_KINDS[s.id]).id
        const opts = KINDS.filter((k) => k.sizes.includes(s.size))
        return (
          <div key={s.id} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">{s.name}</span>
              <select value={cur} onChange={(e) => setKind(s.id, e.target.value)} className="min-h-8 max-w-[62%] rounded-lg border border-line bg-card px-2 text-xs" aria-label={`Inhalt ${s.name}`}>
                {['Heute', 'Körper', 'Schlaf', 'Training', 'Rang'].map((g) => (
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
