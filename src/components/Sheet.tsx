import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { easeOutExpo } from '../theme/tokens'

/** Bottom-Sheet mit Overlay; schließt per Tap außen, X oder Escape */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => (e.stopPropagation(), onClose())} onTouchStart={(e) => e.stopPropagation()}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="card pb-safe mx-auto max-h-[88vh] w-full max-w-xl overflow-y-auto md:max-w-2xl rounded-b-none"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.35, ease: easeOutExpo }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-card px-4 py-2">
              <h2 className="text-base font-semibold">{title}</h2>
              <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Schließen">
                <X size={20} />
              </button>
            </div>
            <div className="p-4">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
