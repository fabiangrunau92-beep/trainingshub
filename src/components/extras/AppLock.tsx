import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Fingerprint } from 'lucide-react'
import { useBack } from '../../lib/back'
import { isNative } from '../../native/native'
import { useSecurity } from '../../store/securityStore'
import { LumoFace } from '../lumo/LumoFace'

/** Sperrbildschirm beim Start und nach > 60 s im Hintergrund (Fingerabdruck/Gesicht) */
export function AppLock() {
  const lock = useSecurity((s) => s.lock)
  const [locked, setLocked] = useState(() => lock && isNative())
  const unlock = async () => {
    try {
      const { NativeBiometric } = await import('@capgo/capacitor-native-biometric')
      await NativeBiometric.verifyIdentity({ reason: 'Fitness Hub entsperren', title: 'Fitness Hub' })
      setLocked(false)
    } catch {
      /* bleibt gesperrt */
    }
  }
  useEffect(() => {
    if (!lock || !isNative()) return
    let away = 0
    let h: { remove: () => void } | undefined
    void import('@capacitor/app').then(({ App }) =>
      App.addListener('appStateChange', (s) => {
        if (!s.isActive) away = Date.now()
        else if (away && Date.now() - away > 60000) setLocked(true)
      }).then((x) => (h = x)),
    )
    return () => h?.remove()
  }, [lock])
  useEffect(() => {
    if (locked) void unlock()
  }, [locked])
  // dahinter ist nichts bedienbar, auch nicht mit Tastatur oder Vorlesehilfe
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const root = document.getElementById('root')
    if (!locked || !root) return
    root.inert = true
    btn.current?.focus()
    return () => {
      root.inert = false
    }
  }, [locked])
  // gesperrt: „Zurück“ verlässt die App, statt dahinter etwas zu schließen
  useBack(locked, () => void import('@capacitor/app').then(({ App }) => App.minimizeApp()))
  if (!locked) return null
  return createPortal(
    <div role="dialog" aria-modal aria-label="Fitness Hub ist gesperrt" className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-bg">
      <LumoFace size={96} mood="think" outfit="headband" />
      <p className="text-lg font-semibold">Fitness Hub ist gesperrt</p>
      <button ref={btn} type="button" onClick={() => void unlock()} className="flex min-h-12 items-center gap-2 rounded-md bg-text px-5 font-semibold text-bg">
        <Fingerprint size={20} /> Entsperren
      </button>
    </div>,
    document.body,
  )
}
