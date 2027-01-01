import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { useBack } from '../lib/back'
import { easeOutExpo } from '../theme/tokens'

/** Tab läuft im offenen Blatt im Kreis, statt auf die Seite dahinter zu springen */
export function keepTab(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Tab') return
  e.stopPropagation()
  const box = e.currentTarget
  const all = [...box.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.matches(':disabled') && !x.closest('[inert]') && x.getClientRects().length)
  const [first, last] = [all[0], all.at(-1)]
  const at = document.activeElement
  if (e.shiftKey ? at === first || at === box : at === last) {
    e.preventDefault()
    ;(e.shiftKey ? last : first)?.focus()
  }
}

/** Bottom-Sheet mit Overlay; schließt per Tap außen, X, Zurück-Taste oder Escape. `tint` = weicher Schein in der Farbe des Werts */
export function Sheet({ open, onClose, title, tint, children }: { open: boolean; onClose: () => void; title: string; tint?: string; children: ReactNode }) {
  useBack(open, onClose)
  const box = useRef<HTMLDivElement>(null)
  // nur schließen, wenn der Druck auch außerhalb begann (nicht beim Markieren von Text nach draußen)
  const outside = useRef(false)
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const el = box.current
    if (!el?.contains(before)) el?.focus({ preventScroll: true })
    return () => {
      const now = document.activeElement
      // Fokus zurück zum Auslöser; Eingabefelder nicht, sonst ginge die Tastatur auf
      if ((!now || now === document.body || el?.contains(now)) && before?.isConnected && !before.matches('input, textarea')) before.focus({ preventScroll: true })
    }
  }, [open])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => (outside.current = e.target === e.currentTarget)} onClick={(e) => (e.stopPropagation(), outside.current && onClose())} onTouchStart={(e) => e.stopPropagation()}>
          <motion.div
            ref={box}
            tabIndex={-1}
            onKeyDown={keepTab}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="card pb-safe mx-auto max-h-[88%] w-full max-w-xl overflow-y-auto outline-none md:max-w-2xl rounded-b-none"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.35, ease: easeOutExpo }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-card px-4 py-2 pt-3">
              <span className="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-label/40" aria-hidden />
              <h2 className="text-base font-semibold">{title}</h2>
              <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Schließen">
                <X size={20} />
              </button>
            </div>
            <div className="relative isolate p-4">
              {tint && <div className="sheet-light" style={{ '--tint': tint } as CSSProperties} aria-hidden />}
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
