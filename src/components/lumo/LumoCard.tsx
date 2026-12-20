import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { LumoContext } from '../../lib/lumo'
import { tick } from '../../lib/haptics'
import { useSettings } from '../../store/settingsStore'
import { LumoFace } from './LumoFace'
import { useLumo } from './useLumo'

/** Lumo mit Sprechblase: Gedanke + Analyse. Tippen = nächster Gedanke. */
export function LumoCard({ ctx, compact = false }: { ctx: LumoContext; compact?: boolean }) {
  const [slot, setSlot] = useState(0)
  const l = useLumo(ctx, slot)
  const faith = useSettings((s) => s.verses)
  if (!l) return null
  return (
    <button type="button" onClick={() => (tick(), setSlot(slot + 1))} className="card flex w-full items-start gap-3 p-3 text-left" aria-label="Lumo – antippen für einen neuen Gedanken">
      <div className="shrink-0 pt-1">
        <LumoFace mood={l.mood} size={compact ? 52 : 64} />
        <p className="mt-0.5 text-center text-[10px] font-bold tracking-wide text-label">LUMO</p>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={slot} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }} className="relative min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-line/60 px-3 py-2">
          {faith && (
            <p className="font-serif text-[13px] leading-snug italic">
              „{l.wisdom.t}“{l.wisdom.ref && <span className="ml-1 text-[10px] not-italic text-label">{l.wisdom.ref}</span>}
            </p>
          )}
          <p className={`text-xs leading-snug ${faith ? 'mt-1.5 text-label' : ''}`}>{l.analysis}</p>
        </motion.div>
      </AnimatePresence>
    </button>
  )
}
