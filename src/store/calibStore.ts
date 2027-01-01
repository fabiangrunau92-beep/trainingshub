import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { setRecoveryWeights } from '../utils/biometricsEngine'
import { BASE_WEIGHTS, type Calibration } from '../utils/calibrate'

interface CalibState extends Calibration {
  at: number
  /** erhöht sich, wenn sich die Gewichtung ändert → Tageswerte neu rechnen */
  ver: number
  save: (c: Calibration, at: number) => void
}

export const useCalib = create<CalibState>()(
  persist(
    (set, get) => ({
      n: 0,
      weights: BASE_WEIGHTS,
      applied: false,
      spreadBase: null,
      spreadMine: null,
      r: {},
      at: 0,
      ver: 0,
      save: (c, at) => {
        const prev = get()
        const changed = c.applied !== prev.applied || (['hrv', 'rhr', 'sleep'] as const).some((k) => c.weights[k] !== prev.weights[k])
        setRecoveryWeights(c.applied ? c.weights : null)
        set({ ...c, at, ver: changed ? prev.ver + 1 : prev.ver })
      },
    }),
    // v2: strengere Prüfung auf Zufall, bisher Gelerntes gleich neu rechnen
    { name: 'fh-calib', version: 2, migrate: (s, v) => (v < 2 ? { ...(s as CalibState), applied: false, weights: BASE_WEIGHTS, at: 0 } : (s as CalibState)), partialize: ({ save: _s, ...rest }) => rest },
  ),
)

// gespeicherte Gewichtung sofort beim Start anwenden (vor dem ersten Tagesrechner-Aufruf)
const st = useCalib.getState()
if (st.applied) setRecoveryWeights(st.weights)
