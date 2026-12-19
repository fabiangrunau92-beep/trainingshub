import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect } from 'react'
import { errorText, IntervalsError } from './api/intervals'
import { useIntervals } from './api/queries'
import { ApiKeyCard } from './components/ApiKeyCard'
import { BottomNav } from './components/BottomNav'
import { Header } from './components/Header'
import { JournalSheet } from './components/JournalSheet'
import { WorkoutSheet } from './components/WorkoutSheet'
import { PullToRefresh } from './components/PullToRefresh'
import { useSettings } from './store/settingsStore'
import { useUi, type TabId } from './store/uiStore'
import { Overview } from './tabs/Overview'
import { Coach } from './tabs/Coach'
import { Recovery } from './tabs/Recovery'
import { Sleep } from './tabs/Sleep'
import { Strain } from './tabs/Strain'
import { easeOutExpo } from './theme/tokens'

const SCREENS: Record<TabId, () => React.JSX.Element> = {
  overview: () => <Overview />,
  sleep: () => <Sleep />,
  recovery: () => <Recovery />,
  strain: () => <Strain />,
  coach: () => <Coach />,
}

export default function App() {
  const tab = useUi((s) => s.tab)
  const notice = useUi((s) => s.notice)
  const notify = useUi((s) => s.notify)
  const hasKey = useSettings((s) => !!s.apiKey)
  const q = useIntervals()
  const syncing = q.isFetching
  const lastSync = q.dataUpdatedAt ? new Date(q.dataUpdatedAt) : null
  const errCode = q.error instanceof IntervalsError ? q.error.code : q.error ? 'http' : null

  useEffect(() => {
    if (errCode && errCode !== 'badkey') notify(errorText[errCode])
  }, [errCode, q.errorUpdatedAt, notify])

  const refresh = useCallback(async () => {
    if (!hasKey || syncing) return
    await q.refetch()
  }, [hasKey, syncing, q])

  const Screen = SCREENS[tab]

  return (
    <div className="h-full">
      <Header syncing={syncing} lastSync={lastSync} onRefresh={refresh} />
      <main className="h-full pt-[calc(env(safe-area-inset-top)+3.5rem)] pb-[calc(env(safe-area-inset-bottom)+4rem)]">
        <PullToRefresh onRefresh={refresh}>
          <div className="mx-auto max-w-xl px-3 py-3">
            {(!hasKey || errCode === 'badkey') && <ApiKeyCard hint={errCode === 'badkey' ? errorText.badkey : undefined} />}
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
      <JournalSheet />
      <WorkoutSheet />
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
