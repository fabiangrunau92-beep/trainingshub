/**
 * Gewicht einordnen (nur Erwachsene):
 * - BMI-Bereiche: WHO; NICE NG246 (2025); S3-Leitlinie Adipositas, AWMF 050-001 (2024), Tab. 1
 * - Bauchumfang unter der halben Körpergröße: NICE NG246, gilt auch bei viel Muskelmasse, nur bis BMI 35
 * - erste Etappe 5 % weniger: S3-Leitlinie 2024 (ab 5 % klinisch bedeutsam)
 * - Tempo 0,7 % je Woche: Garthe 2011 (24 Leistungssportler mit Krafttraining, 0,7 % gegen 1,4 %)
 * Fehlt die Größe, gibt es keine Einordnung.
 */
export type WeightZone = 'under' | 'normal' | 'over' | 'obese1' | 'obese2' | 'obese3'

export const ZONE_LABEL: Record<WeightZone, string> = {
  under: 'Untergewicht',
  normal: 'Normalgewicht',
  over: 'Übergewicht',
  obese1: 'Adipositas Grad 1',
  obese2: 'Adipositas Grad 2',
  obese3: 'Adipositas Grad 3',
}

export interface WeightClass {
  /** eine Stelle, abgerundet: 24,99 darf nicht als 25,0 dastehen */
  bmi: number
  zone: WeightZone
  /** kleinstes und größtes Gewicht im Normalbereich, auf 0,1 kg */
  min: number
  max: number
  /** kg über (+) oder unter (−) dem Normalbereich, 0 = darin */
  off: number
  /** erste Etappe (5 %), nur wenn der Weg zum Normalbereich weiter ist */
  step: number | null
  /** höchstes Tempo in kg je Woche und die Wochen, die es damit mindestens dauert */
  perWeek: number | null
  weeks: number | null
  /** halbe Körpergröße in cm */
  waistMax: number
}

export const RATE = 0.007
const down = (v: number) => Math.floor(v * 10 + 1e-6) / 10
const up = (v: number) => Math.ceil(v * 10 - 1e-6) / 10
const r1 = (v: number) => Math.round(v * 10) / 10

export function weightClass(kg: number | null | undefined, heightCm: number | null | undefined, age: number | null | undefined): WeightClass | null {
  if (!kg || !heightCm || heightCm < 130 || heightCm > 230 || (age != null && age < 18)) return null
  const m2 = (heightCm / 100) ** 2
  const raw = kg / m2
  const zone: WeightZone = raw < 18.5 ? 'under' : raw < 25 ? 'normal' : raw < 30 ? 'over' : raw < 35 ? 'obese1' : raw < 40 ? 'obese2' : 'obese3'
  const min = up(18.5 * m2)
  // größtes Gewicht mit BMI unter 25
  let max = down(25 * m2)
  if (max / m2 >= 25) max = r1(max - 0.1)
  // knapp daneben ist mindestens 0,1 kg, sonst hieße es „Im Normalbereich“
  const off = zone === 'under' ? Math.min(-0.1, r1(kg - min)) : zone === 'normal' ? 0 : Math.max(0.1, r1(kg - max))
  const step = off > kg * 0.05 ? r1(kg * 0.05) : null
  return { bmi: down(raw), zone, min, max, off, step, perWeek: off > 0 ? r1(kg * RATE) : null, weeks: off > 0 ? Math.ceil(off / (kg * RATE)) : null, waistMax: heightCm / 2 }
}
