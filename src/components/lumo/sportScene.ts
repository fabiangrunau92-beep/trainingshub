/** Sportart aus Intervals zur passenden Haltung von Lumo (Szenen in poses.ts) */
const BY_SPORT: [RegExp, string][] = [
  [/^VirtualRide$/, 'indoor'],
  [/Ride|Handcycle|Velomobile/, 'bike'],
  [/^VirtualRun$/, 'treadmill'],
  [/Run/, 'track'],
  [/Walk|Hike/, 'walk'],
  [/Swim/, 'pool'],
  [/Ski|Snow/, 'ski'],
  [/Yoga|Pilates/, 'yoga'],
  [/Weight|Strength|Workout|Crossfit|Rowing|Elliptical/, 'gym'],
]
export const sceneOf = (type?: string | null, indoor = false) => {
  const s = type ? BY_SPORT.find(([r]) => r.test(type))?.[1] : undefined
  return indoor && s === 'bike' ? 'indoor' : indoor && s === 'track' ? 'treadmill' : s
}
