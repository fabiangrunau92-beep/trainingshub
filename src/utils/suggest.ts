/**
 * Trainingsvorschlag aus Bereitschaft, Form (TSB) und Fitness (CTL).
 * Logik nach polarisiertem Modell (Seiler): bei hoher Bereitschaft Qualität (VO₂max/Schwelle),
 * sonst Grundlage (Zone 2); bei niedriger Bereitschaft Ruhe. Dauer skaliert mit CTL.
 */
import type { Limit } from './limits'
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
  if (o.level === 'rest' || (o.score != null && o.score < 30) || tsb < -30) {
    return { kind: 'rest', sport: null, title: 'Ruhetag', minutes: 30, intensity: 'sehr locker', why: 'Bereitschaft niedrig bzw. Form tief im Minus – heute zählt die Erholung.', steps: '- 30m Z1' + hr }
  }
  if (o.level === 'reduced' || tsb < -20) {
    const m = round5(base * 0.8)
    return { kind: 'easy', sport: sp, title: sp === 'ride' ? 'Lockere Grundlage' : 'Lockerer Dauerlauf', minutes: m, intensity: 'Zone 1–2', why: 'Reduzierte Bereitschaft: Durchblutung fördern, keine neue Ermüdung.', steps: `- ${m}m Z2${hr}` }
  }
  const recentHard = o.hardDaysAgo != null && o.hardDaysAgo < 2
  if (o.level === 'high' && !recentHard && tsb > -15) {
    // Dauer nie kürzer als die Bausteine zusammen (Einrollen, Intervalle, Ausrollen)
    const m = Math.max(sp === 'ride' ? 65 : 45, round5(base))
    if (sp === 'ride')
      return { kind: 'intervals', sport: sp, title: 'VO₂max-Intervalle 5 × 4 min', minutes: m, intensity: 'Zone 5', why: 'Hohe Bereitschaft und frische Form – ideal für einen Qualitätsreiz.', steps: `- 15m Z2\n5x\n- 4m Z5\n- 4m Z1\n\n- ${Math.max(10, m - 55)}m Z2` }
    return { kind: 'intervals', sport: sp, title: 'Intervalle 5 × 3 min', minutes: m, intensity: 'Zone 4–5', why: 'Hohe Bereitschaft und frische Form – ideal für einen Qualitätsreiz.', steps: `- 15m Z2 HR\n5x\n- 3m Z5 HR\n- 2m Z1 HR\n\n- ${Math.max(5, m - 40)}m Z2 HR` }
  }
  if (!recentHard && tsb > -10) {
    const m = Math.max(sp === 'ride' ? 70 : 50, round5(base * 1.1))
    if (sp === 'ride') return { kind: 'tempo', sport: sp, title: 'Sweet Spot 3 × 10 min', minutes: m, intensity: 'Zone 3–4', why: 'Normale Bereitschaft: kontrollierter Reiz knapp unter der Schwelle.', steps: `- 15m Z2\n3x\n- 10m 88-94%\n- 5m Z1\n\n- ${Math.max(10, m - 60)}m Z2` }
    return { kind: 'tempo', sport: sp, title: 'Tempodauerlauf 3 × 8 min', minutes: m, intensity: 'Zone 3', why: 'Normale Bereitschaft: kontrollierter Tempo-Reiz.', steps: `- 15m Z2 HR\n3x\n- 8m Z3 HR\n- 2m Z1 HR\n\n- ${Math.max(5, m - 45)}m Z2 HR` }
  }
  const m = round5(base * 1.2)
  return { kind: 'endurance', sport: sp, title: sp === 'ride' ? 'Grundlagenfahrt' : 'Grundlagenlauf', minutes: m, intensity: 'Zone 2', why: recentHard ? 'Harte Einheit liegt kurz zurück – Grundlage baut weiter auf, ohne zu überladen.' : 'Grundlage ist der größte Hebel für deine Fitness (80 % locker).', steps: `- ${m}m Z2${hr}` }
}

/** Vorschlag auf das Tageslimit kürzen (utils/limits): kürzer heißt dann auch locker statt Intervalle */
export function capSuggestion(s: Suggestion, l: Pick<Limit, 'max' | 'maxMin' | 'why' | 'state'> | null): Suggestion {
  if (!l || !s.sport || s.kind === 'rest') return s
  if (l.state === 'over' || l.state === 'done') return { kind: 'rest', sport: null, title: 'Genug für heute', minutes: 0, intensity: 'Ruhe', why: l.state === 'done' ? 'Dein Tageslimit ist erreicht.' : 'Du bist schon über deinem Tageslimit.', steps: '', capped: true }
  if (s.minutes <= l.maxMin) return s
  if (l.max === 0) return { kind: 'rest', sport: null, title: 'Pause', minutes: 0, intensity: 'Ruhe', why: l.why, steps: '', capped: true }
  const m = l.maxMin
  return { ...s, kind: 'easy', title: s.sport === 'ride' ? 'Kurze lockere Fahrt' : 'Kurzer lockerer Lauf', minutes: m, intensity: 'Zone 1–2', why: l.why, steps: `- ${m}m Z2${s.sport === 'run' ? ' HR' : ''}`, capped: true }
}
