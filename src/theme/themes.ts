import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { useSettings } from '../store/settingsStore'

export type ThemeId = 'dark' | 'light' | 'black' | 'cartoon' | 'contour'
export type ThemePref = ThemeId | 'system'

export const THEMES: { id: ThemeId; name: string; light: boolean }[] = [
  { id: 'dark', name: 'Dunkel', light: false },
  { id: 'light', name: 'Hell', light: true },
  { id: 'black', name: 'Schwarz', light: false },
  { id: 'cartoon', name: 'Cartoon', light: true },
  { id: 'contour', name: 'Höhenlinien', light: false },
]

/** Design am <html> setzen, dazu Farbe der Statusleiste und ihrer Symbole */
function apply(pref: ThemePref, sysLight: boolean) {
  const id = pref === 'system' ? (sysLight ? 'light' : 'dark') : pref
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0]
  const el = document.documentElement
  el.dataset.theme = t.id
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(el).getPropertyValue('--color-bg').trim())
  if (Capacitor.isNativePlatform()) void SystemBars.setStyle({ style: t.light ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {})
}

/** vor dem ersten Bild aufrufen, damit nichts umspringt */
export function initTheme() {
  const mq = window.matchMedia('(prefers-color-scheme: light)')
  const run = () => apply(useSettings.getState().theme, mq.matches)
  run()
  mq.addEventListener('change', run)
  useSettings.subscribe((s, p) => s.theme !== p.theme && run())
}
