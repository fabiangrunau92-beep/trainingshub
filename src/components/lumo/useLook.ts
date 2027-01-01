import { isoDay } from '../../api/intervals'
import { useClockNow, useToday } from '../../lib/clock'
import type { LumoContext } from '../../lib/lumo'
import { lumoLook, season, type Extra, type Outfit } from '../../lib/lumoOutfit'
import { useExtras } from '../../store/extrasStore'
import { useFeelLog } from '../../store/feelStore'
import { useShifts } from '../../store/shiftStore'
import { localDay } from '../../utils/shifts'
import { useNowWeather } from '../extras/hooks'

/** Lumos Aussehen: Kleidung nach Bereich, Accessoire automatisch nach Lage (Regeln in lumoLook) */
export function useLumoLook(ctx: LumoContext): { outfit: Outfit; extra: Extra } {
  const day = isoDay(useToday())
  const now = useClockNow()
  const phase = useExtras((s) => s.phase?.kind)
  const ill = useFeelLog((s) => (s.answers.findLast((a) => a.q === 'ill' && localDay(a.t) === day)?.v ?? 0) >= 2)
  const t = now.getTime()
  const nightDuty = useShifts((s) => s.shifts.some((x) => x.kind === 'nacht' && t > x.start - 3 * 3600000 && t < x.end))
  const wx = useNowWeather()
  return lumoLook(ctx, { phase, ill, festive: season(day).festive, nightDuty, wx, hour: now.getHours() })
}
