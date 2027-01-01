import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

import { useSettings } from '../store/settingsStore'

const native = Capacitor.isNativePlatform()
const on = () => useSettings.getState().haptics
const vibrate = (ms: number) => {
  if (!native && 'vibrate' in navigator) navigator.vibrate(ms)
}

/** Feiner Tick, z. B. beim Tab-Wechsel */
export function tick(): void {
  if (!on()) return
  if (native) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
  else vibrate(8)
}

/** Bestätigung, z. B. Journal gespeichert */
export function success(): void {
  if (!on()) return
  if (native) void Haptics.notification({ type: NotificationType.Success }).catch(() => {})
  else vibrate(18)
}
