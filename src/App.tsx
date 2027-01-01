import { startClock, useToday } from './lib/clock'
import { Tour } from './coach/Tour'
import { CoachPage } from './coach/CoachPage'
import { CoachSync } from './coach/useCoachEngine'
import { useWidgetSync } from './widgets/sync'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { errorText, IntervalsError, isoDay } from './api/intervals'
import { useIntervals } from './api/queries'
import { prewarm } from './api/dayCache'
import { ApiKeyCard } from './components/ApiKeyCard'
import { BottomNav } from './components/BottomNav'
import { Header } from './components/Header'
import { HomeEditor } from './components/HomeEditor'
import { AnalysisSheet } from './components/Period'
import { TopicSheet } from './components/TopicSheet'
import { InfoSheet } from './components/InfoSheet'
import { SettingsPage } from './components/Settings'
import { MorningBrief } from './components/extras/MorningBrief'
import { NotifyScheduler } from './components/extras/NotifyScheduler'
import { StabPage } from './components/extras/StabPage'
import { AppLock } from './components/extras/AppLock'
import { refreshHealth, useHealthAutoSync } from './native/healthSync'
import { usePulseShare } from './native/pulseShare'
import { useAutoRefresh } from './native/autoRefresh'
import { useShiftSync } from './native/shiftSync'
import { useCalibration } from './native/calibSync'
import { useVo2Sync } from './native/vo2Sync'
import { useLumoBodySync } from './store/lumoStore'
import { useRestPhonePause } from './components/extras/RestDay'
import { LumoSplash } from './components/lumo/LumoSplash'
import { initNative } from './native/native'
import { useActSync } from './api/actArchive'
import { keepForever } from './lib/archive'
import { startHealthArchive } from './lib/healthArchive'
import { autoBackup } from './native/backup'
import { backupStale, useBackup } from './store/securityStore'
import { useHome } from './store/homeStore'
import { WeekStrip } from './components/WeekStrip'
import { tick } from './lib/haptics'
import { initUpdater } from './lib/updater'
import { UpdateSheet } from './components/UpdateSheet'
import { WorkoutSheet } from './components/WorkoutSheet'
import { PullToRefresh } from './components/PullToRefresh'
import { useSettings } from './store/settingsStore'
import { TAB_ORDER, useUi, type TabId } from './store/uiStore'
import { Overview } from './tabs/Overview'
import { Fitness } from './tabs/Fitness'
import { Recovery } from './tabs/Recovery'
import { Sleep } from './tabs/Sleep'
import { Report } from './tabs/Report'
import { Strain } from './tabs/Strain'
import { Coach } from './tabs/Coach'
import { LookSync } from './store/lookStore'
import { PageHero, type HeroId } from './components/PageHero'
import { colors, easeOutExpo } from './theme/tokens'

// memo: beim Reiterwechsel werden versteckte Seiten nicht neu gerendert
const SCREENS: Record<TabId, React.MemoExoticComponent<() => React.JSX.Element>> = {
  overview: memo(() => <Overview />),
  sleep: memo(() => <Sleep />),
  recovery: memo(() => <Recovery />),
  strain: memo(() => <Strain />),
  age: memo(() => <Fitness />),
  report: memo(() => <Report />),
  coach: memo(() => <Coach />),
}
const Hero = memo(PageHero)

const INTRO: Partial<Record<TabId, [string, string]>> = {
  sleep: ['Schlaf', 'Wie gut du schläfst, dein Schlafkonto und wann du heute ins Bett solltest.'],
  recovery: ['Erholung', 'Dein Erholungswert, geschätzt aus HRV, Ruhepuls und Schlaf.'],
  strain: ['Training', 'Belastung im Überblick, dazu Laufen und Radfahren mit Prognosen.'],
  age: ['Fitness', 'Ränge, Bestleistungen und dein Fitness-Alter.'],
  report: ['Bericht', 'Deine letzten 30 Tage, verglichen mit den 30 Tagen davor.'],
  coach: ['Coach', 'Deine Einschätzung, deine Woche und alles, was ich über dich weiß.'],
}

