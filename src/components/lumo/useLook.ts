import type { LumoContext } from '../../lib/lumo'
import { lumoLook, type Extra, type Outfit } from '../../lib/lumoOutfit'
import { useExtras, type PhaseKind } from '../../store/extrasStore'

const PHASE_EXTRA: Partial<Record<PhaseKind, Extra>> = { sick: 'thermo', injured: 'bandage', rest: 'halo', vacation: 'sunglasses', travel: 'suitcase', stress: 'headphones', taper: 'flower' }

/** Lumos Aussehen: Outfit nach Bereich, Accessoire aus der Garderobe oder tägliche Überraschung */
export function useLumoLook(ctx: LumoContext, day: string): { outfit: Outfit; extra: Extra } {
  const w = useExtras((s) => s.wardrobe)
  const phase = useExtras((s) => s.phase?.kind)
  const look = lumoLook(ctx, day)
  const ph = phase ? PHASE_EXTRA[phase] : null
  if (ph) return { ...look, extra: ph }
  return w ? { ...look, extra: w } : look
}
