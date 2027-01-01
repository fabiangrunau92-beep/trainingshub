/** Health Connect automatisch abgleichen (beim Start, bei Rückkehr am neuen Tag, sonst höchstens alle 3 Stunden) */
import { useEffect } from 'react'
import { useHealth, type SleepSession } from '../store/healthStore'
import { useClockNow } from '../lib/clock'
import { localDay } from '../utils/shifts'
import { isNative } from './native'
import { sendPulse } from './pulseShare'
import { probeHealth, readDaily, readHours, readSleeps } from './health'

/** Puls und Schritte je Stunde für die Energiekurve; ohne neue Werte bleibt der alte Stand */
export async function syncHours(days: number) {
  const at = Date.now()
  const l = await readHours(days)
  useHealth.getState().setHrError(l.hrError)
  if (Object.keys(l.hours).length) useHealth.getState().setHours(l.hours, at)
  void sendPulse()
}

export async function syncHealth(): Promise<number> {
  const h = useHealth.getState()
  // der erste Tag des Abrufs ist angeschnitten
  const from = localDay(Date.now() - 30 * 86400000)
  // Schlaf nicht freigegeben: die anderen Werte trotzdem holen
  let l: SleepSession[] | null = null
  let why: unknown
  try {
    l = await readSleeps(30)
    h.setSleeps(l, from)
  } catch (e) {
    why = e
  }
  const probe = await probeHealth(7)
  h.setProbe(probe)
  // gar nichts lesbar: kein erfolgreicher Abgleich
  if (!l && Object.values(probe).every((n) => n < 0)) throw why
  h.setDaily(await readDaily(30), from)
  await syncHours(30)
  h.setSync(Date.now())
  return l?.length ?? 0
}

/** „Aktualisieren“ oben holt auch Health Connect neu (höchstens alle 5 Minuten) */
export function refreshHealth() {
  const { enabled, lastSync } = useHealth.getState()
  if (enabled && isNative() && Date.now() - lastSync > 5 * 60000) void syncHealth().catch(() => undefined)
}

export function useHealthAutoSync() {
  const now = useClockNow()
  useEffect(() => {
    const { enabled, lastSync } = useHealth.getState()
    // neuer Tag: die Nacht ist da, auch wenn der letzte Abgleich erst spät am Abend war
    if (!enabled || (Date.now() - lastSync < 3 * 3600000 && localDay(lastSync) === localDay(Date.now()))) return
    const t = setTimeout(() => void syncHealth().catch(() => undefined), 4000)
    return () => clearTimeout(t)
  }, [now])
  // beim Öffnen nur heute und gestern je Stunde nachholen: zwei kleine Abfragen, höchstens alle 10 Minuten
  useEffect(() => {
    const go = () => {
      const { enabled, hoursAt } = useHealth.getState()
      if (enabled && isNative() && document.visibilityState === 'visible' && Date.now() - hoursAt > 10 * 60000) void syncHours(Object.keys(useHealth.getState().hours).length ? 1 : 30).catch(() => undefined)
    }
    const t = setTimeout(go, 3000)
    document.addEventListener('visibilitychange', go)
    return () => {
      clearTimeout(t)
      document.removeEventListener('visibilitychange', go)
    }
  }, [])
}
