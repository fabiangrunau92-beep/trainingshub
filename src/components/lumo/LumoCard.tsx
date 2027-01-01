import { useLate } from '../../lib/useBrain'
import { useTonight } from '../../lib/useTonight'
import { motion } from './still'
import { isoDay } from '../../api/intervals'
import type { LumoContext } from '../../lib/lumo'
import { useLumoLook } from './useLook'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { LumoFace } from './LumoFace'
import { useLumo } from './useLumo'
import { useDayMetrics } from '../../api/queries'
import { useSuggestion } from '../extras/hooks'
import { wisdomFor, type Theme } from '../../lib/lumoWisdom'
import { daySentence } from '../../coach/daySentence'
import type { LumoMood } from '../../lib/lumo'
import type { Extra, Outfit } from '../../lib/lumoOutfit'

/** Lumo kompakt: Figur + Sprechblase (Gedanke + Analyse), wechselt einmal am Tag */
export function LumoCard({ ctx, compact }: { ctx: LumoContext; compact?: boolean }) {
  const l = useLumo(ctx, 0)
  // in Reitern mit Seitenkopf steht die Weisheit schon oben
  const faith = useSettings((s) => s.verses) && !compact
  const on = useSettings((s) => s.lumo)
  const name = useSettings((s) => s.lumoName) || 'Lumo'
  const look = useLumoLook(ctx)
  if (!l || !on) return null
  if (ctx === 'home') return <DayLine name={name} faith={faith} mood={l.mood} outfit={look.outfit} extra={look.extra} scene={look.scene} />
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card flex items-center gap-2.5 px-2.5 py-2">
      <div className="shrink-0">
        <LumoFace mood={l.mood} size={56} outfit={look.outfit} extra={look.extra} scene={look.scene} />
      </div>
      <div className="min-w-0 flex-1 border-l border-line pl-2.5">
        {faith && (
          <p className="font-serif text-[14px] leading-snug italic">
            „{l.wisdom.t}“{l.wisdom.ref && <span className="ml-1 text-[12px] not-italic text-label">frei nach {l.wisdom.ref}</span>}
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

/** Startseite: Lumos Tagessatz (Lage, Grund, was tun) mit christlichem Gedanken darin statt eigener Verszeile */
function DayLine({ name, faith, mood, outfit, extra, scene }: { name: string; faith: boolean; mood: LumoMood; outfit: Outfit; extra: Extra; scene?: string }) {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const sug = useSuggestion(date)
  const day = isoDay(date)
  const r = m?.recovery
  const th: Theme[] = r == null ? ['hope', 'thanks'] : r >= 67 ? ['effort', 'joy'] : r >= 34 ? ['discipline', 'patience'] : ['rest', 'patience']
  const w = faith ? wisdomFor(day, th, 11) : null
  const t = useTonight()
  const d = daySentence(m, sug, w, t ? { afterNight: t.shift.afterNight, today: t.shift.today } : undefined, useLate())
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card flex items-start gap-2.5 px-3 py-2.5">
      <div className="shrink-0">
        <LumoFace mood={mood} size={56} outfit={outfit} extra={extra} scene={scene} />
      </div>
      <p className="min-w-0 flex-1 text-[13.5px] leading-snug">
        <span className="font-semibold">{name}: </span>
        {d.lage} {d.grund && <span className="text-label">{d.grund} </span>}
        {d.tun && <span className="font-medium">{d.tun} </span>}
        {d.gedanke && (
          <span className="font-serif text-text/85 italic">
            {d.gedanke} <span className="text-[12px] not-italic text-label">(frei nach {w!.ref})</span>
          </span>
        )}
      </p>
    </motion.div>
  )
}
