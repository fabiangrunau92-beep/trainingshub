import { useEffect, useId, useState } from 'react'
import { BatteryCharging, Bell, BellRing, HeartPulse, Lock } from 'lucide-react'
import { tick } from '../../lib/haptics'
import { connectHealth, healthAvailable, MORE_TYPES, PROBE_TYPES } from '../../native/health'
import { sendPulse, setPulseWorker } from '../../native/pulseShare'
import { InfoButton, InfoPanel } from '../Info'
import { syncHealth, syncHours } from '../../native/healthSync'
import { FhNative, isNative, nativeVersion } from '../../native/native'
import { permission, testNotification } from '../../native/notify'
import { useHealth } from '../../store/healthStore'
import { NOTIFY_INFO, useNotify, type NotifyKind } from '../../store/notifyStore'
import { useSecurity } from '../../store/securityStore'
import { useShifts } from '../../store/shiftStore'
import { CAL_NATIVE, syncShifts, type SyncResult } from '../../native/shiftSync'
import { APK_URL } from '../../lib/links'
import { lastHour } from '../../utils/dayHours'
import { overlayPulse } from '../../utils/pulseCode'
import { KIND_LABEL, localDay } from '../../utils/shifts'
import { useUi } from '../../store/uiStore'

function Sw({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => (tick(), set(!on))} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-rec-green' : 'bg-line'}`}>
      <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all" style={{ left: on ? 22 : 2 }} />
    </button>
  )
}

const Line = ({ t, d, children }: { t: string; d?: string; children?: React.ReactNode }) => (
  <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2">
    <span className="min-w-[9rem] flex-1">
      <span className="block text-[13px] font-medium">{t}</span>
      {d && <span className="block text-[12px] leading-snug text-label">{d}</span>}
    </span>
    {children && <span className="ml-auto shrink-0">{children}</span>}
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

/** Einstellungen → Verbindungen: Health Connect mit Datencheck */
export function HealthConnectRow() {
  const h = useHealth()
  const notify = useUi((s) => s.notify)
  const [avail, setAvail] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void healthAvailable().then(setAvail)
  }, [])
  const sync = async () => {
    setBusy(true)
    try {
      const n = await syncHealth()
      notify(n ? `${n} Nächte mit Uhrzeiten übernommen` : 'Verbunden, aber noch keine Schlafdaten')
    } catch {
      notify('Health Connect: keine Freigabe')
    }
    setBusy(false)
  }
  const ago = h.lastSync ? Math.round((Date.now() - h.lastSync) / 60000) : null
  const agoTxt = ago == null ? 'noch nie' : ago < 2 ? 'gerade eben' : ago < 120 ? `vor ${ago} Minuten` : ago < 2880 ? `vor ${Math.round(ago / 60)} Stunden` : `vor ${Math.round(ago / 1440)} Tagen`
  const probed = Object.keys(h.probe).length > 0
  // Tagstunden von 8 bis 22 Uhr der letzten 7 Tage
  const perHour = (k: 'hr' | 'steps' | 'hrv') => Object.entries(h.hours).filter(([d]) => d > localDay(Date.now() - 7 * 864e5)).reduce((n, [, x]) => n + (x[k]?.slice(8, 22).filter((v) => (k === 'steps' ? !!v : v != null)).length ?? 0), 0)
  const none = probed && PROBE_TYPES.every(([k]) => (h.probe[k] ?? 0) <= 0)
  // der Datencheck einer älteren Version kennt manche Zeilen noch nicht
  const types = [...PROBE_TYPES.filter(([k]) => h.probe[k] != null), ...MORE_TYPES.filter(([k]) => (h.probe[k] ?? 0) > 0)]
  return (
    <div>
      <Line t="Health Connect" d={avail === false ? 'auf diesem Gerät nicht verfügbar (nur in der App)' : h.enabled ? `verbunden · Abgleich ${agoTxt}` : 'Schlafzeiten, Puls, HRV vom Handy (Zepp, Samsung …)'}>
        {avail !== false && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              tick()
              // auch später dazugekommene Datentypen (z. B. Etagen) einmal zur Freigabe anbieten
              if (!h.enabled || h.hist?.access === 'denied' || MORE_TYPES.some(([k]) => h.probe[k] == null) || PROBE_TYPES.some(([k]) => (h.probe[k] ?? -1) < 0)) {
                try {
                  await connectHealth()
                  h.setEnabled(true)
                } catch {
                  return notify('Verbindung abgelehnt')
                }
              }
              await sync()
            }}
            className="flex min-h-9 items-center gap-1.5 rounded-md border border-line px-3 text-sm disabled:opacity-50"
          >
            <HeartPulse size={15} /> {busy ? 'Lädt …' : h.enabled ? 'Abgleichen' : 'Verbinden'}
          </button>
        )}
      </Line>
      {h.enabled && probed && (
        <div className="mb-2 rounded-md bg-text/5 p-3">
          <p className="mb-2 text-sm font-medium">Angekommen in den letzten 7 Tagen</p>
          <div className="divide-y divide-line text-sm">
            {types.map(([k, label]) => {
              const v = h.probe[k] ?? 0
              return (
                <div key={k} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 truncate text-label">{label}</span>
                  <span className={`shrink-0 whitespace-nowrap ${v > 0 ? 'text-rec-green' : 'text-label'}`}>{v > 0 ? (k === 'heartRate' ? 'kommt an' : k === 'stages' ? (v === 1 ? '1 Nacht' : `${v} Nächte`) : v === 1 ? '1 Wert' : `${v >= 200 ? '200+' : v} Werte`) : v < 0 ? 'nicht freigegeben' : 'keine'}</span>
                </div>
              )
            })}
            {([['Puls je Stunde', 'hr'], ['Schritte je Stunde', 'steps'], ['HRV am Tag', 'hrv']] as const).map(([t, k]) => {
              const n = perHour(k)
              const last = lastHour(h.hours, k)
              return (
                <div key={t} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 text-label">
                    <span className="block">{t}</span>
                    {last && <span className="block text-[12px]">zuletzt {last}</span>}
                  </span>
                  <span className={`shrink-0 whitespace-nowrap ${n ? 'text-rec-green' : 'text-label'}`}>{n ? (n === 1 ? '1 Stunde' : `${n} Stunden`) : 'keine'}</span>
                </div>
              )
            })}
          </div>
          {h.hrError && <p className="mt-2 text-sm text-rec-red [overflow-wrap:anywhere]">Puls je Stunde nicht lesbar: {h.hrError}</p>}
          <p className="mt-2 text-sm text-label">
            {none
              ? 'Noch nichts angekommen. In der Zepp-App unter Profil „Health Connect“ öffnen (je nach Version bei Einstellungen oder Drittanbieter), alles freigeben, dann hier abgleichen.'
              : 'Genutzt werden die Schlafzeiten, Puls und Schritte je Stunde für Energie und Stress sowie Atemfrequenz und Kalorien. Ruhepuls, HRV der Nacht und Gewicht kommen aus Intervals.'}
          </p>
        </div>
      )}
      {h.enabled && <PulseShareRow />}
    </div>
  )
}

