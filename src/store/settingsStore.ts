import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { FontId, ThemePref } from '../theme/themes'

interface SettingsState {
  apiKey: string
  athleteId: string
  setApiKey: (k: string) => void
  /** eigene Angaben, falls Intervals.icu sie nicht liefert */
  manual: { name?: string; birthYear?: number; heightCm?: number; sex?: 'M' | 'F'; weight?: number; bodyFat?: number; stepGoal?: number; sleepGoalH?: number; bikeKg?: number; maxHr?: number; lthr?: number; restHr?: number; ftp?: number; thresholdPace?: string; caffeineCut?: string; chronotype?: 'early' | 'mid' | 'late'; shiftWork?: boolean; waterGoalL?: number; kcalGoal?: number; proteinGoalG?: number; weightGoal?: number; vo2maxLab?: number; injuries?: string; commuteKm?: number }
  setManual: (m: SettingsState['manual']) => void
  haptics: boolean
  reduceMotion: boolean
  verses: boolean
  /** Wissenskarten: Studien und Grundwissen */
  facts: boolean
  /** illustrierte Seitenköpfe */
  heroes: boolean
  /** Maskottchen anzeigen */
  lumo: boolean
  setFlag: (k: 'haptics' | 'reduceMotion' | 'verses' | 'facts' | 'heroes' | 'lumo', v: boolean) => void
  /** Name des Maskottchens */
  lumoName: string
  /** Schriftgröße der ganzen App */
  textScale: 1 | 1.08 | 1.16
  /** Reiter beim Start */
  startTab: 'overview' | 'sleep' | 'recovery' | 'strain' | 'age' | 'coach'
  setPref: <K extends 'lumoName' | 'textScale' | 'startTab'>(k: K, v: SettingsState[K]) => void
  /** Design der Kacheln */
  theme: ThemePref
  /** Design des Hintergrunds samt Kopf- und Fußleiste; 'same' = wie die Kacheln */
  bg: ThemePref | 'same'
  setBg: (t: ThemePref | 'same') => void
  /** Schrift; 'same' = passend zu den Kacheln */
  font: FontId | 'same'
  setFont: (f: FontId | 'same') => void
  setTheme: (t: ThemePref) => void
  /** Weckzeit je Wochentag (0 = So … 6 = Sa), 'HH:MM'; leer = frei/ausschlafen */
  wake: string[]
  setWake: (day: number, t: string) => void
  setWakeAll: (w: string[], usual: string) => void
  /** gewählte Aufstehzeit; bleibt erhalten, auch wenn alle Tage frei sind */
  wakeUsual: string
  /** Inhalt je Startbildschirm-Widget-Platz (s1, s2, m1, m2, l1) */
  widgetKinds: Record<string, string>
  setWidgetKind: (slot: string, kind: string) => void
}

/** Key aus alter v2-App übernehmen (localStorage 'th2-key', JSON-String) */
function legacyKey(): string {
  try {
    const v = localStorage.getItem('th2-key')
    const k = v ? JSON.parse(v) : ''
    return typeof k === 'string' ? k : ''
  } catch {
    return ''
  }
}

/** false = der API-Key liegt verschlüsselt im Gerät (native/secret.ts) und wird hier nicht mitgespeichert */
let keyInStore = true
export const setKeyInStore = (v: boolean) => void (keyInStore = v)
export const keyEncrypted = () => !keyInStore

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      apiKey: legacyKey(),
      athleteId: '0', // 0 = Besitzer des Keys
      setApiKey: (apiKey) => set({ apiKey: apiKey.trim() }),
      manual: {},
      setManual: (manual) => set({ manual }),
      haptics: true,
      reduceMotion: false,
      verses: true,
      facts: true,
      heroes: false,
      lumo: true,
      lumoName: 'Lumo',
      textScale: 1,
      startTab: 'overview',
      setPref: (k, v) => set({ [k]: v } as Partial<SettingsState>),
      theme: 'dark',
      bg: 'same',
      setBg: (bg) => set({ bg }),
      font: 'same',
      setFont: (font) => set({ font }),
      wake: ['', '06:00', '06:00', '06:00', '06:00', '06:00', ''],
      widgetKinds: {},
      setWidgetKind: (slot, kind) => set((s) => ({ widgetKinds: { ...s.widgetKinds, [slot]: kind } })),
      setWake: (day, t) => set((s) => ({ wake: s.wake.map((x, i) => (i === day ? t : x)) })),
      setWakeAll: (wake, wakeUsual) => set({ wake, wakeUsual }),
      wakeUsual: '',
      setTheme: (theme) => set({ theme }),
      setFlag: (k, v) => set({ [k]: v }),
    }),
    {
      name: 'fh-settings',
      version: 3,
      // v2: schlichter Seitenkopf statt Szenenbild (in Aussehen wieder einschaltbar)
      // v3: „Gefühl“ ist kein eigener Reiter mehr, der Coach fragt danach
      migrate: (p, v) => {
        const s = { ...(p as { startTab?: string }), ...(v < 2 ? { heroes: false } : {}) }
        if (s.startTab === 'feel') s.startTab = 'coach'
        if (s.startTab === 'report') s.startTab = 'age'
        return s as never
      },
      partialize: (s) => (keyInStore ? s : { ...s, apiKey: '' }),
      merge: (p, c) => ({ ...c, ...(p as object) }),
    },
  ),
)
