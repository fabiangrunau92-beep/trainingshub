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
  GravelRide: 'Gravel',
  MountainBikeRide: 'Mountainbike',
  EBikeRide: 'E-Bike',
  TrackRide: 'Bahnrad',
  Run: 'Laufen',
  TrailRun: 'Trailrun',
  VirtualRun: 'Laufen (indoor)',
  Walk: 'Gehen',
  Hike: 'Wandern',
  Swim: 'Schwimmen',
  WeightTraining: 'Kraft',
  Workout: 'Workout',
  Stability: 'Stabi',
  Yoga: 'Yoga',
  Pilates: 'Pilates',
  Crossfit: 'Crossfit',
  Rowing: 'Rudern',
  VirtualRow: 'Rudern (indoor)',
  Elliptical: 'Crosstrainer',
  StairStepper: 'Treppensteiger',
  InlineSkate: 'Inlineskaten',
  AlpineSki: 'Ski alpin',
  NordicSki: 'Langlauf',
}
export const typeDe = (t: string) => TYPES[t] ?? (t || 'Aktivität')
