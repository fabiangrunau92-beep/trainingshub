import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ChapterDef } from '../utils/chapters'

export type WidgetId =
  | 'hero'
  | 'advice'
  | 'today'
  | 'now'
  | 'values'
  | 'training'
  | 'weekstory'
  | 'verse'
  | 'blessing'
  | 'psalm'
  | 'gratitude'
  | 'stille'
  | 'sleepPlan'
  | 'league'
  | 'lumo'
  | 'leagues'
  | 'records'
  | 'readiness'
  | 'insights'
  | 'tip'
  | 'week'
  | 'energy'
  | 'points'
  | 'fitAge'
  | 'hrv'
  | 'rhr'
  | 'resp'
  | 'sleepDur'
  | 'sleepNeed'
  | 'weight'
  | 'steps'
  | 'floors'
  | 'kcal'
  | 'spo2'
  | 'form'
  | 'strainChart'
  | 'activities'
  | 'journal'
  | 'habits'
  | 'goal'
  | 'limits'
  | 'suggest'
  | 'window'
  | 'felt'
  | 'yearago'
  | 'ask'
  | 'sabbath'
  | 'review'
  | 'challenges'
  | 'phase'
  | 'commute'
  | 'gear'
  | 'feel'
  | 'field1'
  | 'field2'
  | 'field3'
  | 'field4'
  | 'acwr'
  | 'durability'
  | 'changes'
  | 'hc'
  | 'caffeine'
  | 'fact'
  | 'look'
  | 'clash'
  | 'find'

export type WidgetSize = 'half' | 'full'

export interface WidgetItem {
  id: WidgetId
  size: WidgetSize
}

export type HeroStyle = 'rings' | 'focus' | 'bars'
export type Accent = 'zone' | 'blue' | 'green' | 'violet' | 'mono'

export interface HomePrefs {
  heroStyle: HeroStyle
  accent: Accent
  aurora: boolean
  weekStrip: boolean
  checkin: boolean
  greeting: boolean
  compact: boolean
}

/** Themen der Startseite in ihrer Grundreihenfolge */
export const HOME_CHAPTERS: ChapterDef[] = [
  { id: 'now' },
  { id: 'help', title: 'Was hilft dir heute?' },
  { id: 'feel', title: 'Wie fühlst du dich?' },
  { id: 'body', title: 'Was sagen deine Messwerte?' },
  { id: 'night', title: 'Wie schläfst du?' },
  { id: 'done', title: 'Was hast du geschafft?' },
  { id: 'more', title: 'Gut zu wissen' },
]
const CHAPTER_WIDGETS: Record<string, WidgetId[]> = {
  now: ['hero', 'look', 'phase', 'sabbath', 'now', 'clash', 'today', 'lumo', 'limits', 'suggest', 'tip', 'readiness', 'goal', 'acwr', 'review'],
  help: ['advice', 'window', 'insights', 'caffeine', 'stille'],
  feel: ['felt', 'feel', 'journal', 'habits', 'gratitude'],
  body: ['values', 'energy', 'hrv', 'rhr', 'resp', 'spo2', 'hc', 'weight', 'fitAge', 'field1', 'field2', 'field3', 'field4'],
  night: ['sleepPlan', 'sleepDur', 'sleepNeed'],
  done: ['training', 'activities', 'week', 'weekstory', 'strainChart', 'kcal', 'steps', 'floors', 'commute', 'points', 'form', 'durability', 'changes', 'league', 'leagues', 'records', 'challenges', 'gear', 'yearago', 'find'],
  more: ['ask', 'fact', 'verse', 'blessing', 'psalm'],
}
const CH_OF = Object.fromEntries(Object.entries(CHAPTER_WIDGETS).flatMap(([c, l]) => l.map((id) => [id, c]))) as Record<WidgetId, string>
export const homeChapter = (id: string): string | undefined => CH_OF[id as WidgetId]

/** Startseite: das Wichtigste zuerst, danach ein Thema nach dem anderen. Phase und Ruhetag erscheinen nur, wenn sie zutreffen. */
export const DEFAULT_WIDGETS: WidgetItem[] = (['hero', 'look', 'phase', 'sabbath', 'now', 'clash', 'advice', 'window', 'felt', 'values', 'training', 'kcal', 'floors', 'yearago', 'find', 'fact'] as WidgetId[]).map((id) => ({ id, size: 'full' }))

/** Standardkacheln bis v12: beim Aufräumen entfernt, selbst hinzugefügte bleiben erhalten */
export const OLD_DEFAULTS: WidgetId[] = ['hero', 'today', 'lumo', 'advice', 'phase', 'readiness', 'review', 'sabbath', 'limits', 'suggest', 'insights', 'tip', 'energy', 'points', 'week', 'weekstory', 'hrv', 'rhr', 'sleepDur', 'fitAge', 'activities', 'stille', 'gratitude']

