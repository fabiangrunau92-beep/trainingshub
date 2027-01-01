import type { MetricId } from '../lib/metricDefs'
import { addDays, isToday, startOfDay } from 'date-fns'
import { create } from 'zustand'

export type InfoKey = 'sleep' | 'recovery' | 'strain' | 'hrv' | 'rhr' | 'resp' | 'sleepDur' | 'energy' | 'weight' | 'fitAge' | 'points' | 'spo2' | 'readiness' | 'vo2'

/** Themen mit eigener Seite, die mehr als einen Messwert umfassen (components/TopicSheet) */
export const TOPICS = ['kcal', 'train', 'run', 'ride', 'strength', 'zones', 'pace', 'power', 'bed', 'duty', 'stress', 'limit', 'feel'] as const
export type Topic = (typeof TOPICS)[number]

export type Period = 'day' | 'week' | 'month'

export type TabId = 'overview' | 'coach' | 'sleep' | 'recovery' | 'strain' | 'age' | 'report'
export const TAB_ORDER: TabId[] = ['overview', 'coach', 'sleep', 'recovery', 'strain', 'age', 'report']

/** Ziele beim Coach: Gespräch als ganze Seite, alles andere im Reiter */
export type CoachView = 'today' | 'week' | 'chat' | 'learned'

export const todayStart = () => startOfDay(new Date())

interface UiState {
  tab: TabId
  /** Animationsrichtung beim Tabwechsel: 1 = nach rechts */
  tabDir: number
  date: Date
  notice: string | null
  workoutId: string | null
  info: InfoKey | null
  period: Period
  setPeriod: (p: Period) => void
  analysis: MetricId | null
  openAnalysis: (m: MetricId | null) => void
  topic: Topic | null
  openTopic: (t: Topic | null) => void
  settingsOpen: boolean
  /** Gespräch mit dem Coach offen */
  coach: boolean
  openCoach: (v: CoachView | null) => void
  /** Unterreiter im Coach */
  coachSub: 'now' | 'me'
  setCoachSub: (v: 'now' | 'me') => void
  /** zur Frage „Wie fühlst du dich?“ im Reiter Coach */
  openFeel: () => void
  homeEditOpen: boolean
  setSettingsOpen: (o: boolean) => void
  setHomeEditOpen: (o: boolean) => void
  openInfo: (k: InfoKey | null) => void
  /** Erklärung direkt (aus der Analyse heraus), ohne Umleitung zur Analyse */
  infoDirect: boolean
  openInfoDirect: (k: InfoKey) => void
  setDate: (d: Date) => void
  openWorkout: (id: string | null) => void
  setTab: (tab: TabId) => void
  notify: (msg: string) => void
  shiftDate: (days: number) => void
  resetDate: () => void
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

const go = (s: { tab: TabId }, tab: TabId) => ({ tab, tabDir: Math.sign(TAB_ORDER.indexOf(tab) - TAB_ORDER.indexOf(s.tab)) })

let noticeTimer: ReturnType<typeof setTimeout> | undefined
export const useUi = create<UiState>((set) => ({
  tab: startTab(),
  tabDir: 0,
  date: startOfDay(new Date()),
  notice: null,
  workoutId: null,
  info: null,
  period: 'day',
  setPeriod: (period) => set({ period }),
  analysis: null,
  openAnalysis: (analysis) => set(analysis ? { analysis, info: null, topic: null } : { analysis }),
  topic: null,
  openTopic: (topic) => set(topic ? { topic, info: null, analysis: null } : { topic }),
  settingsOpen: false,
  coach: false,
  openCoach: (v) => set((s) => (v == null ? { coach: false } : v === 'chat' ? { coach: true } : { coach: false, coachSub: v === 'learned' ? 'me' : 'now', ...go(s, 'coach') })),
  coachSub: 'now',
  setCoachSub: (coachSub) => set({ coachSub }),
  openFeel: () => {
    set((s) => ({ coach: false, coachSub: 'now', ...go(s, 'coach') }))
    setTimeout(() => document.querySelector('[data-plan] [data-feel]')?.scrollIntoView({ block: 'center' }), 450)
  },
  homeEditOpen: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setHomeEditOpen: (homeEditOpen) => set({ homeEditOpen }),
  openInfo: (info) => set(info ? { info, infoDirect: false, topic: null } : { info, infoDirect: false }),
  infoDirect: false,
  openInfoDirect: (info) => set({ info, infoDirect: true, analysis: null, topic: null }),
  setDate: (d) => set({ date: startOfDay(d) > startOfDay(new Date()) ? startOfDay(new Date()) : startOfDay(d) }),
  openWorkout: (workoutId) => set({ workoutId }),
  setTab: (tab) => set((s) => go(s, tab)),
  notify: (msg) => {
    set({ notice: msg })
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => set({ notice: null }), Math.max(2200, msg.length * 70))
  },
  // nie in die Zukunft blättern
  shiftDate: (days) =>
    set((s) => {
      const next = addDays(s.date, days)
      return next > startOfDay(new Date()) ? s : { date: next }
    }),
  resetDate: () => set({ date: startOfDay(new Date()) }),
}))

export const isTodaySelected = (d: Date) => isToday(d)
