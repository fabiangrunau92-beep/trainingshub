import { useEffect, useState } from 'react'
import { BatteryCharging, Bell, BellRing, HeartPulse, Lock } from 'lucide-react'
import { tick } from '../../lib/haptics'
import { connectHealth, healthAvailable, readSleeps } from '../../native/health'
import { FhNative, isNative } from '../../native/native'
import { permission, testNotification } from '../../native/notify'
import { useHealth } from '../../store/healthStore'
import { NOTIFY_INFO, useNotify, type NotifyKind } from '../../store/notifyStore'
import { useSecurity } from '../../store/securityStore'
import { useUi } from '../../store/uiStore'

function Sw({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => (tick(), set(!on))} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-rec-green' : 'bg-line'}`}>
      <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all" style={{ left: on ? 22 : 2 }} />
    </button>
  )
}

const Line = ({ t, d, children }: { t: string; d?: string; children?: React.ReactNode }) => (
  <div className="flex min-h-12 items-center gap-3 px-3.5 py-2">
    <span className="min-w-0 flex-1">
      <span className="block text-[13px] font-medium">{t}</span>
      {d && <span className="block text-[11.5px] leading-snug text-label">{d}</span>}
    </span>
    {children}
  </div>
)

/** Einstellungen → Benachrichtigungen */
export function NotifySettings() {
  const n = useNotify()
  const notify = useUi((s) => s.notify)
  const [battery, setBattery] = useState<boolean | null>(null)
  useEffect(() => {
    if (isNative()) FhNative.batteryStatus().then((r) => setBattery(r.ignoring)).catch(() => setBattery(null))
  }, [])
  return (
    <div className="divide-y divide-line">
      <Line t="Benachrichtigungen" d={n.on ? 'werden bei jedem Öffnen für 7 Tage geplant' : 'aus'}>
        <Sw
          on={n.on}
          label="Benachrichtigungen"
          set={async (v) => {
            if (v && !(await permission(true))) return notify('Bitte Benachrichtigungen in Android erlauben')
            n.set({ on: v })
          }}
        />
      </Line>
      {n.on && (
        <>
          {(Object.keys(NOTIFY_INFO) as NotifyKind[]).map((k) => (
            <Line key={k} t={NOTIFY_INFO[k].t} d={NOTIFY_INFO[k].d}>
              <Sw on={n.kinds[k]} set={(v) => n.toggle(k, v)} label={NOTIFY_INFO[k].t} />
            </Line>
          ))}
          <Line t="Bettzeit-Erinnerung" d="Minuten vor der idealen Bettzeit">
            <select value={n.bedLead} onChange={(e) => n.set({ bedLead: +e.target.value })} className="min-h-9 rounded-md border border-line bg-bg px-2 text-sm" aria-label="Vorlauf">
              {[15, 30, 45, 60].map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </Line>
          <Line t="Ruhezeit" d="keine Hinweise außer Bettzeit">
            <div className="flex items-center gap-1 text-sm">
              <input type="time" value={n.quietFrom} onChange={(e) => n.set({ quietFrom: e.target.value })} className="num min-h-9 rounded-md border border-line bg-bg px-1.5" aria-label="Ruhezeit ab" />
              –
              <input type="time" value={n.quietTo} onChange={(e) => n.set({ quietTo: e.target.value })} className="num min-h-9 rounded-md border border-line bg-bg px-1.5" aria-label="Ruhezeit bis" />
            </div>
          </Line>
          <Line t="Minutengenau" d="nutzt Android „Wecker & Erinnerungen“">
            <Sw on={n.exact} set={(v) => n.set({ exact: v })} label="Minutengenau" />
          </Line>
          <div className="flex flex-wrap gap-2 px-3.5 py-3">
            <button type="button" onClick={() => void testNotification()} className="flex min-h-10 items-center gap-1.5 rounded-md border border-line px-3 text-sm">
              <BellRing size={15} /> Test senden
            </button>
            {isNative() && (
              <button type="button" onClick={() => void FhNative.openSettings({ what: 'notifications' })} className="flex min-h-10 items-center gap-1.5 rounded-md border border-line px-3 text-sm">
                <Bell size={15} /> Android-Einstellungen
              </button>
            )}
            {isNative() && battery === false && (
              <button type="button" onClick={() => void FhNative.openSettings({ what: 'battery' })} className="flex min-h-10 items-center gap-1.5 rounded-md border border-rec-yellow/60 px-3 text-sm text-rec-yellow">
                <BatteryCharging size={15} /> Akku-Optimierung ausnehmen
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** Einstellungen → Verbindungen: Health Connect */
export function HealthConnectRow() {
  const h = useHealth()
  const notify = useUi((s) => s.notify)
  const [avail, setAvail] = useState<boolean | null>(null)
  useEffect(() => {
    void healthAvailable().then(setAvail)
  }, [])
  const sync = async () => {
    try {
      const l = await readSleeps(30)
      h.setSleeps(l)
      h.setSync(Date.now())
      notify(`${l.length} Nächte mit Uhrzeiten übernommen`)
    } catch {
      notify('Health Connect: keine Freigabe')
    }
  }
  return (
    <Line t="Health Connect" d={avail === false ? 'auf diesem Gerät nicht verfügbar (nur in der App)' : h.enabled ? `verbunden · ${h.sleeps.length} Nächte mit Uhrzeit` : 'Schlafzeiten, Puls, HRV vom Handy (Zepp, Samsung …)'}>
      {avail !== false && (
        <button
          type="button"
          onClick={async () => {
            tick()
            try {
              await connectHealth()
              h.setEnabled(true)
              await sync()
            } catch {
              notify('Verbindung abgelehnt')
            }
          }}
          className="flex min-h-9 items-center gap-1.5 rounded-md border border-line px-3 text-sm"
        >
          <HeartPulse size={15} /> {h.enabled ? 'Abgleichen' : 'Verbinden'}
        </button>
      )}
    </Line>
  )
}

/** Einstellungen → Sicherheit: App-Sperre per Fingerabdruck/Gesicht */
export function LockRow() {
  const s = useSecurity()
  const notify = useUi((x) => x.notify)
  return (
    <Line t="App-Sperre" d={isNative() ? 'Fingerabdruck oder Gesicht beim Öffnen' : 'nur in der App'}>
      {isNative() ? (
        <Sw
          on={s.lock}
          label="App-Sperre"
          set={async (v) => {
            if (v) {
              try {
                const { NativeBiometric } = await import('@capgo/capacitor-native-biometric')
                const r = await NativeBiometric.isAvailable()
                if (!r.isAvailable) return notify('Keine Biometrie eingerichtet')
                await NativeBiometric.verifyIdentity({ reason: 'App-Sperre einschalten', title: 'Fitness Hub' })
              } catch {
                return notify('Abgebrochen')
              }
            }
            s.set({ lock: v })
          }}
        />
      ) : (
        <Lock size={16} className="text-label" />
      )}
    </Line>
  )
}