export const DEFAULT_PREFS: HomePrefs = {
  heroStyle: 'rings',
  accent: 'zone',
  aurora: true,
  weekStrip: true,
  checkin: true,
  greeting: true,
  compact: false,
}

interface HomeState {
  widgets: WidgetItem[]
  prefs: HomePrefs
  setWidgets: (w: WidgetItem[]) => void
  add: (id: WidgetId, size: WidgetSize) => void
  remove: (id: WidgetId) => void
  move: (id: WidgetId, dir: -1 | 1) => void
  setPref: <K extends keyof HomePrefs>(k: K, v: HomePrefs[K]) => void
  reset: () => void
}

export const useHome = create<HomeState>()(
  persist(
    (set) => ({
      widgets: DEFAULT_WIDGETS,
      prefs: DEFAULT_PREFS,
      setWidgets: (widgets) => set({ widgets }),
      add: (id, size) => set((s) => (s.widgets.some((w) => w.id === id) ? s : { widgets: [...s.widgets, { id, size }] })),
      remove: (id) => set((s) => ({ widgets: s.widgets.filter((w) => w.id !== id) })),
      move: (id, dir) =>
        set((s) => {
          const i = s.widgets.findIndex((w) => w.id === id)
          const j = i + dir
          if (i < 0 || j < 0 || j >= s.widgets.length) return s
          const w = [...s.widgets]
          ;[w[i], w[j]] = [w[j], w[i]]
          return { widgets: w }
        }),
      setPref: (k, v) => set((s) => ({ prefs: { ...s.prefs, [k]: v } })),
      reset: () => set({ widgets: DEFAULT_WIDGETS, prefs: DEFAULT_PREFS }),
    }),
    {
      name: 'fh-home',
      version: 20,
      // v2: Trainingsbereitschaft + Hinweise nach den Ringen einfügen
      migrate: (p, v) => {
        const st = p as { widgets?: WidgetItem[] }
        if (v < 2 && st?.widgets) {
          const w = st.widgets.filter((x) => x.id !== 'readiness' && x.id !== 'insights')
          const at = Math.max(0, w.findIndex((x) => x.id === 'hero') + 1)
          w.splice(at, 0, { id: 'readiness', size: 'full' }, { id: 'insights', size: 'full' })
          st.widgets = w
        }
        if (v < 3 && st?.widgets && !st.widgets.some((x) => x.id === 'verse')) {
          const at = Math.max(0, st.widgets.findIndex((x) => x.id === 'insights') + 1)
          st.widgets.splice(at, 0, { id: 'verse', size: 'full' })
        }
        if (v < 4 && st?.widgets && !st.widgets.some((x) => x.id === 'stille')) {
          const at = Math.max(0, st.widgets.findIndex((x) => x.id === 'verse') + 1)
          st.widgets.splice(at, 0, { id: 'stille', size: 'half' }, { id: 'gratitude', size: 'half' })
        }
        if (st?.widgets) st.widgets = st.widgets.filter((x) => (x.id as string) !== 'church')
        if (v < 6 && st?.widgets && !st.widgets.some((x) => x.id === 'lumo')) {
          const at = Math.max(0, st.widgets.findIndex((x) => x.id === 'hero') + 1)
          st.widgets.splice(at, 0, { id: 'lumo', size: 'full' })
        }
        if (v < 7 && st?.widgets) {
          const at = Math.max(0, st.widgets.findIndex((x) => x.id === 'readiness') + 1)
          const add = (['review', 'sabbath', 'suggest'] as WidgetId[]).filter((id) => !st.widgets!.some((x) => x.id === id))
          st.widgets.splice(at, 0, ...add.reverse().map((id) => ({ id, size: 'full' as WidgetSize })))
        }
        if (v < 8 && st?.widgets && !st.widgets.some((x) => x.id === 'phase')) {
          const at = Math.max(0, st.widgets.findIndex((x) => x.id === 'lumo') + 1)
          st.widgets.splice(at, 0, { id: 'phase', size: 'full' })
        }
        // v9: alles quer in voller Breite, Verbessern-Karte nach Lumo, Vers-Kachel raus (Weisheit steckt in Lumos Tagessatz)
        if (v < 9 && st?.widgets) {
          st.widgets = st.widgets.filter((x) => x.id !== 'verse').map((x) => ({ ...x, size: 'full' as WidgetSize }))
          if (!st.widgets.some((x) => x.id === 'advice')) st.widgets.splice(Math.max(0, st.widgets.findIndex((x) => x.id === 'lumo') + 1), 0, { id: 'advice', size: 'full' })
        }
        // v10: keine Bibeltext-Kacheln mehr auf der Startseite (Gedanke steckt in Lumos Tagessatz)
        if (v < 10 && st?.widgets) st.widgets = st.widgets.filter((x) => !['verse', 'blessing', 'psalm'].includes(x.id))
        // v11: Heute-Leiste nach den Ringen, Wochengeschichte nach der Woche
        if (v < 11 && st?.widgets) {
          const ins = (id: WidgetId, after: WidgetId) => {
            if (st.widgets!.some((x) => x.id === id)) return
            const i = st.widgets!.findIndex((x) => x.id === after)
            st.widgets!.splice(i < 0 ? st.widgets!.length : i + 1, 0, { id, size: 'full' })
          }
          ins('today', 'hero')
          ins('weekstory', 'week')
        }
        // v12: Tageslimit statt Trainingsvorschlag (Vorschlag bleibt im Reiter Training und in der Kachelauswahl)
        if (v < 12 && st?.widgets && !st.widgets.some((x) => x.id === 'limits')) {
          const i = st.widgets.findIndex((x) => x.id === 'suggest')
          if (i >= 0) st.widgets[i] = { id: 'limits', size: 'full' }
          else st.widgets.splice(st.widgets.findIndex((x) => x.id === 'today') + 1, 0, { id: 'limits', size: 'full' })
        }
        // v13: aufgeräumte Startseite, eigene Zusatzkacheln wandern ans Ende
        if (v < 13 && st?.widgets) st.widgets = [...DEFAULT_WIDGETS, ...st.widgets.filter((x) => !OLD_DEFAULTS.includes(x.id) && !DEFAULT_WIDGETS.some((y) => y.id === x.id))]
        // v15: Etagen (Fabians Wahl) vor dem Training
        if (v < 15 && st?.widgets && !st.widgets.some((x) => x.id === 'floors')) {
          const i = st.widgets.findIndex((x) => x.id === 'training')
          st.widgets.splice(i < 0 ? st.widgets.length : i, 0, { id: 'floors', size: 'full' })
        }
        // v16: Kalorien-Kachel nach den Werten
        if (v < 16 && st?.widgets && !st.widgets.some((x) => x.id === 'kcal')) {
          const i = st.widgets.findIndex((x) => x.id === 'values')
          st.widgets.splice(i < 0 ? st.widgets.length : i + 1, 0, { id: 'kcal', size: 'full' })
        }
        // v17: Wissen des Tages nach „Verbessern“
        if (v < 17 && st?.widgets && !st.widgets.some((x) => x.id === 'fact')) {
          const i = st.widgets.findIndex((x) => x.id === 'advice')
          st.widgets.splice(i < 0 ? st.widgets.length : i + 1, 0, { id: 'fact', size: 'full' })
        }
        // v18: Gefühl gegen Daten, bestes Zeitfenster (ersetzt das Wetter-Fenster), heute vor einem Jahr
        if (v < 18 && st?.widgets) {
          st.widgets = st.widgets.filter((x) => (x.id as string) !== 'weather')
          for (const [id, after] of [['felt', 'now'], ['window', 'felt'], ['yearago', 'training']] as [WidgetId, WidgetId][]) {
            if (st.widgets.some((x) => x.id === id)) continue
            const i = st.widgets.findIndex((x) => x.id === after)
            st.widgets.splice(i < 0 ? st.widgets.length : i + 1, 0, { id, size: 'full' })
          }
        }
        // v19: nach Themen geordnet, jede Kachel bleibt erhalten
        if (v < 19 && st?.widgets) {
          const order = [...DEFAULT_WIDGETS.map((x) => x.id), ...Object.values(CHAPTER_WIDGETS).flat()]
          const ch = HOME_CHAPTERS.map((c) => c.id)
          const key = (x: WidgetItem) => ch.indexOf(homeChapter(x.id) ?? 'more') * 1000 + order.indexOf(x.id)
          st.widgets = [...st.widgets].sort((a, b) => key(a) - key(b))
        }
        // v20: seit dem letzten Blick, Widerspruch zweier Werte, Fundstück
        if (v < 20 && st?.widgets) {
          for (const [id, after] of [['look', 'hero'], ['clash', 'now'], ['find', 'yearago']] as [WidgetId, WidgetId][]) {
            if (st.widgets.some((x) => x.id === id)) continue
            const i = st.widgets.findIndex((x) => x.id === after)
            st.widgets.splice(i < 0 ? st.widgets.length : i + 1, 0, { id, size: 'full' })
          }
        }
        return st as never
      },
      merge: (p, c) => ({ ...c, ...(p as object), prefs: { ...DEFAULT_PREFS, ...((p as { prefs?: object })?.prefs ?? {}) } }),
    },
  ),
)
