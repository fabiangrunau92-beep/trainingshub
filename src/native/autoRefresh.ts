/**
 * Daten aktuell halten, akkusparend (Fabian 23.12.: lieber selbst oben aktualisieren):
 * - beim Start und bei Rückkehr in die App: Morgen-Abruf (nativ, einmal am Tag) sofort einfügen,
 *   danach neu abrufen, wenn der letzte Abruf älter als 15 min ist
 * - kein Zeitgeber, solange die App offen ist; sonst nur über „Aktualisieren“ oben
 */
import { useEffect } from 'react'
import { focusManager } from '@tanstack/react-query'
import { queryClient } from '../api/queries'
import { mergeSnap, type IntervalsData } from '../api/intervals'
import { useSettings } from '../store/settingsStore'
import { isNative } from './native'
import { setClock } from '../lib/clock'

const MIN = 60000

async function applySnap(key: unknown[]) {
  if (!isNative()) return
  try {
    const { FhNative } = await import('./native')
    const { snap } = await FhNative.bgSnap()
    if (!snap) return
    const s = JSON.parse(snap) as { at: number; wellness: unknown; activities: unknown }
    const prev = queryClient.getQueryData<IntervalsData>(key)
    if (prev && s.at > prev.fetchedAt) queryClient.setQueryData(key, mergeSnap(prev, s.wellness, s.activities, s.at))
  } catch {
    /* alte APK ohne bgSnap */
  }
}

export function useAutoRefresh() {
  const apiKey = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  useEffect(() => {
    if (!apiKey) return
    const key = ['intervals', athleteId, apiKey.slice(-4)]
    const refresh = async () => {
      await applySnap(key)
      const d = queryClient.getQueryData<IntervalsData>(key)
      if (!d || Date.now() - d.fetchedAt > 15 * MIN) await queryClient.invalidateQueries({ queryKey: ['intervals'] })
    }
    const onVis = () => {
      const vis = document.visibilityState === 'visible'
      focusManager.setFocused(vis)
      if (!vis) return
      setClock(true)
      void refresh()
    }
    let off: (() => void) | undefined
    let gone = false
    if (isNative()) {
      void import('@capacitor/app').then(({ App }) =>
        App.addListener('resume', onVis).then((h) => {
          off = () => void h.remove()
          if (gone) off()
        }),
      )
    }
    document.addEventListener('visibilitychange', onVis)
    void refresh()
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', onVis)
      off?.()
    }
  }, [apiKey, athleteId])
}
