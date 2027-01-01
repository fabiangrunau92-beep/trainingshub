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
  /** letzte gelungene Sicherung */
  last: number
  /** erster Fehlschlag seit der letzten gelungenen Sicherung, 0 = keiner */
  failed: number
  setOn: (v: boolean) => void
  setLast: (t: number) => void
  setFailed: (t: number) => void
}
/** So viele Tage gelang keine Sicherung; erst ab 3 Tagen, sonst null */
export function backupStale(b: { on: boolean; last: number; failed: number }, now: number): number | null {
  if (!b.on || !b.failed) return null
  const d = Math.floor((now - (b.last || b.failed)) / 86400000)
  return d >= 3 ? d : null
}
export const useBackup = create<BackupState>()(persist((set) => ({ on: true, last: 0, failed: 0, setOn: (on) => set({ on }), setLast: (last) => set({ last, failed: 0 }), setFailed: (t) => set((s) => ({ failed: s.failed || t })) }), { name: 'fh-backup', version: 1 }))
