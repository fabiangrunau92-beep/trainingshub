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
import { acctOf } from './pulseShare'
import { setClock } from '../lib/clock'

const MIN = 60000

async function applySnap(key: unknown[], acct: string) {
  if (!isNative()) return
  try {
    const { FhNative } = await import('./native')
    const { snap } = await FhNative.bgSnap()
    if (!snap) return
    const s = JSON.parse(snap) as { at: number; acct?: string; wellness: unknown; activities: unknown }
    // vom bisherigen Konto geholt (ältere App-Dateien nennen es nicht)
    if (s.acct && s.acct !== acct) return
    const prev = queryClient.getQueryData<IntervalsData>(key)
    if (prev && s.at > prev.fetchedAt) queryClient.setQueryData(key, mergeSnap(prev, s.wellness, s.activities, s.at))
  } catch {
    /* alte APK ohne bgSnap */
  }
}

/** Android meldet die Rückkehr doppelt (resume und visibilitychange): solange einer läuft, startet kein zweiter */
export function single(f: () => Promise<void>): () => Promise<void> {
  let run: Promise<void> | null = null
  return () => (run ??= f().finally(() => (run = null)))
}

export function useAutoRefresh() {
  const apiKey = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  useEffect(() => {
    if (!apiKey) return
    const key = ['intervals', athleteId, apiKey.slice(-4)]
    const refresh = single(async () => {
      await applySnap(key, acctOf(apiKey, athleteId))
      const d = queryClient.getQueryData<IntervalsData>(key)
      // läuft schon ein Abruf (App-Start), genügt er
      if (!d || Date.now() - d.fetchedAt > 15 * MIN) await queryClient.invalidateQueries({ queryKey: ['intervals'] }, { cancelRefetch: false })
    })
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
