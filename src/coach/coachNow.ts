import { create } from 'zustand'
import type { DialogInput } from './dialog'

/** Ergebnis der Coach-Rechnung für heute, geschrieben nur von CoachSync (coach/useCoachEngine) */
export type CoachNow = Omit<DialogInput, 'chat' | 'planned'>
export const useCoachNow = create<{ now: CoachNow | null }>(() => ({ now: null }))
