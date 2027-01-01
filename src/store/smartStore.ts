import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type FieldMetric =
  | 'hrv' | 'rhr' | 'recovery' | 'sleepH' | 'sleepScore' | 'strain' | 'load' | 'steps' | 'floors' | 'weight' | 'ctl' | 'atl' | 'tsb'
  | 'stress' | 'mood' | 'fatigue' | 'soreness' | 'motivation' | 'spO2' | 'respiration' | 'vo2max' | 'bodyFat' | 'kcalConsumed'
  | 'systolic' | 'avgSleepingHR' | 'acwr' | 'kmWeek' | 'hoursWeek' | 'eftp' | 'rampRate'

interface Lab {
  id: string
  date: string
  name: string
  value: number
  unit: string
}
interface Vaccine {
  id: string
  name: string
  date: string
  /** Auffrischung nach Jahren */
  every?: number
}

interface SmartState {
  /** Koffein-Einnahmen (ms, mg), nur letzte 36 h */
  caffeine: { t: number; mg: number }[]
  /** ältere Einnahmen [ms, mg], nur aufbewahrt */
  caffeineLog: [number, number][]
  addCoffee: (mg?: number) => void
  undoCoffee: () => void
  /** frei belegbare Datenfelder field1–4 */
  fields: Record<string, FieldMetric>
  setField: (slot: string, m: FieldMetric) => void
  /** eigene Lebensdauer je Ausrüstung (km) */
  gearLife: Record<string, number>
  setGearLife: (id: string, km: number) => void
  labs: Lab[]
  addLabs: (l: Omit<Lab, 'id'>[]) => void
  removeLab: (id: string) => void
  vaccines: Vaccine[]
  addVaccine: (v: Omit<Vaccine, 'id'>) => void
  removeVaccine: (id: string) => void
}

const id = () => Math.random().toString(36).slice(2, 10)

export const useSmart = create<SmartState>()(
  persist(
    (set) => ({
      caffeine: [],
      caffeineLog: [],
      addCoffee: (mg = 80) => set((s) => {
        const now = Date.now(), old = (d: { t: number }) => now - d.t >= 36 * 3600000
        return { caffeine: [...s.caffeine.filter((d) => !old(d)), { t: now, mg }], caffeineLog: [...s.caffeineLog, ...s.caffeine.filter(old).map((d): [number, number] => [d.t, d.mg])] }
      }),
      undoCoffee: () => set((s) => ({ caffeine: s.caffeine.slice(0, -1) })),
      fields: { field1: 'hrv', field2: 'stress', field3: 'kmWeek', field4: 'acwr' },
      setField: (slot, m) => set((s) => ({ fields: { ...s.fields, [slot]: m } })),
      gearLife: {},
      setGearLife: (gid, km) => set((s) => ({ gearLife: { ...s.gearLife, [gid]: km } })),
      labs: [],
      addLabs: (l) => set((s) => ({ labs: [...s.labs, ...l.map((x) => ({ ...x, id: id() }))].sort((a, b) => b.date.localeCompare(a.date)) })),
      removeLab: (lid) => set((s) => ({ labs: s.labs.filter((x) => x.id !== lid) })),
      vaccines: [],
      addVaccine: (v) => set((s) => ({ vaccines: [...s.vaccines, { ...v, id: id() }].sort((a, b) => b.date.localeCompare(a.date)) })),
      removeVaccine: (vid) => set((s) => ({ vaccines: s.vaccines.filter((x) => x.id !== vid) })),
    }),
    { name: 'fh-smart', version: 1 },
  ),
)
