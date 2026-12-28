import type { ReactNode } from 'react'

/** Überschrift eines Themas direkt auf der Seite: eine Frage, dazu höchstens ein Satz, der zum Thema führt */
export function Chapter({ title, lead, children }: { title?: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section data-chapter={title ?? ''} className="chapter">
      {title && (
        <div data-chapter-head className="mb-3 px-1">
          <h2 className="chapter-title paper">{title}</h2>
          {lead && <p className="paper mt-0.5 text-[14px] leading-snug text-label">{lead}</p>}
        </div>
      )}
      {children}
    </section>
  )
}
