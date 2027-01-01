import { motion, useMotionValue, useTransform, animate } from 'framer-motion'
import { RefreshCw } from 'lucide-react'
import { type ReactNode, type UIEvent, useRef } from 'react'
import { tick } from '../lib/haptics'

const TRIGGER = 70

/** Scroll-Container mit Pull-to-Refresh (nur wenn ganz oben gescrollt) */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<void> | void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const startY = useRef<number | null>(null)
  const armed = useRef(false)
  const pull = useMotionValue(0)
  const rotate = useTransform(pull, [0, TRIGGER], [0, 270])
  const opacity = useTransform(pull, [0, 24, TRIGGER], [0, 0.4, 1])

  // Kopfleiste: Trennlinie erst, wenn Inhalt darunter verschwindet
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    const down = e.currentTarget.scrollTop > 6
    if (down !== 'scrolled' in document.body.dataset) document.body.toggleAttribute('data-scrolled', down)
  }

  const onStart = (e: React.TouchEvent) => {
    startY.current = (ref.current?.scrollTop ?? 1) <= 0 ? e.touches[0].clientY : null
  }
  const onMove = (e: React.TouchEvent) => {
    if (startY.current === null) return
    const dy = e.touches[0].clientY - startY.current
    if (dy <= 0) {
      armed.current = false
      return pull.set(0)
    }
    const v = Math.min(110, dy * 0.5)
    pull.set(v)
    if (v >= TRIGGER && !armed.current) {
      armed.current = true
      tick()
    } else if (v < TRIGGER) armed.current = false
  }
  const onEnd = async () => {
    startY.current = null
    if (armed.current) {
      armed.current = false
      animate(pull, 48, { duration: 0.2 })
      await onRefresh()
    }
    animate(pull, 0, { duration: 0.35, ease: [0.22, 1, 0.36, 1] })
  }
  // vom System abgebrochen (z. B. Anruf, Benachrichtigungsleiste): zurück ohne zu laden
  const onCancel = () => {
    startY.current = null
    armed.current = false
    animate(pull, 0, { duration: 0.2 })
  }

  return (
    <div
      ref={ref}
      data-scroll
      onScroll={onScroll}
      onTouchStart={onStart}
      onTouchMove={onMove}
      onTouchEnd={onEnd}
      onTouchCancel={onCancel}
      className="h-full overflow-y-auto overscroll-contain"
    >
      <motion.div style={{ height: pull }} className="flex items-end justify-center overflow-hidden">
        <motion.span style={{ rotate, opacity }} className="mb-2 text-label">
          <RefreshCw size={18} />
        </motion.span>
      </motion.div>
      {children}
    </div>
  )
}
