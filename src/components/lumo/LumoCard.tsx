import { motion } from 'framer-motion'
import { isoDay } from '../../api/intervals'
import type { LumoContext } from '../../lib/lumo'
import { lumoLook } from '../../lib/lumoOutfit'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { LumoFace } from './LumoFace'
import { useLumo } from './useLumo'

/** Lumo kompakt: Figur + Sprechblase (Gedanke + Analyse), wechselt einmal am Tag */
export function LumoCard({ ctx }: { ctx: LumoContext; compact?: boolean }) {
  const l = useLumo(ctx, 0)
  const faith = useSettings((s) => s.verses)
  const day = isoDay(useUi((s) => s.date))
  if (!l) return null
  const look = lumoLook(ctx, day)
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card flex items-center gap-2.5 px-2.5 py-2">
      <div className="shrink-0">
        <LumoFace mood={l.mood} size={46} outfit={look.outfit} extra={look.extra} />
      </div>
      <div className="min-w-0 flex-1 border-l border-line pl-2.5">
        {faith && (
          <p className="font-serif text-[12px] leading-snug italic">
            „{l.wisdom.t}“{l.wisdom.ref && <span className="ml-1 text-[9.5px] not-italic text-label">{l.wisdom.ref}</span>}
          </p>
        )}
        <p className={`text-[11px] leading-snug ${faith ? 'mt-1 text-label' : ''}`}>
          <span className="font-semibold text-text">Lumo: </span>
          {l.analysis}
        </p>
      </div>
    </motion.div>
  )
}
