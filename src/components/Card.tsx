import { motion } from 'framer-motion'
import type { ReactNode } from 'react'

export function Card({ title, children, className = '', onClick, action }: { title?: string; children: ReactNode; className?: string; onClick?: () => void; action?: ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`card relative p-4 ${onClick ? 'cursor-pointer active:scale-[0.985] transition-transform' : ''} ${className}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick()) : undefined}
    >
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="label">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </motion.section>
  )
}

/** Platzhalter-Block, bis das jeweilige Paket den Inhalt liefert */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-line/60 ${className}`} />
}
