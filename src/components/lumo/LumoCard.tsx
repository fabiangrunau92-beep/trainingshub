import { motion } from 'framer-motion'
import { isoDay } from '../../api/intervals'
import type { LumoContext } from '../../lib/lumo'
import { useLumoLook } from './useLook'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { LumoFace } from './LumoFace'
import { useLumo } from './useLumo'

/** Lumo kompakt: Figur + Sprechblase (Gedanke + Analyse), wechselt einmal am Tag */
export function LumoCard({ ctx, compact }: { ctx: LumoContext; compact?: boolean }) {
  const l = useLumo(ctx, 0)
  // in Reitern mit Seitenkopf steht die Weisheit schon oben
  const faith = useSettings((s) => s.verses) && !compact
  const on = useSettings((s) => s.lumo)
  const name = useSettings((s) => s.lumoName) || 'Lumo'
  const day = isoDay(useUi((s) => s.date))
  const look = useLumoLook(ctx, day)
  if (!l || !on) return null
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card flex items-center gap-2.5 px-2.5 py-2">
      <div className="shrink-0">
        <LumoFace mood={l.mood} size={56} outfit={look.outfit} extra={look.extra} />
      </div>
      <div className="min-w-0 flex-1 border-l border-line pl-2.5">
        {faith && (
          <p className="font-serif text-[14px] leading-snug italic">
            „{l.wisdom.t}“{l.wisdom.ref && <span className="ml-1 text-[10.5px] not-italic text-label">frei nach {l.wisdom.ref}</span>}
          </p>
        )}
        <p className={`text-[13px] leading-snug ${faith ? 'mt-1 text-label' : ''}`}>
          <span className="font-semibold text-text">{name}: </span>
          {l.analysis}
        </p>
      </div>
    </motion.div>
  )
}
