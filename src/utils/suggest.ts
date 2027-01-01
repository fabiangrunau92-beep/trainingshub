/**
 * Trainingsvorschlag aus Bereitschaft, Form (TSB) und Fitness (CTL).
 * Logik nach polarisiertem Modell (Seiler): bei hoher Bereitschaft Qualität (VO₂max/Schwelle),
 * sonst Grundlage (Zone 2); bei niedriger Bereitschaft Ruhe. Dauer skaliert mit CTL.
 */
import type { Limit } from './limits'
import { workout } from '../coach/sessions'
import type { ReadinessLevel } from './readiness'

export type SuggestSport = 'run' | 'ride'
export interface Suggestion {
  kind: 'rest' | 'easy' | 'endurance' | 'tempo' | 'intervals'
  sport: SuggestSport | null
  title: string
  minutes: number
  intensity: string
  why: string
  /** Intervals-Workout-Text (Zeilen „- 10m Z2“) */
  steps: string
  /** höchstens drei Gründe aus deinen Daten (utils/reasons) */
  reasons?: string[]
  /** Werte von heute fehlen noch */
  provisional?: boolean
  /** vom Tageslimit gekürzt */
  capped?: boolean
}

const round5 = (m: number) => Math.max(20, Math.round(m / 5) * 5)

export function suggest(o: { level: ReadinessLevel | null; score: number | null; tsb: number | null; ctl: number | null; sport: SuggestSport | null; hardDaysAgo: number | null }): Suggestion {
  const sp = o.sport ?? 'run'
  const ctl = o.ctl ?? 30
  const base = sp === 'ride' ? 45 + ctl * 0.9 : 30 + ctl * 0.6
  const hr = sp === 'run' ? ' HR' : ''
  const tsb = o.tsb ?? 0
  const of = (kind: 'easy' | 'endurance' | 'tempo' | 'intervals', minutes: number) => { const w = workout(kind, sp, minutes)!; return { kind, sport: sp, title: w.title, minutes, intensity: w.intensity, steps: w.steps } }
  if (o.level === 'rest' || (o.score != null && o.score < 30) || tsb < -30) {
    return { kind: 'rest', sport: null, title: 'Ruhetag', minutes: 30, intensity: 'sehr locker', why: 'Bereitschaft niedrig bzw. Form tief im Minus – heute zählt die Erholung.', steps: '- 30m Z1' + hr }
  }
  if (o.level === 'reduced' || tsb < -20) {
    return { ...of('easy', round5(base * 0.8)), why: 'Reduzierte Bereitschaft: Durchblutung fördern, keine neue Ermüdung.' }
  }
  // ohne Werte von heute Morgen keine harte Einheit vorschlagen
  if (o.level == null) return { ...of('endurance', round5(base)), why: 'Deine Werte von heute Morgen fehlen. Mit einer lockeren Einheit machst du nichts falsch.' }
  const recentHard = o.hardDaysAgo != null && o.hardDaysAgo < 2
  // Dauer nie kürzer als die Bausteine zusammen (Einrollen, Intervalle, Ausrollen)
  if (o.level === 'high' && !recentHard && tsb > -15) return { ...of('intervals', Math.max(sp === 'ride' ? 65 : 45, round5(base))), why: 'Hohe Bereitschaft und frische Form – ideal für einen Qualitätsreiz.' }
  if (!recentHard && tsb > -10) return { ...of('tempo', Math.max(sp === 'ride' ? 70 : 50, round5(base * 1.1))), why: sp === 'ride' ? 'Normale Bereitschaft: kontrollierter Reiz knapp unter der Schwelle.' : 'Normale Bereitschaft: kontrollierter Tempo-Reiz.' }
  return { ...of('endurance', round5(base * 1.2)), why: recentHard ? 'Harte Einheit liegt kurz zurück – Grundlage baut weiter auf, ohne zu überladen.' : 'Grundlage ist der größte Hebel für deine Fitness (80 % locker).' }
}

/** Vorschlag auf das Tageslimit kürzen (utils/limits): kürzer heißt dann auch locker statt Intervalle */
export function capSuggestion(s: Suggestion, l: Pick<Limit, 'max' | 'maxMin' | 'why' | 'state'> & { done?: number } | null): Suggestion {
  if (!l || !s.sport || s.kind === 'rest') return s
  if (l.state === 'over' || l.state === 'done') return { kind: 'rest', sport: null, title: 'Genug für heute', minutes: 0, intensity: 'Ruhe', why: l.state === 'done' ? 'Dein Tageslimit ist erreicht.' : 'Du bist schon über deinem Tageslimit.', steps: '', capped: true }
  // maxMin gilt für den ganzen Tag: abziehen, was heute schon war (beim Laufen km über das eigene Tempo)
  const left = l.max > 0 ? Math.round(l.maxMin * (1 - Math.min(1, (l.done ?? 0) / l.max))) : 0
  if (s.minutes <= left) return s
  if (l.max === 0) return { kind: 'rest', sport: null, title: 'Pause', minutes: 0, intensity: 'Ruhe', why: l.why, steps: '', capped: true }
  if (l.done && left < 15) return { kind: 'rest', sport: null, title: 'Genug für heute', minutes: 0, intensity: 'Ruhe', why: 'Dein Tageslimit ist fast erreicht.', steps: '', capped: true }
  const m = left
  return { ...s, kind: 'easy', title: s.sport === 'ride' ? 'Kurze lockere Fahrt' : 'Kurzer lockerer Lauf', minutes: m, intensity: 'Zone 1–2', why: l.why, steps: `- ${m}m Z2${s.sport === 'run' ? ' HR' : ''}`, capped: true }
}
