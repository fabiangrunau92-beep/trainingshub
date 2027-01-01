import { Check } from 'lucide-react'
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { tick } from '../lib/haptics'
import { useSettings } from '../store/settingsStore'
import { colors } from '../theme/tokens'
import { FONTS, resolveTheme, themeFont, THEMES, type FontId, type ThemeId } from '../theme/themes'

/** kleine Vorschau: Kachel in ihrem Design auf dem gewählten Hintergrund (data-theme gilt auch für Teilbereiche) */
function Mini({ tile, bg, font }: { tile: ThemeId; bg: ThemeId; font: FontId }) {
  return (
    <span data-theme={bg} className="page-bg block h-24 overflow-hidden p-2.5" aria-hidden>
      <span
        data-theme={tile}
        data-font={font}
        className="flex h-full flex-col justify-between px-2.5 pt-2"
        style={{ background: 'var(--card-bg)', border: 'var(--card-bw) solid var(--card-edge)', boxShadow: 'var(--card-glow)', borderRadius: 'min(var(--radius-card), 10px)', color: colors.text }}
      >
        <span className="flex items-center gap-2">
          <svg viewBox="0 0 30 30" className="h-6 w-6 shrink-0 -rotate-90">
            <circle cx="15" cy="15" r="11" fill="none" stroke={colors.line} strokeWidth="5" />
            <circle cx="15" cy="15" r="11" fill="none" stroke={colors.recGreen} strokeWidth="5" strokeLinecap="round" strokeDasharray="50 99" />
          </svg>
          <span className="text-[15px] leading-none font-bold whitespace-nowrap">72 %</span>
        </span>
        <span className="flex h-6 items-end gap-1">
          {[colors.strain, colors.sleep, colors.recGreen, colors.recYellow, colors.recRed, colors.strain2].map((c, i) => (
            <span key={c} className="flex-1 rounded-t-sm" style={{ background: c, height: `${[60, 85, 100, 70, 45, 90][i]}%` }} />
          ))}
        </span>
      </span>
    </span>
  )
}

function Option({ on, name, onPick, children }: { on: boolean; name: string; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={() => (tick(), onPick())} className={`w-[8.25rem] shrink-0 overflow-hidden rounded-lg border-2 text-left ${on ? 'border-text' : 'border-line'}`}>
      {children}
      <span className="flex min-h-10 items-center justify-between gap-1 px-2.5 text-[13px] font-semibold">
        {name}
        {on && <Check size={16} className="shrink-0" aria-hidden />}
      </span>
    </button>
  )
}

/** zwei Vorschauen schräg geteilt, für „Wie das Handy“ */
function Split({ a, b }: { a: ReactNode; b: ReactNode }) {
  return (
    <span className="relative block h-24">
      {a}
      <span className="absolute inset-0" style={{ clipPath: 'polygon(62% 0, 100% 0, 100% 100%, 38% 100%)' }}>{b}</span>
    </span>
  )
}

/** waagerecht wischbare Reihe; die gewählte Karte steht beim Öffnen im Bild */
function Row({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    const on = el?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - 24
  }, [])
  return (
    <div>
      <p className="px-3.5 pt-3 pb-2 text-[13px] font-semibold">{title}</p>
      <div ref={ref} data-noswipe role="radiogroup" aria-label={title} className="flex gap-2.5 overflow-x-auto px-3.5 pb-3.5">
        {children}
      </div>
    </div>
  )
}

const LIGHT = window.matchMedia('(prefers-color-scheme: light)')
const onScheme = (f: () => void) => (LIGHT.addEventListener('change', f), () => LIGHT.removeEventListener('change', f))

/** Kacheln, Hintergrund und Schrift getrennt wählen; jede Vorschau zeigt die Kombination */
export function ThemePicker() {
  const { theme, bg, font, setTheme, setBg, setFont } = useSettings()
  const sysLight = useSyncExternalStore(onScheme, () => LIGHT.matches)
  const tile = resolveTheme(theme, sysLight)
  const page = (t: ThemeId) => (bg === 'same' ? t : resolveTheme(bg, sysLight))
  const face = (t: ThemeId) => (font === 'same' ? themeFont(t) : font)
  const mini = (t: ThemeId, b: ThemeId, f: FontId) => <Mini tile={t} bg={b} font={f} />
  return (
    <>
      <Row title="Kacheln">
        {THEMES.map((t) => (
          <Option key={t.id} on={theme === t.id} name={t.name} onPick={() => setTheme(t.id)}>
            {mini(t.id, page(t.id), face(t.id))}
          </Option>
        ))}
        <Option on={theme === 'system'} name="Wie das Handy" onPick={() => setTheme('system')}>
          <Split a={mini('light', page('light'), face('light'))} b={mini('dark', page('dark'), face('dark'))} />
        </Option>
      </Row>
      <Row title="Hintergrund">
        <Option on={bg === 'same'} name="Wie Kacheln" onPick={() => setBg('same')}>
          {mini(tile, tile, face(tile))}
        </Option>
        {THEMES.map((t) => (
          <Option key={t.id} on={bg === t.id} name={t.name} onPick={() => setBg(t.id)}>
            {mini(tile, t.id, face(tile))}
          </Option>
        ))}
      </Row>
      <Row title="Schrift">
        <Option on={font === 'same'} name="Wie Kacheln" onPick={() => setFont('same')}>
          <Sample font={themeFont(tile)} />
        </Option>
        {FONTS.map((f) => (
          <Option key={f.id} on={font === f.id} name={f.name} onPick={() => setFont(f.id)}>
            <Sample font={f.id} />
          </Option>
        ))}
      </Row>
    </>
  )
}

/** Schriftprobe mit Zahl und Wort */
function Sample({ font }: { font: FontId }) {
  return (
    <span data-font={font} className="flex h-16 flex-col items-center justify-center bg-line/40" aria-hidden>
      <span className="text-xl leading-tight font-bold" style={{ fontFamily: 'var(--font-head)' }}>7,4 km</span>
      <span className="text-[12px] text-label">Erholung</span>
    </span>
  )
}
