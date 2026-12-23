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
        const changed = c.applied !== prev.applied || (['hrv', 'rhr', 'sleep'] as const).some((k) => Math.abs(c.weights[k] - prev.weights[k]) > 0.005)
        setRecoveryWeights(c.applied ? c.weights : null)
        set({ ...c, at, ver: changed ? prev.ver + 1 : prev.ver })
      },
    }),
    { name: 'fh-calib', version: 1, partialize: ({ save: _s, ...rest }) => rest },
  ),
)

// gespeicherte Gewichtung sofort beim Start anwenden (vor dem ersten Tagesrechner-Aufruf)
const st = useCalib.getState()
if (st.applied) setRecoveryWeights(st.weights)
