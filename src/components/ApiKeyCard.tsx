import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { queryClient } from '../api/queries'
import { success } from '../lib/haptics'
import { useBackup } from '../store/securityStore'
import { useSettings } from '../store/settingsStore'
import { Card } from './Card'

/** Eingabe des Intervals.icu-API-Keys (bleibt nur auf dem Gerät) */
export function ApiKeyCard({ hint }: { hint?: string }) {
  const { apiKey, setApiKey } = useSettings()
  const [val, setVal] = useState('')
  return (
    <Card title="Intervals.icu verbinden" className="mb-3">
      {hint && <p className="mb-2 text-sm text-rec-red">{hint}</p>}
      <p className="mb-3 text-sm text-label">
        API-Key unter intervals.icu → Settings → Developer Settings. Er wird nur auf diesem Gerät gespeichert.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!val.trim()) return
          const changed = val.trim() !== apiKey
          setApiKey(val)
          // vielleicht ein anderes Konto: nichts vom alten Key behalten, sonst nach einem Fehler neu versuchen
          setTimeout(() => void (changed ? queryClient.resetQueries() : queryClient.invalidateQueries()))
          // das Backup ist mit dem Key verschlüsselt: gleich eines schreiben, das der neue öffnet
          const b = useBackup.getState()
          if (changed && b.on) void import('../native/backup').then((m) => m.autoBackup(val.trim(), 0, b.setLast))
          success()
        }}
      >
        <label className="sr-only" htmlFor="apikey">API-Key</label>
        <input
          id="apikey"
          type="password"
          autoComplete="off"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="API-Key"
          className="num min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-sm outline-none focus:border-text"
        />
        <button type="submit" className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-text px-4 text-sm font-semibold text-bg">
          <KeyRound size={16} /> Speichern
        </button>
      </form>
    </Card>
  )
}
