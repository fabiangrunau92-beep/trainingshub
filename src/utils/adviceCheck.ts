/**
 * Haben die Ratschläge geholfen? Für jeden Rat nach einer Eingabe: Hast du ihn befolgt, und wie ging es dir am nächsten Tag?
 * Befolgt liest die App aus Schlaf und Training ab; nur bei Essen und Stress fragt sie nach.
 * Verglichen wird mit den Tagen, an denen derselbe Rat nicht befolgt wurde. Sonst sähe jeder Rat gut aus, weil es
 * nach schlechten Tagen meist von selbst besser wird.
 */
import { addDaysIso } from './biometricsEngine'
import { answerTips, type Answer } from './feelAsk'
import { apart, CAUSE_Z, estimate, FEEL_V, feelTips, mean, MIN_SIDE, type FeelCtx, type FeelModel, type Situation, type Tap } from './feelModel'

export interface Rule { key: string; t: string; how: 'sleep' | 'easy' | 'rest' | 'ask'; ask?: string }
export const RULES: Rule[] = [
  { key: 'sleep', t: 'Schlaf nachholen', how: 'sleep' },
  { key: 'fooled', t: 'Trotz gutem Gefühl früh schlafen', how: 'sleep' },
  { key: 'load', t: 'Nach fordernden Tagen leichter trainieren', how: 'easy' },
  { key: 'days', t: 'Bewusst Erholung einplanen', how: 'easy' },
  { key: 'sore', t: 'Bei Muskelkater nichts Hartes', how: 'easy' },
  { key: 'pain', t: 'Bei Schmerzen schonen', how: 'rest' },
  { key: 'ill', t: 'Bei Krankheitsanzeichen schonen', how: 'rest' },
  { key: 'food', t: 'Essen und Trinken nachholen', how: 'ask', ask: 'Du hattest wenig gegessen oder getrunken. Hast du es nachgeholt?' },
  { key: 'stress', t: 'Bei Stress locker bewegen oder ruhig atmen', how: 'ask', ask: 'Du hattest Stress. Hast du dir einen Spaziergang oder ein paar ruhige Minuten genommen?' },
]
export interface AdviceStat { key: string; t: string; did: number[]; not: number[]; /** 1 = klar besser mit Rat, −1 = klar schlechter */ clear: 1 | -1 | 0 }
export interface AdvicePending { id: string; key: string; ask: string }
export interface AdviceCheck { stats: AdviceStat[]; pending: AdvicePending | null }

const HOUR = 3600000
/** Last, ab der eine Einheit nicht mehr leicht ist */
const EASY = 50
const LIGHT = 20

export function adviceCheck(i: { taps: { tap: Tap; s: Situation }[]; feel: Map<string, number>; answers: Answer[]; model: FeelModel; ctx: FeelCtx; did: Record<string, 0 | 1>; now: number }): AdviceCheck {
  const seen = new Set<string>()
  const by = new Map<string, { did: number[]; not: number[] }>()
  let pending: AdvicePending | null = null
  for (const { tap, s } of i.taps) {
    // Antworten im Journal: dazu gab es keinen Rat
    if (tap.m) continue
    const from = addDaysIso(s.day, -6)
    const low = [...i.feel].filter(([d, v]) => d >= from && d <= s.day && v <= 2).length
    const keys = new Set([...answerTips(i.answers.filter((a) => a.t <= tap.t + HOUR), tap.t), ...feelTips(estimate(i.model, s), tap.k, low)].map((x) => x.key))
    for (const r of RULES) {
      const id = `${s.day}|${r.key}`
      if (!keys.has(r.key) || seen.has(id)) continue
      seen.add(id)
      const next = addDaysIso(s.day, 1)
      if (r.how === 'ask' && i.did[id] == null) {
        if (i.now - tap.t >= 3 * HOUR && i.now - tap.t < 36 * HOUR) pending = { id, key: r.key, ask: r.ask! }
        continue
      }
      const v = FEEL_V[tap.k] ?? 2, after = i.feel.get(next)
      if (after == null) continue
      const later = [...(i.ctx.acts.get(s.day) ?? []).filter((a) => a.end > tap.t), ...(r.how === 'easy' ? (i.ctx.acts.get(next) ?? []) : [])].reduce((m, a) => Math.max(m, a.load), 0)
      const pct = r.how === 'sleep' ? i.ctx.metrics(next)?.sleepPct : null
      const ok = r.how === 'ask' ? i.did[id] === 1 : r.how === 'sleep' ? (pct == null ? null : pct >= 90) : later < (r.how === 'easy' ? EASY : LIGHT)
      if (ok == null) continue
      const o = by.get(r.key) ?? { did: [], not: [] }
      ;(ok ? o.did : o.not).push(after - v)
      by.set(r.key, o)
    }
  }
  const stats = RULES.flatMap((r) => {
    const o = by.get(r.key)
    if (!o) return []
    const enough = o.did.length >= MIN_SIDE && o.not.length >= MIN_SIDE
    return [{ key: r.key, t: r.t, ...o, clear: enough && apart(o.did, o.not, CAUSE_Z) ? (mean(o.did) > mean(o.not) ? 1 as const : -1 as const) : 0 as const }]
  })
  return { stats, pending }
}
