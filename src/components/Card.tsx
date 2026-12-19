import type { ReactNode } from 'react'

export function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-4 ${className}`}>
      {title && <h2 className="label mb-3">{title}</h2>}
      {children}
    </section>
  )
}

/** Platzhalter-Block, bis das jeweilige Paket den Inhalt liefert */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-line/60 ${className}`} />
}
