/**
 * Daten selbst aktuell halten, akkusparend:
 * - beim Start und bei Rückkehr in die App: Hintergrund-Daten (nativer Abruf) sofort einfügen,
 *   danach neu abrufen, wenn der letzte Abruf älter als 15 min ist
 * - solange die App offen ist: alle 30 min; morgens alle 10 min, bis der Schlaf von heute da ist
 * - nie, wenn die App im Hintergrund ist (das übernimmt der native Abruf)
 */
import { useEffect } from 'react'
import { focusManager } from '@tanstack/react-query'
import { queryClient } from '../api/queries'
import { isoDay, mergeSnap, type IntervalsData } from '../api/intervals'
import { useSettings } from '../store/settingsStore'
import { isNative } from './native'

const MIN = 60000

export function nextRefreshMs(data: IntervalsData | undefined, now = new Date()): number {
  const today = isoDay(now)
  const h = now.getHours()
  const hasSleep = !!data?.wellness.some((w) => w.date === today && w.sleepSecs != null)
  return !hasSleep && h >= 5 && h < 13 ? 10 * MIN : 30 * MIN
}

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
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = async () => {
      await applySnap(key)
      const d = queryClient.getQueryData<IntervalsData>(key)
      if (!d || Date.now() - d.fetchedAt > 15 * MIN) await queryClient.invalidateQueries({ queryKey: ['intervals'] })
    }
    const plan = () => {
      clearTimeout(timer)
      if (document.visibilityState !== 'visible') return
      timer = setTimeout(async () => {
        await queryClient.invalidateQueries({ queryKey: ['intervals'] })
        plan()
      }, nextRefreshMs(queryClient.getQueryData<IntervalsData>(key)))
    }
    const onVis = () => {
      const vis = document.visibilityState === 'visible'
      focusManager.setFocused(vis)
      if (vis) void refresh().then(plan)
      else clearTimeout(timer)
    }
    let off: (() => void) | undefined
    if (isNative()) {
      void import('@capacitor/app').then(({ App }) =>
        App.addListener('resume', onVis).then((h) => {
          off = () => void h.remove()
        }),
      )
    }
    document.addEventListener('visibilitychange', onVis)
    void refresh().then(plan)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVis)
      off?.()
    }
  }, [apiKey, athleteId])
}
