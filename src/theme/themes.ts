import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'
import { useSettings } from '../store/settingsStore'

export type ThemeId = 'dark' | 'light' | 'black' | 'cartoon' | 'contour' | 'window' | 'arcade'
export type FontId = 'standard' | 'round' | 'sport' | 'serif' | 'comic' | 'pixel'
export type ThemePref = ThemeId | 'system'

export const THEMES: { id: ThemeId; name: string; light: boolean; font: FontId }[] = [
  { id: 'dark', name: 'Dunkel', light: false, font: 'standard' },
  { id: 'light', name: 'Hell', light: true, font: 'standard' },
  { id: 'black', name: 'Schwarz', light: false, font: 'standard' },
  { id: 'cartoon', name: 'Comic', light: true, font: 'comic' },
  { id: 'contour', name: 'Höhenlinien', light: false, font: 'standard' },
  { id: 'window', name: 'Kirchenfenster', light: false, font: 'serif' },
  { id: 'arcade', name: 'Arcade', light: false, font: 'pixel' },
]

export const FONTS: { id: FontId; name: string }[] = [
  { id: 'standard', name: 'Standard' },
  { id: 'round', name: 'Rund' },
  { id: 'sport', name: 'Sport' },
  { id: 'serif', name: 'Klassisch' },
  { id: 'comic', name: 'Comic' },
  { id: 'pixel', name: 'Pixel' },
]

export const themeFont = (id: ThemeId): FontId => THEMES.find((t) => t.id === id)!.font

/** 'system' in ein festes Design auflösen */
export const resolveTheme = (pref: ThemePref, sysLight: boolean): ThemeId => (pref === 'system' ? (sysLight ? 'light' : 'dark') : THEMES.some((t) => t.id === pref) ? pref : 'dark')

/** Kacheln am <html>, Hintergrund am <body>; Statusleiste richtet sich nach dem Hintergrund */
function apply(tiles: ThemePref, bg: ThemePref | 'same', font: FontId | 'same', sysLight: boolean) {
  const id = resolveTheme(bg === 'same' ? tiles : bg, sysLight)
  const tile = resolveTheme(tiles, sysLight)
  document.documentElement.dataset.theme = tile
  document.documentElement.dataset.font = FONTS.some((f) => f.id === font) ? font : themeFont(tile)
  document.body.dataset.theme = id
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.body).getPropertyValue('--color-bg').trim())
  if (!Capacitor.isNativePlatform()) return
  const light = THEMES.find((t) => t.id === id)!.light
  // Comic: roter Heftkopf braucht oben helle Symbole, unten dunkle
  const set = (l: boolean, bar: SystemBarType) => SystemBars.setStyle({ style: l ? SystemBarsStyle.Light : SystemBarsStyle.Dark, bar }).catch(() => {})
  void set(light && id !== 'cartoon', SystemBarType.StatusBar)
  void set(light, SystemBarType.NavigationBar)
}

/** vor dem ersten Bild aufrufen, damit nichts umspringt */
export function initTheme() {
  const mq = window.matchMedia('(prefers-color-scheme: light)')
  const run = () => {
    const s = useSettings.getState()
    apply(s.theme, s.bg, s.font, mq.matches)
  }
  run()
  mq.addEventListener('change', run)
  useSettings.subscribe((s, p) => (s.theme !== p.theme || s.bg !== p.bg || s.font !== p.font) && run())
}
