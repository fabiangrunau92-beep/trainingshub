import type { Sight } from '../lib/geo/sights'

/** Kurzer Fakt unter der Karte, damit nichts verdeckt wird */
export function SightNote({ sight }: { sight: Sight }) {
  return (
    <div className="rounded-md border border-line px-3 py-2" role="status" data-sight>
      <p className="text-sm font-semibold">{sight.n}</p>
      <p className="text-[13px] leading-snug text-label">{sight.fact} Quelle: Wikipedia.</p>
    </div>
  )
}
