import { motion } from 'framer-motion'
import { Flame, Hourglass, HeartPulse, House, Moon, type LucideIcon } from 'lucide-react'
import { tick } from '../lib/haptics'
import { type TabId, useUi } from '../store/uiStore'
import { easeOutExpo } from '../theme/tokens'

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Übersicht', icon: House },
  { id: 'sleep', label: 'Schlaf', icon: Moon },
  { id: 'recovery', label: 'Erholung', icon: HeartPulse },
  { id: 'strain', label: 'Belastung', icon: Flame },
  { id: 'age', label: 'Fitness', icon: Hourglass },
]

export function BottomNav() {
  const { tab, setTab } = useUi()
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur-md" aria-label="Hauptnavigation">
      <div role="tablist" className="mx-auto grid h-16 max-w-xl grid-cols-5">
        {TABS.map(({ id, label, icon: Icon }) => {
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
              className="relative flex flex-col items-center justify-center gap-1"
            >
              {active && (
                <motion.span
                  layoutId="tab-indicator"
                  className="absolute top-0 h-[2px] w-8 rounded-full bg-text"
                  transition={{ duration: 0.35, ease: easeOutExpo }}
                />
              )}
              <Icon size={22} strokeWidth={active ? 2.2 : 1.8} className={active ? 'text-text' : 'text-label'} />
              <span className={`label text-[9.5px] tracking-[0.04em] ${active ? 'text-text' : ''}`}>{label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
