import { useShallow } from 'zustand/react/shallow'
import { WidgetSettings } from '../widgets/WidgetSettings'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Download, Dumbbell, RefreshCw, Upload, User, Target, Link2, Palette, Smartphone, Hand, Database, Sparkles, Gauge, Moon, Bell, ShieldCheck, Info as InfoI, type LucideIcon } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { isoDay } from '../api/intervals'
import { queryClient, reloadAll, useIntervals, useProfile } from '../api/queries'
import { useBack } from '../lib/back'
import { useClockNow, useToday } from '../lib/clock'
import { tick } from '../lib/haptics'
import { ageOn } from '../utils/age'
import { parseNum, within } from '../utils/num'
import { ThemePicker } from './ThemePicker'
import { Segmented } from './Segmented'
import { WeightField } from './WeightField'
import { APK_URL } from '../lib/links'
import { BUILD, checkForUpdate } from '../lib/updater'
import { useUpdate } from '../store/updateStore'
import { useHome } from '../store/homeStore'
import { useJournal } from '../store/journalStore'
import { keyEncrypted, useSettings } from '../store/settingsStore'
import { useExtras } from '../store/extrasStore'
import { BodyPicker, PlaceSearch } from './extras/ExtrasSettings'
import { HealthConnectRow, LockRow, NotifySettings, ShiftRow } from './extras/NativeSettings'
import { GearSettings } from './extras/GearSettings'
import { WakeSettings } from './SleepPlan'
import { openUi } from '../native/bus'
import { isNative } from '../native/native'
import { useActArchive } from '../api/actArchive'
import { dayKeys } from '../lib/archive'
import { useHealth } from '../store/healthStore'
import { backupStale, useBackup } from '../store/securityStore'
import { useUi } from '../store/uiStore'
import { alpha, colors, easeOutExpo } from '../theme/tokens'

type Manual = ReturnType<typeof useSettings.getState>['manual']

const SEC: Record<string, [LucideIcon, string]> = {
  Profil: [User, colors.strain],
  Ausrüstung: [Dumbbell, colors.violet],
  Ziele: [Target, colors.recGreen],
  Leistung: [Gauge, colors.strain],
  Schlaf: [Moon, colors.sleep],
  Mitteilungen: [Bell, colors.recYellow],
  Verbindung: [Link2, colors.strain2],
  Darstellung: [Palette, colors.violet],
  Widgets: [Smartphone, colors.recRed],
  Extras: [Sparkles, colors.recYellow],
  Bedienung: [Hand, colors.recYellow],
  Sicherheit: [ShieldCheck, colors.recGreen],
  Daten: [Database, colors.label],
  App: [InfoI, colors.label],
}

/** 4 flache Gruppen statt vieler Bereiche: ein Tipp zeigt alle zugehörigen Abschnitte untereinander */
const GROUPS: { name: string; icon: LucideIcon; color: string; secs: string[] }[] = [
  { name: 'Ich', icon: User, color: colors.strain, secs: ['Profil', 'Ausrüstung', 'Leistung', 'Ziele', 'Schlaf'] },
  { name: 'Aussehen', icon: Palette, color: colors.violet, secs: ['Darstellung', 'Widgets', 'Bedienung'] },
  { name: 'Extras', icon: Sparkles, color: colors.recYellow, secs: ['Extras', 'Mitteilungen'] },
  { name: 'System', icon: Link2, color: colors.strain2, secs: ['Verbindung', 'Sicherheit', 'Daten', 'App'] },
]

const ActiveSec = createContext('Ich')

function Section({ title, children }: { title: string; children: ReactNode }) {
  const active = useContext(ActiveSec)
  const [I, c] = SEC[title] ?? [InfoI, colors.label]
  if (!GROUPS.find((g) => g.name === active)?.secs.includes(title)) return null
  return (
    <section className="mb-4">
      <h2 className="mb-1.5 flex items-center gap-2 px-1 text-xs font-semibold tracking-wide text-label uppercase">
        <span className="grid h-5 w-5 place-items-center rounded-md" style={{ background: alpha(c, 15), color: c }}>
          <I size={12} aria-hidden />
        </span>
        {title}
      </h2>
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
    </section>
  )
}

