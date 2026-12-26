import { HeartPulse } from 'lucide-react'
import { useState } from 'react'
import { tick } from '../../lib/haptics'
import { connectHealth } from '../../native/health'
import { syncHealth } from '../../native/healthSync'
import { isNative } from '../../native/native'
import { useHealth } from '../../store/healthStore'
import { useUi } from '../../store/uiStore'
import { Card } from '../Card'

/** Freigabe der aktiven Kalorien in Health Connect, nur sichtbar, solange sie fehlt */
export function KcalGrant() {
  const { enabled, probe, setEnabled } = useHealth()
  const notify = useUi((s) => s.notify)
  const [busy, setBusy] = useState(false)
  if (!isNative() || (enabled && (probe.calories ?? -1) >= 0)) return null
  const load = async () => {
    tick()
    setBusy(true)
    try {
      await connectHealth()
      setEnabled(true)
      await syncHealth()
      const got = useHealth.getState().probe.calories ?? -1
      notify(got > 0 ? 'Aktive Kalorien übernommen' : got === 0 ? 'Freigegeben, aber noch keine aktiven Kalorien da' : 'Aktive Kalorien sind in Health Connect nicht freigegeben')
    } catch {
      notify('Health Connect: keine Freigabe')
    }
    setBusy(false)
  }
  return (
    <Card title="Aktive Kalorien der Uhr">
      <p className="text-sm text-label">Zählen mit, sobald du sie in Health Connect freigibst.</p>
      <button type="button" disabled={busy} onClick={() => void load()} className="mt-3 flex min-h-11 items-center gap-2 rounded-md border border-line px-3 text-sm font-semibold disabled:opacity-50">
        <HeartPulse size={16} aria-hidden /> {busy ? 'Lädt …' : 'Freigeben'}
      </button>
    </Card>
  )
}