/** Licht hinter dem Seitenkopf in der Farbe des offenen Reiters */
const TAB_LIGHT: Record<TabId, string> = { overview: colors.strain, sleep: colors.indigo, recovery: colors.recGreen, strain: colors.strain, age: colors.strain2, report: colors.violet, coach: colors.glow }

/** Geräuschwort im Comic-Design */
const BANG: Partial<Record<TabId, string>> = { sleep: 'Zzzz!', recovery: 'Ahhh!', strain: 'Wumm!', age: 'Zack!', report: 'Tadaa!', coach: 'Los!' }

export default function App() {
  useEffect(startClock, [])
  useWidgetSync()
  useHealthAutoSync()
  useAutoRefresh()
  usePulseShare()
  useShiftSync()
  useCalibration()
  useVo2Sync()
  useActSync(useIntervals().data?.activities)
  useLumoBodySync()
  useRestPhonePause()
  const tab = useUi((s) => s.tab)
  const setTab = useUi((s) => s.setTab)
  // Wischgeste links/rechts = Tab wechseln (nicht in Wochenleiste, Diagrammen, Sheets)
  const touch = useRef<{ x: number; y: number; t: number } | null>(null)
  const tabDir = useUi((s) => s.tabDir)
  const showWeek = useHome((s) => s.prefs.weekStrip)
  const reduceMotion = useSettings((s) => s.reduceMotion)
  useEffect(() => {
    document.documentElement.toggleAttribute('data-calm', reduceMotion)
  }, [reduceMotion])
  const heroes = useSettings((s) => s.heroes)
  const textScale = useSettings((s) => s.textScale)
  useEffect(() => {
    ;(document.getElementById('root') as HTMLElement & { style: { zoom: string } }).style.zoom = String(textScale)
  }, [textScale])
  const onTouchStart = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement
    touch.current = el.closest('[data-noswipe],.recharts-wrapper,input,textarea') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current
    touch.current = null
    if (!s) return
    const dx = e.changedTouches[0].clientX - s.x
    const dy = e.changedTouches[0].clientY - s.y
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.6 || Date.now() - s.t > 700) return
    const i = TAB_ORDER.indexOf(tab) + (dx < 0 ? 1 : -1)
    if (i < 0 || i >= TAB_ORDER.length) return
    tick()
    setTab(TAB_ORDER[i])
  }
  useEffect(() => {
    document.querySelector('[data-scroll]')?.scrollTo({ top: 0 })
  }, [tab])
  useEffect(() => {
    void initUpdater(useUi.getState().notify)
    void initNative()
    keepForever()
    void startHealthArchive()
  }, [])
  // Backup einmal am Tag, auch wenn Android die App tagelang im Speicher hält
  const today = useToday()
  useEffect(() => {
    const id = setTimeout(() => {
      const b = useBackup.getState()
      if (b.on)
        void autoBackup(useSettings.getState().apiKey, b.last, b.setLast, (t) => {
          b.setFailed(t)
          const d = backupStale(useBackup.getState(), t)
          if (d) useUi.getState().notify(`Das Backup klappt seit ${d} Tagen nicht. Sichere über Einstellungen › System.`)
        })
    }, 8000)
    return () => clearTimeout(id)
  }, [today])
  const notice = useUi((s) => s.notice)
  const notify = useUi((s) => s.notify)
  const hasKey = useSettings((s) => !!s.apiKey)
  const q = useIntervals()
  const syncing = q.isFetching
  const lastSync = q.dataUpdatedAt ? new Date(q.dataUpdatedAt) : null
  const errCode = q.error instanceof IntervalsError ? q.error.code : q.error ? 'http' : null

  // Vorberechnung + alle Reiter einmal im Hintergrund aufbauen → danach sofortiger Wechsel
  const [mounted, setMounted] = useState<TabId[]>([])
  useEffect(() => {
    if (!q.data) return
    prewarm(q.data, isoDay(new Date()))
    const t = setTimeout(() => setMounted(Object.keys(SCREENS) as TabId[]), 1200)
    return () => clearTimeout(t)
  }, [q.data])

  useEffect(() => {
    if (errCode && errCode !== 'badkey') notify(errorText[errCode])
  }, [errCode, q.errorUpdatedAt, notify])

  const refresh = useCallback(async () => {
    if (!hasKey || syncing) return
    refreshHealth()
    await q.refetch()
  }, [hasKey, syncing, q])


  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
    <div className="h-full">
      <div className="tab-light" style={{ '--tab': TAB_LIGHT[tab] } as React.CSSProperties} aria-hidden />
      <Header syncing={syncing} lastSync={lastSync} onRefresh={refresh} />
      <main className="h-full pt-[calc(env(safe-area-inset-top)+3.5rem)] pb-[calc(env(safe-area-inset-bottom)+4rem)]">
        <PullToRefresh onRefresh={refresh}>
          <div className="mx-auto max-w-xl px-3 py-3 md:max-w-6xl md:px-6">
            {(!hasKey || errCode === 'badkey') && <ApiKeyCard hint={errCode === 'badkey' ? errorText.badkey : undefined} />}
            {showWeek && tab === 'overview' && <WeekStrip />}
            {(Object.keys(SCREENS) as TabId[])
              .filter((t) => t === tab || mounted.includes(t))
              .map((t) => {
                const S = SCREENS[t]
                const on = t === tab
                return (
                  <motion.div
                    key={t}
                    onTouchStart={onTouchStart}
                    onTouchEnd={onTouchEnd}
                    style={{ display: on ? 'block' : 'none' }}
                    initial={false}
                    animate={on ? { opacity: 1, x: 0 } : { opacity: 0, x: tabDir * 24 }}
                    transition={{ duration: on ? 0.18 : 0, ease: easeOutExpo }}
                    aria-hidden={!on}
                  >
                    {/* Akku: ausgeblendete Reiter ohne Dauer-Animationen (Bewegung erst wieder, wenn sichtbar) */}
                    <MotionConfig reducedMotion={on && !reduceMotion ? 'user' : 'always'}>
                    {INTRO[t] && heroes && t !== 'report' && t !== 'coach' && <Hero id={t as HeroId} title={INTRO[t]![0]} sub={INTRO[t]![1]} />}
                    {INTRO[t] && (!heroes || t === 'report' || t === 'coach') && (
                      <div className="mb-2 flex items-center justify-between px-1">
                        <h1 className="text-[22px] leading-tight font-bold tracking-tight">{INTRO[t]![0]}</h1>
                        <span className="bang" aria-hidden><span>{BANG[t]}</span></span>
                      </div>
                    )}
                    <S />
                    </MotionConfig>
                  </motion.div>
                )
              })}
          </div>
        </PullToRefresh>
      </main>
      <BottomNav />
      <InfoSheet />
      <Tour />
      <AnalysisSheet />
      <TopicSheet />
      {/* liegt über den Werteseiten: Zurück führt wieder dorthin */}
      <WorkoutSheet />
      <HomeEditor />
      <SettingsPage />
      {hasKey && <CoachSync />}
      {hasKey && <LookSync />}
      <CoachPage />
      <StabPage />
      {hasKey && <MorningBrief />}
      {hasKey && <NotifyScheduler />}
      <UpdateSheet />
      <AppLock />
      <LumoSplash />
      <AnimatePresence>
        {/* über Blättern und Einstellungen (z-50 bis z-70), sonst bleiben Fehlermeldungen dort unsichtbar */}
        {notice && (          <motion.div
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="card fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5rem)] pointer-events-none z-[90] mx-auto w-fit max-w-[calc(100%-2rem)] px-4 py-2 text-center text-sm"
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  )
}
