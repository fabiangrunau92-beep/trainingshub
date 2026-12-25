import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { UpdateNotes } from '../utils/updateNotes'

export interface RemoteBundle {
  version: string
  url: string
  /** SHA-256 (hex) des Zips, Pflicht für den Updater */
  checksum: string
  date?: string
  size?: number
  /** null = Änderungsliste nicht erreichbar */
  notes: UpdateNotes | null
}

export type UpdateStatus = 'idle' | 'checking' | 'current' | 'available' | 'loading' | 'installing' | 'error'

interface UpdateState {
  open: boolean
  status: UpdateStatus
  remote: RemoteBundle | null
  percent: number
  error: string
  /** „Später“ gewählt: beim Start nicht noch einmal nach dieser Version fragen */
  later: string
  /** gerade installierte Version, um nach dem Neustart den Erfolg zu melden */
  pending: string
  set: (p: Partial<Omit<UpdateState, 'set'>>) => void
}

export const useUpdate = create<UpdateState>()(
  persist(
    (set) => ({ open: false, status: 'idle', remote: null, percent: 0, error: '', later: '', pending: '', set: (p) => set(p) }),
    { name: 'fh-update', version: 1, partialize: (s) => ({ later: s.later, pending: s.pending }) },
  ),
)
