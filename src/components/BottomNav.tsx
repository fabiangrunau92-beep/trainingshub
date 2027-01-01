import { useShallow } from 'zustand/react/shallow'
import { motion } from 'framer-motion'
import { tick } from '../lib/haptics'
import { useUi, type TabId } from '../store/uiStore'
import { alpha, colors, easeOutExpo } from '../theme/tokens'

/** eigene Glyphen (24er Raster), auch ohne Namen eindeutig */
const G: Record<TabId, React.ReactNode> = {
  overview: <path d="M4 11.5 12 4.5l8 7M6 10v9.5h4.5V14.5h3v5H18V10" />,
  sleep: <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />,
  recovery: (
    <>
      <path d="M12 20S4 15.2 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15.2 12 20 12 20Z" />
      <path d="M7.5 12h2.3l1.2-2.3 1.8 4.3 1.2-2h2.5" />
    </>
  ),
  strain: <path d="M8 12h8M8 7.5v9M5 9.5v5M16 7.5v9M19 9.5v5M3 12h2M19 12h2" />,
  age: (
    <>
      <path d="M8 4.5h8V10a4 4 0 0 1-8 0Z" />
      <path d="M8 6H4.5c0 3 1.3 4.5 3.7 4.7M16 6h3.5c0 3-1.3 4.5-3.7 4.7M12 14v3M8.5 19.5h7M10 19.5c0-1.5.7-2.5 2-2.5s2 1 2 2.5" />
    </>
  ),
  report: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2.5" />
      <path d="M9 16.5v-3M12 16.5v-6M15 16.5v-4.5M9 7h3" />
    </>
  ),
  feel: (
    <>
      <path d="M12 20.5a8.5 8.5 0 1 1 8.4-9.8" />
      <path d="M8.3 14.2c.9 1.4 2.2 2.1 3.7 2.1M9 9.4v.8M15 9.4v.8" />
      <path d="M17.8 14.4v6M14.8 17.4h6" />
    </>
  ),
}

/** sieben Symbole; ausgeschrieben steht nur der offene Reiter, sonst wäre es auf schmalen Handys zu eng */
const TABS: { id: TabId; label: string; color: string }[] = [
  { id: 'overview', label: 'Heute', color: colors.text },
  { id: 'sleep', label: 'Schlaf', color: colors.sleep },
  { id: 'recovery', label: 'Erholung', color: colors.recGreen },
  { id: 'strain', label: 'Training', color: colors.strain },
  { id: 'age', label: 'Fitness', color: colors.strain2 },
  { id: 'report', label: 'Bericht', color: colors.violet },
  { id: 'feel', label: 'Gefühl', color: colors.recYellow },
]

export function BottomNav() {
  const { tab, setTab } = useUi(useShallow((s) => ({ tab: s.tab, setTab: s.setTab })))
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line/60 bg-bg/90 backdrop-blur-xl" data-bar aria-label="Hauptnavigation">
      <div role="tablist" className="mx-auto flex h-[3.75rem] max-w-xl md:max-w-3xl">
        {TABS.map(({ id, label, color }) => {
          const active = tab === id
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={active}
              aria-label={label}
              onClick={() => {
                if (!active) {
                  tick()
                  setTab(id)
                }
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 ${active ? 'min-w-14 flex-none px-1' : 'min-w-0 flex-1'}`}
            >
              {active && (
                <motion.span layoutId="tab-pill" className="absolute top-1.5 h-8 w-12 rounded-xl" style={{ background: `linear-gradient(180deg, ${alpha(color, 20)}, ${alpha(color, 7)})`, boxShadow: `inset 0 0 0 1px ${alpha(color, 18)}` }} transition={{ duration: 0.35, ease: easeOutExpo }} />
              )}
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke={active ? color : colors.label} strokeWidth={active ? 1.8 : 1.6} strokeLinecap="round" strokeLinejoin="round" className={`relative ${active ? 'nav-on mt-1' : ''}`} aria-hidden>
                {G[id]}
              </svg>
              {active && <span className="relative text-[12px] font-semibold tracking-tight whitespace-nowrap text-text">{label}</span>}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