function Row({ label, hint, children, onClick }: { label: string; hint?: ReactNode; children?: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2 text-left ${onClick ? 'active:bg-line/60' : ''}`}>
      <span className="min-w-[7.5rem] flex-1">
        <span className="block text-[13px] font-medium">{label}</span>
        {hint && <span className="block text-[12px] leading-snug text-label">{hint}</span>}
      </span>
      {children && <span className="ml-auto max-w-full shrink-0">{children}</span>}
      {onClick && !children && <ChevronRight size={18} className="text-label" />}
    </Tag>
  )
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => (tick(), onChange(!on))} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-rec-green' : 'bg-line'}`}>
      <motion.span layout className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow" style={{ left: on ? 22 : 2 }} />
    </button>
  )
}

const de = (v: number) => String(v).replace('.', ',')
/** plausible Werte, damit ein Tippfehler nicht unbemerkt in die Rechnungen geht */
const RANGE: Partial<Record<keyof Manual, [number, number]>> = {
  birthYear: [1900, new Date().getFullYear() - 5], heightCm: [100, 230], bodyFat: [3, 60], bikeKg: [3, 40], maxHr: [100, 230],
  ftp: [40, 600], vo2maxLab: [15, 95], commuteKm: [0.1, 200], sleepGoalH: [4, 12], stepGoal: [500, 60000],
}

function NumField({ k, placeholder, manual, setManual, step = 'decimal' }: { k: keyof Manual; placeholder: string; manual: Manual; setManual: (m: Manual) => void; step?: 'decimal' | 'numeric' }) {
  return (
    <input
      inputMode={step}
      aria-label={String(k)}
      defaultValue={manual[k] != null ? de(manual[k] as number) : ''}
      placeholder={placeholder}
      onBlur={(e) => {
        const text = e.target.value.trim()
        let v = parseNum(text)
        // Größe in Metern getippt
        if (k === 'heightCm' && v != null && v > 1 && v < 2.5) v = Math.round(v * 100)
        const [lo, hi] = RANGE[k] ?? [0, 100000]
        if (text && !within(v, [lo, hi])) {
          useUi.getState().notify(`Bitte einen Wert von ${de(lo)} bis ${de(hi)} eintragen`)
          e.target.value = manual[k] != null ? de(manual[k] as number) : ''
          return
        }
        e.target.value = text && v != null ? de(v) : ''
        setManual({ ...manual, [k]: text && v != null ? v : undefined })
      }}
      className="num min-h-10 w-24 rounded-lg border border-line bg-bg px-2 text-right text-sm outline-none focus:border-text"
    />
  )
}

const avatarHue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 200)