/** Puls je Stunde an das andere Handy: Schalter auf dem Handy mit Zepp, dort auch der Stand */
function PulseShareRow() {
  const h = useHealth()
  const notify = useUi((s) => s.notify)
  const id = useId()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bg, setBg] = useState<'on' | 'off' | 'old' | 'denied' | null>(null)
  useEffect(() => {
    if (h.pulseOut) void setPulseWorker(true).then(setBg)
  }, [h.pulseOut])
  const got = lastHour(overlayPulse({}, h.pulseIn), 'hr')
  const at = h.pulseAt ? new Date(h.pulseAt).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null
  const d = !h.pulseOut ? (got ? `aus · Puls kommt vom anderen Handy, zuletzt ${got}` : 'aus') : busy ? 'sendet …' : at ? `zuletzt gesendet ${at}` : h.pulseError ? 'noch nicht gesendet' : 'wartet auf Puls aus Health Connect'
  const toggle = async (v: boolean) => {
    h.setPulseOut(v)
    if (!v) return void setPulseWorker(false)
    setBusy(true)
    try {
      await syncHours(30)
    } catch {
      /* Lesefehler steht im Datencheck */
    }
    await sendPulse()
    setBg(await setPulseWorker(true, true))
    setBusy(false)
    const s = useHealth.getState()
    if (!s.pulseOut) return // inzwischen wieder ausgeschaltet
    notify(s.pulseError ?? (Object.keys(s.pulseSent).length ? 'Puls gesendet' : 'Noch kein Puls je Stunde da'))
  }
  return (
    <div className="border-t border-line">
      <div className="flex min-h-12 items-center gap-2 px-3.5 py-2">
        <span className="min-w-0 flex-1">
          <span className="flex items-center text-[13px] font-medium">
            Puls an anderes Handy senden
            <InfoButton of="Puls an anderes Handy senden" open={open} id={id} onClick={() => setOpen(!open)} />
          </span>
          <span className="block text-[12px] leading-snug text-label">{d}</span>
        </span>
        <Sw on={h.pulseOut} set={(v) => void toggle(v)} label="Puls an anderes Handy senden" />
      </div>
      {open && (
        <div className="px-3.5 pb-3">
          <InfoPanel id={id}>
            <p>Nur auf dem Handy einschalten, auf dem Zepp läuft. Es legt den Puls je Stunde in einem privaten Feld in deinem Intervals-Konto ab.</p>
            <p>Das andere Handy braucht keinen Schalter. Es holt den Puls beim Aktualisieren von dort.</p>
          </InfoPanel>
        </div>
      )}
      {h.pulseOut && h.pulseError && <p className="px-3.5 pb-3 text-[13px] leading-snug text-rec-red">{h.pulseError}</p>}
      {h.pulseOut && bg === 'on' && <p className="px-3.5 pb-3 text-[12px] leading-snug text-label">Sendet auch bei geschlossener App, etwa alle 2 Stunden.</p>}
      {h.pulseOut && bg === 'old' && <p className="px-3.5 pb-3 text-[12px] leading-snug text-label">Sendet nur beim Öffnen der App. Mit der neuen App-Datei geht es auch bei geschlossener App.</p>}
      {h.pulseOut && bg === 'denied' && (
        <div className="flex flex-wrap items-center gap-2 px-3.5 pb-3">
          <p className="min-w-[9rem] flex-1 text-[12px] leading-snug text-label">Sendet nur beim Öffnen der App. Für das Senden im Hintergrund fehlt eine Freigabe von Android.</p>
          <button type="button" onClick={() => (tick(), void setPulseWorker(true, true).then(setBg))} className="min-h-10 rounded-md border border-line px-3 text-xs font-semibold">Erlauben</button>
        </div>
      )}
    </div>
  )
}

