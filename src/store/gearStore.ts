import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Kit } from '../utils/stabi'

export type GearKind = 'bike' | 'trainer' | 'shoe'
export const GEAR_KIND: Record<GearKind, string> = { bike: 'Rad', trainer: 'Rolle', shoe: 'Laufschuhe' }
export const KITS: { k: Kit; t: string; hint: string }[] = [
  { k: 'cushion', t: 'Balance-Kissen', hint: 'Einbeinstand auf dem Kissen' },
  { k: 'band', t: 'Bänder', hint: 'Beinheben, Kniebeuge, Rudern und Schulter mit Band' },
  { k: 'blocks', t: 'Yoga-Klötze', hint: 'Brücke, Fersen heben und Becken heben mit Klotz' },
]
export interface OwnGear { id: string; kind: GearKind; name: string }

interface GearState {
  /** Hilfsmittel für die Übungen */
  kits: Kit[]
  toggleKit: (k: Kit) => void
  /** selbst eingetragen; Räder und Schuhe mit Kilometern kommen aus Intervals */
  own: OwnGear[]
  addOwn: (kind: GearKind, name: string) => void
  removeOwn: (id: string) => void
}

export const useGearStore = create<GearState>()(
  persist(
    (set) => ({
      kits: [],
      toggleKit: (k) => set((s) => ({ kits: s.kits.includes(k) ? s.kits.filter((x) => x !== k) : [...s.kits, k] })),
      own: [],
      addOwn: (kind, name) => set((s) => ({ own: [...s.own, { id: `${Date.now()}`, kind, name }] })),
      removeOwn: (id) => set((s) => ({ own: s.own.filter((g) => g.id !== id) })),
    }),
    { name: 'fh-gear', version: 1 },
  ),
)
