/** Lumos Figur: folgt dem Gesamtfitness-Rang in 12 Schritten, auch zurück (weniger Sport, mehr Gewicht) */
import { useToday } from '../lib/clock'
import { useEffect } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useIntervals, useStandings } from '../api/queries'
import { useExtras } from './extrasStore'
import { useUi } from './uiStore'

export const BODY_NAMES = ['Stubenhocker', 'Schrittzähler', 'Hobbyforscher', 'Puls-Profi', 'Knopfsprenger', 'Nahtplatzer', 'Muskeldoktor', 'Datentier', 'Fetzenheld', 'Kraftwerk', 'Datengigant', 'Ultra-Titan'] as const
export const BODY_MAX = BODY_NAMES.length - 1

interface LumoBodyState {
  /** höchste freigeschaltete Figur */
  stage: number
  /** Figur passend zum aktuellen Rang */
  now: number
  /** gewählte Figur (null = automatisch nach aktuellem Rang) */
  pick: number | null
  setStage: (n: number) => void
  setNow: (n: number) => void
  setPick: (n: number | null) => void
}

export const useLumoBodyStore = create<LumoBodyState>()(
  persist(
    (set) => ({
      stage: 0,
      now: 0,
      pick: null,
      setStage: (stage) => set({ stage }),
      setNow: (now) => set({ now }),
      setPick: (pick) => set({ pick }),
    }),
    { name: 'fh-lumo-body', version: 1 },
  ),
)

/** angezeigte Figur: gewählt oder passend zum aktuellen Rang (freigeschaltet bleibt freigeschaltet) */
export const useLumoBody = () => useLumoBodyStore((s) => Math.min(s.pick ?? s.now, s.stage))

/** einmal in der App: Figur aus Gesamtfitness-Rang ableiten, Aufstieg melden */
export function useLumoBodySync() {
  const today = useToday()
  const st = useStandings(today)
  const notify = useUi((s) => s.notify)
  const { data } = useIntervals()
  useEffect(() => {
    const tier = st?.fitness?.now?.league
    if (tier == null) return
    // Gewicht in 4 Wochen um mehr als 2 % gestiegen → eine Stufe runder
    const w = (data?.wellness ?? []).filter((x) => x.weight != null && x.weight > 0)
    const last = w.at(-1)
    const ref = last ? [...w].reverse().find((x) => x.date <= new Date(new Date(last.date).getTime() - 28 * 864e5).toISOString().slice(0, 10)) : undefined
    const heavier = last?.weight != null && ref?.weight != null && last.weight > ref.weight * 1.02
    const next = Math.max(0, Math.min(BODY_MAX, tier - (heavier ? 1 : 0)))
    const { stage, now, setStage, setNow } = useLumoBodyStore.getState()
    // krank oder verletzt: Die Figur wird in dieser Zeit nicht runder
    const kind = useExtras.getState().phase?.kind
    if (next < now && (kind === 'sick' || kind === 'injured')) return
    setNow(next)
    if (next > stage) {
      setStage(next)
      notify(`Neu freigeschaltet: Lumo als ${BODY_NAMES[next]}`)
    }
  }, [st, notify, data])
}
