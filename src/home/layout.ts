import type { WidgetItem } from '../store/homeStore'

/**
 * Breiten im Raster mit zwei Spalten: halbe Kacheln stehen zu zweit. Bleibt eine allein (danach kommt eine volle oder nichts mehr),
 * füllt sie die Zeile, damit keine Lücke entsteht. Leere Kacheln (`gone`) belegen keinen Platz.
 */
export function widths(items: WidgetItem[], gone: ReadonlySet<string>): Map<string, 'half' | 'full'> {
  const out = new Map<string, 'half' | 'full'>()
  let open: string | null = null
  for (const w of items) {
    if (gone.has(w.id)) {
      out.set(w.id, w.size)
      continue
    }
    if (w.size === 'half') {
      out.set(w.id, 'half')
      open = open ? null : w.id
      continue
    }
    if (open) out.set(open, 'full')
    open = null
    out.set(w.id, 'full')
  }
  if (open) out.set(open, 'full')
  return out
}

/** Kachel `id` an den Platz von `over` setzen */
export function moveTo<T extends { id: string }>(items: T[], id: string, over: string): T[] {
  const a = items.findIndex((w) => w.id === id)
  const b = items.findIndex((w) => w.id === over)
  if (a < 0 || b < 0 || a === b) return items
  const l = [...items]
  l.splice(b, 0, ...l.splice(a, 1))
  return l
}
