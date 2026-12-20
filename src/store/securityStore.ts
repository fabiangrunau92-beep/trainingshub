import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SecurityState {
  lock: boolean
  /** Inhalt im App-Wechsler ausblenden */
  privacy: boolean
  set: (p: Partial<Pick<SecurityState, 'lock' | 'privacy'>>) => void
}

export const useSecurity = create<SecurityState>()(persist((set) => ({ lock: false, privacy: false, set: (p) => set(p) }), { name: 'fh-security', version: 1 }))

interface BackupState {
  on: boolean
  last: number
  setOn: (v: boolean) => void
  setLast: (t: number) => void
}
export const useBackup = create<BackupState>()(persist((set) => ({ on: true, last: 0, setOn: (on) => set({ on }), setLast: (last) => set({ last }) }), { name: 'fh-backup', version: 1 }))
