import { useMemo, useState } from 'react'
import { isoDay } from '../../api/intervals'
import { useDayMetrics, useDaily, useStandings } from '../../api/queries'
import { lumoSay, type LumoContext, type LumoFacts, type LumoLine } from '../../lib/lumo'
import { useTonight } from '../../lib/useTonight'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { DOMAIN_LABEL, type Domain } from '../../utils/leagues'

const DOM: Partial<Record<LumoContext, Domain>> = { sleep: 'sleep', recovery: 'recovery', training: 'training', run: 'run', ride: 'ride', league: 'fitness', fitness: 'fitness' }

/** Fakten für Lumo aus den vorhandenen Kennzahlen */
export function useLumoFacts(ctx: LumoContext): LumoFacts | null {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const rows = useDaily(date, 28)
  const st = useStandings(date)
  const t = useTonight()
  const goal = useSettings((s) => s.manual.sleepGoalH)
  const [hour] = useState(() => new Date().getHours())
  return useMemo(() => {
    if (!m) return null
    const hrvs = rows.slice(0, -1).map((r) => r.hrv).filter((x): x is number => x != null)
    const rhrs = rows.slice(0, -1).map((r) => r.rhr).filter((x): x is number => x != null)
    const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
    const hb = mean(hrvs)
    const rb = mean(rhrs)
    const l7 = rows.slice(-7).reduce((s, r) => s + r.load, 0) / 7
    const l28 = rows.reduce((s, r) => s + r.load, 0) / Math.max(1, rows.length)
    const d = DOM[ctx] ?? (st ? (['run', 'ride', 'sleep', 'recovery'] as Domain[]).find((x) => st[x].now && st[x].now!.zone !== 'mid') ?? 'fitness' : 'fitness')
    const s = st?.[d]
    const ctl = rows.at(-1)?.ctl ?? null
    const ctl7 = rows.at(-8)?.ctl ?? null
    const runVdot = st?.run.now?.parts.find((p) => p.k === 'vdot')
    const wkg = st?.ride.now?.parts.find((p) => p.k === 'wkg')
    return {
      recovery: m.recovery,
      hrvDeltaPct: m.hrv != null && hb ? ((m.hrv - hb) / hb) * 100 : null,
      rhrDelta: m.restingHR != null && rb ? m.restingHR - rb : null,
      sleepH: m.sleepSecs != null ? m.sleepSecs / 3600 : null,
      sleepGoalH: goal ?? t?.targetH ?? 8,
      debtH: t ? Math.max(0, -t.bank.balanceH) : null,
      strain: m.strain,
      acwr: l28 > 0 ? l7 / l28 : null,
      ctl,
      ctlWeek: ctl != null && ctl7 != null ? ctl - ctl7 : null,
      league: s?.now ? { name: s.now.name, zone: s.now.zone, delta: s.week ? s.now.score - s.week.score : null, domain: DOMAIN_LABEL[d] } : null,
      matchStreak: s?.matches.length ? s.matches.slice(-5).map((x) => x.result).join('') : null,
      vdot: runVdot ? Number(runVdot.raw.replace(',', '.')) : null,
      wkg: wkg ? Number(wkg.raw.replace(',', '.')) : null,
      hour,
    }
  }, [m, rows, st, t, goal, ctx, hour])
}

export function useLumo(ctx: LumoContext, slot = 0): LumoLine | null {
  const f = useLumoFacts(ctx)
  const day = isoDay(useUi((s) => s.date))
  return useMemo(() => (f ? lumoSay(ctx, f, day, slot) : null), [f, ctx, day, slot])
}
