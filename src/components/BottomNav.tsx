import { useShallow } from 'zustand/react/shallow'
import { motion } from 'framer-motion'
import { tick } from '../lib/haptics'
import { useUi, type TabId } from '../store/uiStore'
import { colors, easeOutExpo } from '../theme/tokens'

/** eigene, ruhige Glyphen (24er Raster, 1,6 Strich) */
const G: Record<TabId, React.ReactNode> = {
  overview: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="2.2" />
      <rect x="13" y="4" width="7" height="7" rx="2.2" />
      <rect x="4" y="13" width="7" height="7" rx="2.2" />
      <rect x="13" y="13" width="7" height="7" rx="3.5" />
    </>
  ),
  sleep: <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />,
  recovery: (
    <>
      <path d="M12 4a8 8 0 1 1-7.4 5" />
      <path d="M8.5 12.5h2l1.2-2.5 1.6 4.5 1.2-2h1.5" />
    </>
  ),
  strain: <path d="M12 3.5c.6 3 3.8 4.6 3.8 8.6a3.8 3.8 0 0 1-7.6 0c0-1.5.6-2.6 1.5-3.4.2 1.2.9 1.9 1.7 2.1-.5-2.9-.1-5.3.6-7.3Z" />,
  age: (
    <>
      <path d="M8 3.5c0 4.2 8 4.8 8 8.5s-8 4.3-8 8.5" />
      <path d="M16 3.5c0 4.2-8 4.8-8 8.5s8 4.3 8 8.5" />
      <path d="M9.5 7h5M9.5 17h5" />
    </>
  ),
  report: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2.5" />
      <path d="M9 16.5v-3M12 16.5v-6M15 16.5v-4.5M9 7h3" />
    </>
  ),
}

/** Breite nach Wortlänge verteilt, damit sechs Namen auch auf schmalen Handys passen */
const TABS: { id: TabId; label: string; color: string }[] = [
  { id: 'overview', label: 'Heute', color: colors.text },
  { id: 'sleep', label: 'Schlaf', color: colors.sleep },
  { id: 'recovery', label: 'Erholung', color: colors.recGreen },
  { id: 'strain', label: 'Training', color: colors.strain },
  { id: 'age', label: 'Fitness', color: colors.strain2 },
  { id: 'report', label: 'Bericht', color: colors.violet },
]

export function BottomNav() {
  const { tab, setTab } = useUi(useShallow((s) => ({ tab: s.tab, setTab: s.setTab })))
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line/60 bg-bg/90 backdrop-blur-xl" aria-label="Hauptnavigation">
      <div role="tablist" className="mx-auto flex h-[3.75rem] max-w-xl px-1 md:max-w-3xl">
        {TABS.map(({ id, label, color }) => {
          const active = tab === id
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => {
                if (!active) {
                  tick()
                  setTab(id)
                }
              }}
              className="relative flex min-w-0 flex-auto flex-col items-center justify-center gap-0.5"
            >
              {active && (
                <motion.span layoutId="tab-pill" className="absolute top-1.5 h-8 w-12 rounded-lg" style={{ background: color, opacity: 0.14 }} transition={{ duration: 0.35, ease: easeOutExpo }} />
              )}
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke={active ? color : colors.label} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="relative mt-1.5" aria-hidden>
                {G[id]}
              </svg>
              <span className="relative text-[12px] font-medium" style={{ color: active ? colors.text : colors.label }}>
                {label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
