import { useId, useState, type ReactNode } from 'react'
import { tick } from '../lib/haptics'

/** Kleines i: Erklärungen, wie ein Wert entsteht, stehen nie offen auf der Seite, sondern öffnen sich hier. Tippfläche 44 px, Zeichen 18 px. */
export function InfoButton({ open, onClick, of, id, className = '' }: { open?: boolean; onClick: () => void; of: string; id?: string; className?: string }) {
  return (
    <button
      type="button"
      data-i
      aria-label={`Erklärung: ${of}`}
      aria-expanded={open}
      aria-controls={open ? id : undefined}
      onClick={(e) => (e.stopPropagation(), tick(), onClick())}
      className={`-my-3.5 grid size-11 shrink-0 place-items-center ${className}`}
    >
      <span className={`grid size-[18px] place-items-center rounded-full border text-[12px] leading-none font-bold transition-colors ${open ? 'border-text bg-text text-bg' : 'border-label text-label'}`} aria-hidden>i</span>
    </button>
  )
}

/** Aufgeklappte Erklärung */
export function InfoPanel({ id, children, className = '' }: { id?: string; children: ReactNode; className?: string }) {
  return <div id={id} className={`info-in space-y-1.5 rounded-lg bg-line/40 px-3 py-2.5 text-left text-[13px] leading-snug ${className}`}>{children}</div>
}

/** Zeile mit i dahinter, die Erklärung klappt darunter auf */
export function InfoLine({ of, line, children, className = '' }: { of: string; line: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={className}>
      <div className="flex items-center justify-center text-xs text-label">
        <span>{line}</span>
        <InfoButton of={of} open={open} id={id} onClick={() => setOpen(!open)} className="-mr-3" />
      </div>
      {open && <InfoPanel id={id} className="mt-2.5">{children}</InfoPanel>}
    </div>
  )
}
