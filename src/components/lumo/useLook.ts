import type { LumoContext } from '../../lib/lumo'
import { lumoLook, type Extra, type Outfit } from '../../lib/lumoOutfit'
import { useExtras } from '../../store/extrasStore'

/** Lumos Aussehen: Outfit nach Bereich, Accessoire aus der Garderobe oder tägliche Überraschung */
export function useLumoLook(ctx: LumoContext, day: string): { outfit: Outfit; extra: Extra } {
  const w = useExtras((s) => s.wardrobe)
  const look = lumoLook(ctx, day)
  return w ? { ...look, extra: w } : look
}
