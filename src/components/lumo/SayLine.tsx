import type { ReactNode } from 'react'
import type { LumoContext, LumoMood } from '../../lib/lumo'
import { useSettings } from '../../store/settingsStore'
import { nb } from '../../utils/nb'
import { LumoFace } from './LumoFace'
import { useLumo } from './useLumo'
import { useLumoLook } from './useLook'

/** Figur mit einem kurzen Satz, ohne eigene Karte (steht in der ersten Karte einer Seite) */
export function SayLine({ ctx, mood, children, className = '' }: { ctx: LumoContext; mood?: LumoMood; children?: ReactNode; className?: string }) {
  const l = useLumo(ctx, 0)
  const on = useSettings((s) => s.lumo)
  const look = useLumoLook(ctx)
  const text = children ?? l?.analysis
  if (!text) return null
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {on && (
        <div className="say-face shrink-0">
          <LumoFace mood={mood ?? l?.mood ?? 'happy'} size={64} outfit={look.outfit} extra={look.extra} scene={look.scene} />
        </div>
      )}
      <div className="say min-w-0 flex-1 text-[14px] leading-snug">{typeof text === 'string' ? nb(text) : text}</div>
    </div>
  )
}