/** wann zuletzt gesichert wurde und ob es gerade nicht klappt (nur in der App, der Browser sichert nicht selbst) */
/** Was dauerhaft auf dem Gerät liegt */
function StorageRow() {
  const { have, total } = useActArchive()
  const days = useIntervals().data?.wellness
  const { enabled, hist } = useHealth()
  const [s, setS] = useState<{ hc: string | null; mb: number } | null>(null)
  useEffect(() => {
    void Promise.all([dayKeys().catch(() => []), navigator.storage?.estimate?.().catch(() => null)]).then(([k, e]) => setS({ hc: k[0] ?? null, mb: (e?.usage ?? 0) / 1e6 }))
  }, [have])
  const de = (d: string) => `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
  const first = days?.find((d) => d.sleepSecs != null || d.restingHR != null || d.hrv != null || d.weight != null || d.steps != null)?.date
  const lines = [
    first && `Intervals: Tageswerte ab ${de(first)}`,
    have != null && total > 0 && `Trainings mit Sekundenwerten: ${have} von ${total}${have < total ? ' (Rest kommt im WLAN)' : ''}`,
    s?.hc && `Health Connect: ab ${de(s.hc)}`,
    enabled && hist?.access === 'denied' && 'Ältere Werte aus Health Connect: unter Verbindung „Abgleichen“ tippen und freigeben',
    enabled && hist?.access === 'ok' && !hist.done && (hist.error ? `Ältere Werte nicht lesbar: ${hist.error}` : 'Ältere Werte aus Health Connect werden geholt'),
  ].filter((x): x is string => !!x)
  return (
    <Row label="Gespeicherte Daten" hint={<>{lines.map((l) => <span key={l} className="block [overflow-wrap:anywhere]">{l}</span>)}<span className="block">Bleibt dauerhaft auf dem Handy, ohne Ablaufdatum</span></>}>
      <span className="num text-sm whitespace-nowrap text-label">{s ? `${s.mb < 10 ? s.mb.toFixed(1).replace('.', ',') : Math.round(s.mb)} MB` : '…'}</span>
    </Row>
  )
}

function BackupState() {
  const b = useBackup()
  const now = useClockNow().getTime()
  if (!isNative() || !b.on) return null
  const d = backupStale(b, now)
  return (
    <span className="mt-1 block" style={d ? { color: colors.recRed } : undefined}>
      {b.last ? `Zuletzt gesichert am ${new Date(b.last).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}` : 'Noch nicht gesichert'}
      {d ? `. Das Backup klappt seit ${d} Tagen nicht, sichere über „Backup exportieren“.` : ''}
    </span>
  )
}

/** Einstellungen als eigene Seite (schiebt von rechts herein) */
export function SettingsPage() {
  const { settingsOpen, setSettingsOpen, notify } = useUi(useShallow((s) => ({ settingsOpen: s.settingsOpen, setSettingsOpen: s.setSettingsOpen, notify: s.notify })))
  const [widgetsOpen, setWidgetsOpen] = useState(true)
  const [sec, setSec] = useState('Ich')
  const { apiKey, setApiKey, manual, setManual, haptics, reduceMotion, verses, facts, setFlag, heroes, lumo, lumoName, textScale, startTab, setPref } = useSettings()
  const backupOn = useBackup((s) => s.on)
  const setBackupOn = useBackup((s) => s.setOn)
  const brief = useExtras((s) => s.brief)
  const setBrief = useExtras((s) => s.setBrief)
  const updateReady = useUpdate((u) => u.status === 'available')
  const { data: prof } = useProfile()
  const file = useRef<HTMLInputElement>(null)
  const [keyEdit, setKeyEdit] = useState(false)
  const [val, setVal] = useState('')
  const name = manual.name ?? ''
  const age = ageOn(isoDay(useToday()), manual.birthYear, prof)
  const sex = manual.sex ?? prof?.sex ?? 'M'
  const hue = avatarHue(name || 'Fitness')

  const exportJson = async () => {
    try {
      const { saveExport } = await import('../native/backup')
      await saveExport()
      if (!isNative()) notify('Backup exportiert')
    } catch (e) {
      // Teilen-Menü geschlossen ist kein Fehler
      if (!/cancel/i.test(e instanceof Error ? e.message : String(e))) notify('Backup konnte nicht gespeichert werden')
    }
  }
  const writeAndReload = async (stores: Record<string, string>) => {
    const { restoreDays, writeStores } = await import('../native/backup')
    notify('Backup wird wiederhergestellt …')
    const rest = await restoreDays(stores)
    // erst direkt vor dem Neuladen schreiben, damit offene Seiten nichts überschreiben
    setTimeout(() => {
      try {
        writeStores(rest)
      } catch {
        return notify('Zu wenig Speicherplatz, es wurde nichts geändert')
      }
      location.reload()
    }, 1200)
  }
  const importJson = async (f: File) => {
    const txt = await f.text()
    if (txt.includes('"ct"') && txt.includes('"salt"')) {
      try {
        const { decrypt, readBackup } = await import('../native/backup')
        await writeAndReload(readBackup(await decrypt(txt, apiKey), apiKey))
      } catch {
        notify('Backup passt nicht zu diesem API-Key')
      }
      return
    }
    try {
      const d = JSON.parse(txt) as { app?: string; stores?: unknown }
      if (d.app === 'fitness-hub' && d.stores) {
        const { readExport } = await import('../native/backup')
        await writeAndReload(readExport(d, apiKey))
        return
      }
      const { readLegacy } = await import('../native/backup')
      const old = readLegacy(d)
      useJournal.getState().replaceAll({ ...useJournal.getState().entries, ...old.journal })
      setManual({ ...manual, ...old.profile })
      if (old.widgets) useHome.getState().setWidgets(old.widgets)
      useHome.setState((s) => ({ prefs: { ...s.prefs, ...old.prefs } }))
      notify(`${Object.keys(old.journal).length} Journal-Einträge importiert`)
    } catch {
      notify('Datei ist kein Fitness-Hub-Backup')
    }
  }

  useBack(settingsOpen, () => setSettingsOpen(false))

  return (
    <AnimatePresence>
      {settingsOpen && (
        <motion.div
          className="fixed inset-0 z-50 overflow-y-auto bg-bg"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ duration: 0.35, ease: easeOutExpo }}
          role="dialog"
          aria-modal="true"
          aria-label="Einstellungen"
          data-noswipe
        >
          <header className="pt-safe sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-xl md:max-w-4xl items-center px-2">
              <button type="button" onClick={() => setSettingsOpen(false)} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Zurück">
                <ChevronLeft size={22} />
              </button>
              <h1 className="flex-1 text-center text-base font-semibold">Einstellungen</h1>
              <span className="w-11" />
            </div>
          </header>

          <div className="pb-safe mx-auto flex max-w-xl flex-row gap-2.5 py-3 pr-3 pl-1.5 md:max-w-4xl md:gap-6 md:px-2">
            <nav className="sticky top-[calc(env(safe-area-inset-top)+4rem)] z-[5] flex max-h-[calc(100dvh-5rem)] w-[62px] shrink-0 flex-col gap-1.5 self-start overflow-y-auto md:top-16 md:w-[150px]" aria-label="Einstellungsbereiche">
              {GROUPS.map(({ name: k, icon: I, color: c }) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => (tick(), setSec(k))}
                  aria-current={sec === k ? 'page' : undefined}
                  aria-label={k}
                  className={`flex min-h-[64px] w-full shrink-0 flex-col items-center justify-center gap-1 rounded-lg text-center md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-2 md:text-left ${sec === k ? 'bg-card text-text shadow-[inset_0_0_0_1px_var(--color-line)]' : 'text-label'}`}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full md:h-7 md:w-7" style={{ background: c + (sec === k ? '40' : '1a'), color: c }}>
                    <I size={18} aria-hidden />
                  </span>
                  <span className={`text-[12px] leading-tight md:text-[13px] ${sec === k ? 'font-semibold' : ''}`}>{k}</span>
                </button>
              ))}
            </nav>
            <ActiveSec.Provider value={sec}>
            <div className="min-w-0 flex-1">
            {sec === 'Ich' && (
            <div className="mb-4 flex items-center gap-3 px-1">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="grid h-14 w-14 shrink-0 place-items-center rounded-full text-lg font-bold"
                style={{ background: `conic-gradient(from 200deg, hsl(${hue} 80% 55%), ${colors.recGreen}, hsl(${hue} 80% 55%))` }}
              >
                <span className="grid h-[50px] w-[50px] place-items-center rounded-full bg-bg">{(name || 'FH').slice(0, 2).toUpperCase()}</span>
              </motion.div>
              <div className="min-w-0">
              <p className="text-base font-semibold">{name || 'Dein Profil'}</p>
              <p className="text-xs leading-snug text-label">{[age && `${age} Jahre`, sex === 'F' ? 'weiblich' : 'männlich', apiKey ? 'mit Intervals.icu verbunden' : 'nicht verbunden'].filter(Boolean).join(' · ')}</p>
              </div>
            </div>
            )}

            <Section title="Profil">
              <Row label="Name" hint="für die Begrüßung">
                <input
                  defaultValue={name}
                  placeholder="Vorname"
                  aria-label="Name"
                  onBlur={(e) => setManual({ ...manual, name: e.target.value.trim() || undefined })}
                  className="min-h-10 w-36 rounded-lg border border-line bg-bg px-2 text-right text-sm outline-none focus:border-text"
                />
              </Row>
              <Row label="Geburtsjahr" hint={prof?.birthYear ? `Intervals.icu: ${prof.birthYear}` : 'nicht in Intervals.icu'}>
                <NumField k="birthYear" placeholder={prof?.birthYear ? String(prof.birthYear) : '1990'} manual={manual} setManual={setManual} step="numeric" />
              </Row>
              <Row label="Geschlecht" hint="für Normwerte">
                <div className="flex rounded-md border border-line p-0.5">
                  {(['M', 'F'] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={sex === s} onClick={() => (tick(), setManual({ ...manual, sex: s }))} className={`min-h-9 rounded px-3 text-xs font-semibold ${sex === s ? 'bg-text text-bg' : 'text-label'}`}>
                      {s === 'M' ? 'Mann' : 'Frau'}
                    </button>
                  ))}
                </div>
              </Row>
              <Row label="Größe (cm)">
                <NumField k="heightCm" placeholder={prof?.heightCm ? String(prof.heightCm) : '180'} manual={manual} setManual={setManual} step="numeric" />
              </Row>
              <Row label="Gewicht heute (kg)" hint="wird in Intervals.icu gespeichert">
                <WeightField />
              </Row>
              <Row label="Körperfett (%)" hint="für die fettfreie Masse im Fitness-Alter">
                <NumField k="bodyFat" placeholder="z. B. 18" manual={manual} setManual={setManual} />
              </Row>
            </Section>

            <Section title="Ausrüstung">
              <GearSettings />
              <Row label="Radgewicht (kg)" hint="für Fahrzeiten und W/kg am Berg">
                <NumField k="bikeKg" placeholder="9" manual={manual} setManual={setManual} />
              </Row>
            </Section>

            <Section title="Leistung">
              <Row label="Max. Herzfrequenz" hint="leer = aus Intervals, sonst dein höchster gemessener Puls">
                <NumField k="maxHr" placeholder="190" manual={manual} setManual={setManual} step="numeric" />
              </Row>
              <Row label="FTP (W)" hint="leer = eFTP aus Intervals">
                <NumField k="ftp" placeholder="eFTP" manual={manual} setManual={setManual} step="numeric" />
              </Row>
              <Row label="VO₂max Labor" hint="nur gemessen, z. B. Leistungsdiagnostik">
                <NumField k="vo2maxLab" placeholder="–" manual={manual} setManual={setManual} />
              </Row>
              <Row label="Pendelweg (km)" hint="einfache Strecke zur Arbeit – für die Pendel-Bilanz">
                <NumField k="commuteKm" placeholder="2,5" manual={manual} setManual={setManual} />
              </Row>
            </Section>

            <Section title="Schlaf">
              <WakeSettings />
              <Row label="Schlafziel (h)" hint="leer = Bedarf wird berechnet">
                <NumField k="sleepGoalH" placeholder="8" manual={manual} setManual={setManual} />
              </Row>
              <Row label="Kein Koffein nach" hint="für die Koffein-Uhr, leer = aus deiner Bettzeit berechnet">
                <input type="time" defaultValue={manual.caffeineCut ?? ''} onBlur={(e) => setManual({ ...manual, caffeineCut: e.target.value || undefined })} className="num min-h-10 rounded-lg border border-line bg-bg px-2 text-sm" aria-label="Kein Koffein nach" />
              </Row>
            </Section>

            <Section title="Mitteilungen">
              <NotifySettings />
            </Section>

            <Section title="Sicherheit">
              <LockRow />
              <Row label="Automatisches Backup" hint={<>täglich verschlüsselt auf dem Gerät (Labor, Impfungen, Antworten, Einstellungen)<BackupState /></>}>
                <Toggle on={backupOn} onChange={setBackupOn} label="Backup" />
              </Row>
            </Section>

            <Section title="Ziele">
              <Row label="Schritte pro Tag">
                <NumField k="stepGoal" placeholder="10000" manual={manual} setManual={setManual} step="numeric" />
              </Row>
              <Row label="Rennen, Ultra, Kilometer, Zielgewicht" hint="Fitness → Stand" onClick={() => (setSettingsOpen(false), setTimeout(() => openUi('goals'), 300))} />
            </Section>


            <Section title="Verbindung">
              <HealthConnectRow />
              <ShiftRow />
              <Row label="Intervals.icu" hint={apiKey ? `API-Key …${apiKey.slice(-4)}${keyEncrypted() ? ', verschlüsselt' : ''}` : 'nicht verbunden'} onClick={() => setKeyEdit((v) => !v)} />
              {keyEdit && (
                <form
                  className="flex gap-2 px-4 py-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!val.trim()) return
                    const changed = val.trim() !== apiKey
                    setApiKey(val)
                    // neuer Key, vielleicht neues Konto: nach dem Neuzeichnen alles verwerfen und frisch laden
                    setTimeout(() => void (changed ? queryClient.resetQueries() : queryClient.invalidateQueries()))
                    // das Backup ist mit dem Key verschlüsselt: gleich eines schreiben, das der neue öffnet
                    if (changed && backupOn) void import('../native/backup').then((m) => m.autoBackup(val.trim(), 0, useBackup.getState().setLast))
                    setKeyEdit(false)
                    setVal('')
                    notify('API-Key gespeichert')
                  }}
                >
                  <label className="sr-only" htmlFor="newkey">Neuer API-Key</label>
                  <input id="newkey" type="password" autoComplete="off" value={val} onChange={(e) => setVal(e.target.value)} placeholder="Neuer API-Key" className="min-h-11 flex-1 rounded-xl border border-line bg-bg px-3 text-sm outline-none focus:border-text" />
                  <button type="submit" className="min-h-11 rounded-xl bg-text px-4 text-sm font-semibold text-bg">OK</button>
                </form>
              )}
            </Section>

            <Section title="Darstellung">
              <ThemePicker />
              <Row label="Glaube" hint="Verse, Lumos Gedanken, Segen, Stille, Dankbarkeit">
                <Toggle on={verses} onChange={(v) => setFlag('verses', v)} label="Glaube" />
              </Row>
              <Row label="Wissen" hint="Studien und Fakten passend zu deinen Werten">
                <Toggle on={facts} onChange={(v) => setFlag('facts', v)} label="Wissen" />
              </Row>
              <Row label="Schriftgröße">
                <Segmented label="Schriftgröße" value={textScale} onChange={(v) => setPref('textScale', v)} options={[{ v: 1, t: 'A' }, { v: 1.08, t: 'A+' }, { v: 1.16, t: 'A++' }]} />
              </Row>
              <Row label="Bild-Kopfzeilen" hint="Illustration mit Maskottchen oben auf jeder Seite">
                <Toggle on={heroes} onChange={(v) => setFlag('heroes', v)} label="Bild-Kopfzeilen" />
              </Row>
              <Row label="Maskottchen" hint="Tagesgedanke und Analyse">
                <Toggle on={lumo} onChange={(v) => setFlag('lumo', v)} label="Maskottchen" />
              </Row>
              {lumo && (
                <Row label="Name des Maskottchens">
                  <input
                    defaultValue={lumoName}
                    maxLength={14}
                    aria-label="Name des Maskottchens"
                    onBlur={(e) => setPref('lumoName', e.target.value.trim() || 'Lumo')}
                    className="min-h-10 w-28 rounded-md border border-line bg-bg px-2 text-right text-sm outline-none focus:border-text"
                  />
                </Row>
              )}
              <Row label="Start-Reiter" hint="welche Seite beim Öffnen kommt">
                <select value={startTab} onChange={(e) => setPref('startTab', e.target.value as typeof startTab)} className="min-h-10 rounded-md border border-line bg-bg px-2 text-sm" aria-label="Start-Reiter">
                  <option value="overview">Heute</option>
                  <option value="plan">Plan</option>
                  <option value="sleep">Schlaf</option>
                  <option value="recovery">Erholung</option>
                  <option value="strain">Training</option>
                  <option value="age">Fitness</option>
                  <option value="report">Bericht</option>
                </select>
              </Row>
            </Section>

            <Section title="Widgets">
              <Row label="Startbildschirm-Widgets" hint="Inhalt je Platz wählen, mit Vorschau" onClick={() => (tick(), setWidgetsOpen(!widgetsOpen))}>
                <ChevronRight size={18} className={`text-label transition-transform ${widgetsOpen ? 'rotate-90' : ''}`} />
              </Row>
              {widgetsOpen && (
                <div className="px-3.5 py-3">
                  <WidgetSettings />
                </div>
              )}
            </Section>

            <Section title="Extras">
              <Row label="Morgen-Check" hint="beim ersten Öffnen bis 14 Uhr: Bereitschaft, Schlaf, Vorschlag">
                <Toggle on={brief} onChange={setBrief} label="Morgen-Check" />
              </Row>
              <div className="px-3.5 py-3">
                <p className="text-[13px] font-medium">Ruhetag: automatisch</p>
                <p className="text-[12px] text-label">Die App legt ihn selbst fest: bei roter Ampel, sehr tiefer Form, niedriger Bereitschaft oder nach 6 Trainingstagen am Stück.</p>
              </div>
              <PlaceSearch />
              <BodyPicker />
            </Section>

            <Section title="Bedienung">
              <Row label="Haptisches Feedback" hint="leichtes Vibrieren bei Tipp und Wischen">
                <Toggle on={haptics} onChange={(v) => setFlag('haptics', v)} label="Haptik" />
              </Row>
              <Row label="Animationen reduzieren" hint="ruhigere Darstellung">
                <Toggle on={reduceMotion} onChange={(v) => setFlag('reduceMotion', v)} label="Animationen reduzieren" />
              </Row>
            </Section>

            <Section title="Daten">
              <StorageRow />
              <Row label="Backup exportieren" hint="Alles inkl. Labor und Impfungen, z. B. in Google Drive. Nicht verschlüsselt, ohne API-Key" onClick={() => void exportJson()}>
                <Download size={18} className="text-label" />
              </Row>
              <Row label="Backup importieren" hint="auch automatische Backups (Dokumente/FitnessHub)" onClick={() => file.current?.click()}>
                <Upload size={18} className="text-label" />
              </Row>
              <Row
                label="Daten neu laden"
                hint="holt die ganze Historie noch einmal von Intervals.icu"
                onClick={() => {
                  notify('Daten werden neu geladen')
                  void reloadAll()
                }}
              >
                <RefreshCw size={18} className="text-label" />
              </Row>
              {/* ohne accept: Android kennt die Endung .fhb der automatischen Backups nicht und würde sie ausgrauen */}
              <input ref={file} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importJson(f) }} />
            </Section>

            <Section title="App">
              <Row label="Version" hint="sucht beim Start nach Neuem und fragt vor dem Installieren">
                <span className="num text-sm text-label">{BUILD}</span>
              </Row>
              <Row label="Nach Update suchen" hint={updateReady ? 'Neue Version verfügbar' : undefined} onClick={() => (tick(), void checkForUpdate(true))}>
                <RefreshCw size={18} className="text-label" />
              </Row>
              <a href={APK_URL} target="_blank" rel="noreferrer" className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 active:bg-line/60">
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">App-Datei (APK) herunterladen</span>
                  <span className="block text-[12px] leading-snug text-label">immer die neueste Version · nur bei neuen Widgets/nativen Teilen nötig</span>
                </span>
                <Download size={18} className="text-label" />
              </a>
            </Section>
            <p className="px-2 pb-6 text-center text-xs text-label">Fitness Hub · eigene Berechnungen, keine medizinische Beratung.</p>
            </div>
            </ActiveSec.Provider>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
