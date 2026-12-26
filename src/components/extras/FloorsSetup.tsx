import { Footprints } from 'lucide-react'
import { useState } from 'react'
import { tick } from '../../lib/haptics'
import { connectHealth } from '../../native/health'
import { syncHealth } from '../../native/healthSync'
import { isNative } from '../../native/native'
import { useHealth } from '../../store/healthStore'
import { useUi } from '../../store/uiStore'
import { Card } from '../Card'

/** Noch keine Etagen: sagt, was fehlt, und fragt die Freigabe direkt hier ab */
export function FloorsSetup() {
  const { enabled, probe, setEnabled } = useHealth()
  const notify = useUi((s) => s.notify)
  const [busy, setBusy] = useState(false)
  const n = enabled ? probe.flightsClimbed : undefined
  const granted = n != null && n >= 0
  const load = async () => {
    tick()
    setBusy(true)
    try {
      await connectHealth()
      setEnabled(true)
      await syncHealth()
      const got = useHealth.getState().probe.flightsClimbed ?? -1
      notify(got > 0 ? 'Etagen übernommen' : got === 0 ? 'Freigegeben, aber Zepp hat noch keine Etagen geschickt' : 'Etagen sind in Health Connect nicht freigegeben')
    } catch {
      notify('Health Connect: keine Freigabe')
    }
    setBusy(false)
  }
  return (
    <Card title="Etagen">
      <p className="text-sm text-label">
        {granted
          ? 'Freigegeben, aber in Health Connect liegen keine Etagen. In der Zepp-App bei Health Connect alle Daten freigeben, dann erneut abrufen.'
          : 'Deine Uhr zählt Etagen. Die App liest sie über Health Connect, dafür fehlt noch deine Freigabe.'}
      </p>
      {isNative() ? (
        <button type="button" disabled={busy} onClick={() => void load()} className="mt-3 flex min-h-11 items-center gap-2 rounded-md border border-line px-3 text-sm font-semibold disabled:opacity-50">
          <Footprints size={16} aria-hidden /> {busy ? 'Lädt …' : granted ? 'Erneut abrufen' : 'Etagen freigeben'}
        </button>
      ) : (
        <p className="mt-2 text-sm text-label">Nur in der App auf dem Handy möglich.</p>
      )}
    </Card>
  )
}
