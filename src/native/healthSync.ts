/** Health Connect automatisch abgleichen (beim Start, höchstens alle 6 Stunden) */
import { useEffect } from 'react'
import { useHealth } from '../store/healthStore'
import { probeHealth, readDaily, readSleeps } from './health'

export async function syncHealth(): Promise<number> {
  const h = useHealth.getState()
  const l = await readSleeps(30)
  h.setSleeps(l)
  h.setProbe(await probeHealth(7))
  h.setDaily(await readDaily(30))
  h.setSync(Date.now())
  return l.length
}

export function useHealthAutoSync() {
  useEffect(() => {
    const { enabled, lastSync } = useHealth.getState()
    if (!enabled || Date.now() - lastSync < 6 * 3600000) return
    const t = setTimeout(() => void syncHealth().catch(() => undefined), 4000)
    return () => clearTimeout(t)
  }, [])
}
