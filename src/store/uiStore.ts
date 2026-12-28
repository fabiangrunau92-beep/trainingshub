import type { MetricId } from '../lib/metricDefs'
import { addDays, format, isToday, startOfDay } from 'date-fns'
import { create } from 'zustand'

export type InfoKey = 'sleep' | 'recovery' | 'strain' | 'hrv' | 'rhr' | 'resp' | 'sleepDur' | 'energy' | 'weight' | 'fitAge' | 'points' | 'spo2' | 'readiness' | 'vo2'

export type Period = 'day' | 'week' | 'month'

export type TabId = 'overview' | 'sleep' | 'recovery' | 'strain' | 'age' | 'report' | 'feel'
export const TAB_ORDER: TabId[] = ['overview', 'sleep', 'recovery', 'strain', 'age', 'report', 'feel']

const dayKey = (d = new Date()) => format(d, 'yyyy-MM-dd')

export const todayStart = () => startOfDay(new Date())

interface UiState {
  tab: TabId
  /** Animationsrichtung beim Tabwechsel: 1 = nach rechts */
  tabDir: number
  date: Date
  /** heutiger Kalendertag, wechselt über rollDay auch in der offenen App */
  day: string
  notice: string | null
  journalOpen: boolean
  workoutId: string | null
  info: InfoKey | null
  period: Period
  setPeriod: (p: Period) => void
  analysis: MetricId | null
  openAnalysis: (m: MetricId | null) => void
  settingsOpen: boolean
  homeEditOpen: boolean
  setSettingsOpen: (o: boolean) => void
  setHomeEditOpen: (o: boolean) => void
  openInfo: (k: InfoKey | null) => void
  /** Erklärung direkt (aus der Analyse heraus), ohne Umleitung zur Analyse */
  infoDirect: boolean
  openInfoDirect: (k: InfoKey) => void
  setDate: (d: Date) => void
  setJournalOpen: (open: boolean) => void
  openWorkout: (id: string | null) => void
  setTab: (tab: TabId) => void
  notify: (msg: string) => void
  shiftDate: (days: number) => void
  resetDate: () => void
  /** neuer Kalendertag? Dann „heute“ mitnehmen; ein selbst gewählter früherer Tag bleibt stehen */
  rollDay: () => void
}

/** Start-Reiter aus den Einstellungen (persistiert in fh-settings) */
function startTab(): TabId {
  try {
    const t = JSON.parse(localStorage.getItem('fh-settings') ?? '{}')?.state?.startTab
    return TAB_ORDER.includes(t) ? t : 'overview'
  } catch {
    return 'overview'
  }
}

export const useUi = create<UiState>((set) => ({
  tab: startTab(),
  tabDir: 0,
  date: startOfDay(new Date()),
  day: dayKey(),
  notice: null,
  journalOpen: false,
  workoutId: null,
  info: null,
  period: 'day',
  setPeriod: (period) => set({ period }),
  analysis: null,
  openAnalysis: (analysis) => set({ analysis, info: null }),
  settingsOpen: false,
  homeEditOpen: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setHomeEditOpen: (homeEditOpen) => set({ homeEditOpen }),
  openInfo: (info) => set({ info, infoDirect: false }),
  infoDirect: false,
  openInfoDirect: (info) => set({ info, infoDirect: true, analysis: null }),
  setDate: (d) => set({ date: startOfDay(d) > startOfDay(new Date()) ? startOfDay(new Date()) : startOfDay(d) }),
  setJournalOpen: (journalOpen) => set({ journalOpen }),
  openWorkout: (workoutId) => set({ workoutId }),
  setTab: (tab) => set((s) => ({ tab, tabDir: Math.sign(TAB_ORDER.indexOf(tab) - TAB_ORDER.indexOf(s.tab)) })),
  notify: (msg) => {
    set({ notice: msg })
    setTimeout(() => set((s) => (s.notice === msg ? { notice: null } : s)), 2200)
  },
  // nie in die Zukunft blättern
  shiftDate: (days) =>
    set((s) => {
      const next = addDays(s.date, days)
      return next > startOfDay(new Date()) ? s : { date: next }
    }),
  resetDate: () => set({ date: startOfDay(new Date()) }),
  rollDay: () =>
    set((s) => {
      const day = dayKey()
      if (day === s.day) return s
      return dayKey(s.date) === s.day ? { day, date: startOfDay(new Date()) } : { day }
    }),
}))

export const isTodaySelected = (d: Date) => isToday(d)
