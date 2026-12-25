import { Check } from 'lucide-react'
import { tick } from '../lib/haptics'
import { useSettings } from '../store/settingsStore'
import { colors } from '../theme/tokens'
import { THEMES, type ThemeId } from '../theme/themes'

/** kleine Vorschau in den echten Farben des Designs (data-theme gilt auch für Teilbereiche) */
function Mini({ id }: { id: ThemeId }) {
  const card = { background: 'var(--card-bg)', border: 'var(--card-bw) solid var(--card-edge)', boxShadow: 'var(--card-glow)', borderRadius: 'min(var(--radius-card), 10px)' }
  return (
    <span data-theme={id} className="page-bg block h-24 overflow-hidden rounded-t-[7px] p-2.5" style={{ color: colors.text, fontFamily: 'var(--font-sans)' }} aria-hidden>
      <span className="flex items-center gap-2.5 px-2.5 py-1.5" style={card}>
        <svg viewBox="0 0 30 30" className="h-7 w-7 shrink-0 -rotate-90">
          <circle cx="15" cy="15" r="11" fill="none" stroke={colors.line} strokeWidth="5" />
          <circle cx="15" cy="15" r="11" fill="none" stroke={colors.recGreen} strokeWidth="5" strokeLinecap="round" strokeDasharray="50 99" />
        </svg>
        <span className="num text-base leading-none">72 %</span>
      </span>
      <span className="mt-2 flex h-6 items-end gap-1 px-1">
        {[colors.strain, colors.sleep, colors.recGreen, colors.recYellow, colors.recRed, colors.strain2, colors.violet].map((c, i) => (
          <span key={c} className="flex-1 rounded-t-sm" style={{ background: c, height: `${[60, 85, 100, 70, 45, 90, 65][i]}%` }} />
        ))}
      </span>
    </span>
  )
}

/** Auswahl des Designs mit Vorschau */
export function ThemePicker() {
  const theme = useSettings((s) => s.theme)
  const setTheme = useSettings((s) => s.setTheme)
  const tile = (on: boolean) => `overflow-hidden rounded-lg border-2 text-left ${on ? 'border-text' : 'border-line'}`
  return (
    <div role="radiogroup" aria-label="Design" className="grid grid-cols-2 gap-2.5 p-3.5 md:grid-cols-3">
      {THEMES.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={theme === t.id} onClick={() => (tick(), setTheme(t.id))} className={tile(theme === t.id)}>
          <Mini id={t.id} />
          <span className="flex min-h-10 items-center justify-between gap-1 px-2.5 text-[13px] font-semibold">
            {t.name}
            {theme === t.id && <Check size={16} className="shrink-0" aria-hidden />}
          </span>
        </button>
      ))}
      <button type="button" role="radio" aria-checked={theme === 'system'} onClick={() => (tick(), setTheme('system'))} className={tile(theme === 'system')}>
        <span className="relative block h-24">
          <Mini id="light" />
          <span className="absolute inset-0" style={{ clipPath: 'polygon(62% 0, 100% 0, 100% 100%, 38% 100%)' }}><Mini id="dark" /></span>
        </span>
        <span className="flex min-h-10 items-center justify-between gap-1 px-2.5 text-[13px] font-semibold">
          Wie das Handy
          {theme === 'system' && <Check size={16} className="shrink-0" aria-hidden />}
        </span>
      </button>
    </div>
  )
}
