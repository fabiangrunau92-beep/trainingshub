export const de1 = (v: number) => v.toFixed(1).replace('.', ',')

export function hm(secs: number | null | undefined): string {
  if (secs == null || !(secs > 0)) return '–'
  const m = Math.round(secs / 60)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

export const hoursDe = (h: number) => {
  const m = Math.round(h * 60)
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

const TYPES: Record<string, string> = {
  Ride: 'Rad',
  VirtualRide: 'Rad (indoor)',
  Run: 'Laufen',
  VirtualRun: 'Laufen (indoor)',
  Walk: 'Gehen',
  Hike: 'Wandern',
  Swim: 'Schwimmen',
  WeightTraining: 'Kraft',
  Workout: 'Workout',
  Yoga: 'Yoga',
}
export const typeDe = (t: string) => TYPES[t] ?? (t || 'Aktivität')
