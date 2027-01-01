import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { goArea, openValue, type Goal } from '../lib/go'
import { tick } from '../lib/haptics'
import { useUi, type InfoKey } from '../store/uiStore'
import { InfoButton, InfoPanel } from './Info'

/** Ziel der offenen Seite: Karten darin verweisen nicht noch einmal auf sie selbst */
export const Here = createContext<Goal | null>(null)

/** `to` = die ganze Karte führt zur Seite mit allem zu diesem Wert, sichtbar am Pfeil im Kopf. `info` = Erklärung, wie der Wert entsteht; öffnet sich nur über das i neben dem Titel. `help` = das i öffnet stattdessen das Erklärblatt dieses Werts */
export function Card({ title, children, className = '', onClick, action, info, help, to: goal }: { title?: string; children: ReactNode; className?: string; onClick?: () => void; action?: ReactNode; info?: ReactNode; help?: InfoKey; to?: Goal }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const here = useContext(Here)
  const to = goal && goal !== here ? goal : undefined
  const more = to && (
    <button type="button" onClick={() => (tick(), openValue(to))} className="-my-3 -mr-3 grid h-11 w-9 shrink-0 place-items-center text-label" aria-label={`${title ?? 'Wert'}: alles dazu`}>
      <ChevronRight size={16} aria-hidden />
    </button>
  )
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`card relative px-3.5 py-3 ${onClick || to ? 'cursor-pointer active:scale-[0.985] transition-transform' : ''} ${className}`}
      {...(to ? goArea(to) : { onClick })}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick()) : undefined}
    >
      {(title || action || to) && (
        <div className="mb-2 flex items-center justify-between gap-2">
          {title && (info || help ? <div className="flex min-w-0 items-center"><h2 className="label">{title}</h2><InfoButton of={title} open={help ? undefined : open} id={id} onClick={() => (help ? useUi.getState().openInfoDirect(help) : setOpen(!open))} className="-mr-3" /></div> : <h2 className="label">{title}</h2>)}
          {more ? <div className="ml-auto flex items-center gap-1.5">{action}{more}</div> : action}
        </div>
      )}
      {info && open && <InfoPanel id={id} className="mb-2.5">{info}</InfoPanel>}
      {children}
    </motion.section>
  )
}

/** Platzhalter-Block, bis das jeweilige Paket den Inhalt liefert */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-xl bg-line/60 ${className}`} />
}
