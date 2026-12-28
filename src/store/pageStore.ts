import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** v4: Seiten nach Themen geordnet, alte Reihenfolgen passen nicht mehr; Ausgeblendetes bleibt ausgeblendet. Reihenfolge und ausgeblendete Abschnitte je Seite */
export interface PageLayout {
  order: string[]
  hidden: string[]
}

interface PageState {
  pages: Record<string, PageLayout>
  setOrder: (page: string, order: string[]) => void
  toggle: (page: string, id: string) => void
  reset: (page: string) => void
}

export const usePages = create<PageState>()(
  persist(
    (set) => ({
      pages: {},
      setOrder: (page, order) => set((s) => ({ pages: { ...s.pages, [page]: { hidden: s.pages[page]?.hidden ?? [], order } } })),
      toggle: (page, id) =>
        set((s) => {
          const p = s.pages[page] ?? { order: [], hidden: [] }
          const hidden = p.hidden.includes(id) ? p.hidden.filter((x) => x !== id) : [...p.hidden, id]
          return { pages: { ...s.pages, [page]: { ...p, hidden } } }
        }),
      reset: (page) =>
        set((s) => {
          const pages = { ...s.pages }
          delete pages[page]
          return { pages }
        }),
    }),
    { name: 'fh-pages', version: 4, migrate: (p, v) => (v < 3 ? { pages: {} } : { pages: Object.fromEntries(Object.entries((p as { pages?: Record<string, PageLayout> })?.pages ?? {}).map(([k, x]) => [k, { order: [], hidden: x.hidden ?? [] }])) }) as never },
  ),
)

/** gespeicherte Reihenfolge auf aktuelle Abschnitte anwenden (entfernte ignorieren) */
export function arrange(ids: string[], layout: PageLayout | undefined): string[] {
  if (!layout?.order.length) return ids
  const out = layout.order.filter((x) => ids.includes(x))
  // neue Abschnitte an ihrer Standardstelle einfügen (vor dem nächsten bekannten Nachfolger), nicht hinten
  ids.forEach((id, i) => {
    if (out.includes(id)) return
    const next = ids.slice(i + 1).find((x) => out.includes(x))
    out.splice(next ? out.indexOf(next) : out.length, 0, id)
  })
  return out
}
