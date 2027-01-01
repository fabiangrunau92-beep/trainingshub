import { underload } from '../../utils/science'
import { useHour } from '../../lib/clock'
import { useAcwr } from '../extras/smartHooks'
import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useDayMetrics, useDaily, useStandings } from '../../api/queries'
import { lumoSay, type LumoContext, type LumoFacts, type LumoLine } from '../../lib/lumo'
import { useTonight } from '../../lib/useTonight'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { DOMAIN_LABEL, type Domain } from '../../utils/leagues'

const DOM: Partial<Record<LumoContext, Domain>> = { sleep: 'sleep', recovery: 'recovery', training: 'training', run: 'run', ride: 'ride', league: 'fitness', fitness: 'fitness' }

/** Fakten für Lumo aus den vorhandenen Kennzahlen */
/** `on` = fester Tag (Widgets, Morgen-Check), sonst der gewählte */
export function useLumoFacts(ctx: LumoContext, on?: Date): LumoFacts | null {
  const sel = useUi((s) => s.date)
  const date = on ?? sel
  const m = useDayMetrics(date)
  const rows = useDaily(date, 28)
  const acwr = useAcwr(date)
  const st = useStandings(date)
  const t = useTonight(date)
  const goal = useSettings((s) => s.manual.sleepGoalH)
  const hour = useHour()
  return useMemo(() => {
    if (!m) return null
    const hrvs = rows.slice(0, -1).map((r) => r.hrv).filter((x): x is number => x != null)
    const rhrs = rows.slice(0, -1).map((r) => r.rhr).filter((x): x is number => x != null)
    const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
    const hb = mean(hrvs)
    const rb = mean(rhrs)
    const d = DOM[ctx] ?? (st ? (['run', 'ride', 'sleep', 'recovery'] as Domain[]).find((x) => st[x].now && st[x].now!.zone !== 'mid') ?? 'fitness' : 'fitness')
    const s = st?.[d]
    const ctl = rows.at(-1)?.ctl ?? null
    const ctl7 = rows.at(-8)?.ctl ?? null
    const runVdot = st?.run.now?.parts.find((p) => p.k === 'vdot')
    const wkg = st?.ride.now?.parts.find((p) => p.k === 'wkg')
    return {
      recovery: m.recovery,
      // nur, wenn der Abstand größer ist als die übliche Schwankung
      hrvDeltaPct: m.hrv != null && hb && m.hrvZ != null && Math.abs(m.hrvZ) >= 1 ? ((m.hrv - hb) / hb) * 100 : null,
      rhrDelta: m.restingHR != null && rb && m.rhrZ != null && Math.abs(m.rhrZ) >= 1 ? m.restingHR - rb : null,
      sleepH: m.sleepSecs != null ? m.sleepSecs / 3600 : null,
      sleepGoalH: goal ?? t?.targetH ?? 8,
      debtH: t && t.bank.measured ? Math.max(0, -t.bank.balanceH) : null,
      nights: t?.bank.measured,
      strain: m.strain,
      acwr: acwr && acwr.zone !== 'restart' && (acwr.zone !== 'low' || underload(acwr)) ? acwr.ratio : null,
      ctl,
      ctlWeek: ctl != null && ctl7 != null ? ctl - ctl7 : null,
      league: s?.now ? { name: s.now.name, zone: s.now.zone, delta: s.week ? s.now.score - s.week.score : null, domain: DOMAIN_LABEL[d] } : null,
      matchStreak: s?.matches.length ? s.matches.slice(-5).map((x) => x.result).join('') : null,
      vdot: runVdot ? Number(runVdot.raw.replace(',', '.')) : null,
      wkg: wkg ? Number(wkg.raw.replace(',', '.')) : null,
      hour,
    }
  }, [m, rows, acwr, st, t, goal, ctx, hour])
}

export function useLumo(ctx: LumoContext, slot = 0, on?: Date): LumoLine | null {
  const f = useLumoFacts(ctx, on)
  const sel = useUi((s) => s.date)
  const day = isoDay(on ?? sel)
  return useMemo(() => (f ? lumoSay(ctx, f, day, slot) : null), [f, ctx, day, slot])
}
