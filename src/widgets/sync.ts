import { Capacitor, registerPlugin } from '@capacitor/core'
import { useEffect } from 'react'
import { useSettings } from '../store/settingsStore'
import { DEFAULT_KINDS, kindById, SLOTS } from './catalog'
import { toPng } from './render'
import { useWidgetData } from './useWidgetData'

interface WidgetBridge {
  save(o: { slot: string; png: string }): Promise<void>
  placed(): Promise<{ slots: string[]; aspect?: Record<string, number> }>
}
const Bridge = registerPlugin<WidgetBridge>('WidgetBridge')

/** Widgets auf dem Startbildschirm neu zeichnen, sobald sich Daten oder Auswahl ändern */
export function useWidgetSync() {
  const d = useWidgetData()
  const kinds = useSettings((s) => s.widgetKinds)
  useEffect(() => {
    if (!d || !Capacitor.isNativePlatform()) return
    let live = true
    const t = setTimeout(async () => {
      let placed: string[] = SLOTS.map((s) => s.id)
      let aspect: Record<string, number> = {}
      try {
        const r = await Bridge.placed()
        placed = r.slots
        aspect = r.aspect ?? {}
      } catch {
        return // alte APK ohne Widget-Funktion
      }
      for (const s of SLOTS) {
        if (!live || !placed.includes(s.id)) continue
        const k = kindById(kinds[s.id] ?? DEFAULT_KINDS[s.id])
        const png = toPng(s.size, k.build(d, s.size), aspect[s.id]).replace(/^data:image\/png;base64,/, '')
        await Bridge.save({ slot: s.id, png }).catch(() => {})
      }
    }, 800)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [d, kinds])
}