/** Was nach dem Tippen auf „Freigeben“ zu tun ist; ohne Eintrag hat es geklappt */
const SHIFT_HINT: Partial<Record<SyncResult, string>> = {
  blocked: 'Android fragt nicht mehr nach. In den App-Einstellungen: Berechtigungen → Kalender → Zulassen. Danach zurück in die App.',
  denied: 'Kalender nicht freigegeben. Tippe noch einmal und wähle „Zulassen“.',
  error: 'Der Kalender ließ sich nicht lesen. Versuche es bitte noch einmal.',
}
/** Dienste aus dem Handy-Kalender: Status und einmal Freigabe */
export function ShiftRow() {
  const s = useShifts()
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<SyncResult | null>(null)
  const [old, setOld] = useState(false)
  useEffect(() => {
    if (isNative()) void nativeVersion().then((v) => setOld(v < CAL_NATIVE))
  }, [])
  const today = localDay(Date.now())
  const next = s.shifts.find((x) => x.day >= today)
  const d = !isNative()
    ? 'nur in der App'
    : old
      ? 'Deine installierte App ist zu alt, um den Kalender zu lesen. Lade die neue App-Datei und installiere sie über die alte, deine Daten bleiben.'
    : s.granted
      ? s.shifts.length
        ? `${s.shifts.filter((x) => x.day >= today).length} kommende Dienste erkannt${next ? ` · nächster: ${KIND_LABEL[next.kind]} ${next.day.slice(8, 10)}.${next.day.slice(5, 7)}.` : ''}`
        : 'verbunden · keine Dienste im Kalender gefunden'
      : (res && SHIFT_HINT[res]) || 'liest Früh-, Spät-, Z- und Nachtdienste aus deinem Kalender'
  return (
    <Line t="Dienste aus Kalender" d={d}>
      {isNative() && old && (
        <a href={APK_URL} target="_blank" rel="noreferrer" className="flex min-h-10 items-center rounded-md border border-line px-3 text-xs font-semibold">
          Laden
        </a>
      )}
      {isNative() && !old && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            tick()
            setBusy(true)
            const r = await syncShifts(true)
            setRes(r)
            if (r === 'blocked') await FhNative.openSettings({ what: 'app' }).catch(() => {})
            setBusy(false)
          }}
          className="min-h-10 rounded-md border border-line px-3 text-xs font-semibold"
        >
          {s.granted ? 'Neu lesen' : 'Freigeben'}
        </button>
      )}
    </Line>
  )
}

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
