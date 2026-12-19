import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useState } from 'react'
import { BottomNav } from './components/BottomNav'
import { Header } from './components/Header'
import { PullToRefresh } from './components/PullToRefresh'
import { useUi, type TabId } from './store/uiStore'
import { Overview } from './tabs/Overview'
import { Placeholder } from './tabs/Placeholder'
import { easeOutExpo } from './theme/tokens'

const SCREENS: Record<TabId, () => React.JSX.Element> = {
  overview: () => <Overview />,
  sleep: () => (
    <Placeholder title="Schlaf" pkg={4} items={['Schlaf-Ring 0–100 %', 'Schlafbedarf-Aufschlüsselung', 'Schlafphasen', '7-Tage-Verlauf']} />
  ),
  recovery: () => (
    <Placeholder title="Erholung" pkg={4} items={['Erholungs-Ring', 'HRV & Ruhepuls mit Normalbereich', 'Atemfrequenz & SpO2']} />
  ),
  strain: () => (
    <Placeholder title="Belastung" pkg={5} items={['Strain-Ring 0,0–21,0 mit Ziel-Korridor', 'HF-Zonen', 'Workout-Details']} />
  ),
  coach: () => (
    <Placeholder title="Coach & Trends" pkg={5} items={['Strain vs. Erholung', 'CTL / ATL / TSB', 'Journal-Analyse', 'Backup Export/Import']} />
  ),
}

export default function App() {
  const tab = useUi((s) => s.tab)
  const notice = useUi((s) => s.notice)
  const [syncing, setSyncing] = useState(false)
  const [lastSync, setLastSync] = useState<Date | null>(null)

  // Platzhalter bis Paket 2 (Intervals.icu-Sync)
  const refresh = useCallback(async () => {
    if (syncing) return
    setSyncing(true)
    await new Promise((r) => setTimeout(r, 700))
    setLastSync(new Date())
    setSyncing(false)
  }, [syncing])

  const Screen = SCREENS[tab]

  return (
    <div className="h-full">
      <Header syncing={syncing} lastSync={lastSync} onRefresh={refresh} />
      <main className="h-full pt-[calc(env(safe-area-inset-top)+3.5rem)] pb-[calc(env(safe-area-inset-bottom)+4rem)]">
        <PullToRefresh onRefresh={refresh}>
          <div className="mx-auto max-w-xl px-3 py-3">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.28, ease: easeOutExpo }}
              >
                <Screen />
              </motion.div>
            </AnimatePresence>
          </div>
        </PullToRefresh>
      </main>
      <BottomNav />
      <AnimatePresence>
        {notice && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="card fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-40 mx-auto w-fit px-4 py-2 text-sm"
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
