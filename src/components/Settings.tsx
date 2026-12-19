import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { queryClient, useProfile } from '../api/queries'
import { BUILD, initUpdater } from '../lib/updater'
import { useJournal, type JournalEntry } from '../store/journalStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { Card } from './Card'

const btn = 'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold active:bg-line'

/** API-Key ändern, Journal-Backup (ohne API-Key) */
export function Settings() {
  const { apiKey, setApiKey, manual, setManual } = useSettings()
  const { data: prof } = useProfile()
  const notify = useUi((s) => s.notify)
  const file = useRef<HTMLInputElement>(null)
  const [edit, setEdit] = useState(false)
  const [val, setVal] = useState('')

  const exportJson = () => {
    const data = { app: 'fitness-hub', version: 1, exportedAt: new Date().toISOString(), journal: useJournal.getState().entries }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = `fitness-hub-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    notify('Backup exportiert')
  }
  const importJson = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as { app?: string; journal?: Record<string, JournalEntry> }
      if (d.app !== 'fitness-hub' || typeof d.journal !== 'object' || !d.journal) throw new Error()
      useJournal.getState().replaceAll({ ...useJournal.getState().entries, ...d.journal })
      notify(`${Object.keys(d.journal).length} Journal-Einträge importiert`)
    } catch {
      notify('Datei ist kein Fitness-Hub-Backup')
    }
  }

  return (
    <Card title="Einstellungen">
      <p className="mb-2 text-sm">
        Intervals.icu: {apiKey ? <span className="num">verbunden (…{apiKey.slice(-4)})</span> : <span className="text-rec-red">nicht verbunden</span>}
      </p>
      {edit ? (
        <form
          className="mb-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!val.trim()) return
            setApiKey(val)
            queryClient.invalidateQueries()
            setEdit(false)
            setVal('')
            notify('API-Key gespeichert')
          }}
        >
          <label className="sr-only" htmlFor="newkey">Neuer API-Key</label>
          <input id="newkey" type="password" autoComplete="off" value={val} onChange={(e) => setVal(e.target.value)} placeholder="Neuer API-Key" className="min-h-11 flex-1 rounded-xl border border-line bg-bg px-3 text-sm outline-none focus:border-text" />
          <button type="submit" className="min-h-11 rounded-xl bg-text px-4 text-sm font-semibold text-bg">OK</button>
        </form>
      ) : (
        <button type="button" className={`${btn} mb-3 w-full`} onClick={() => setEdit(true)}>API-Key ändern</button>
      )}
      <div className="flex gap-2">
        <button type="button" className={btn} onClick={exportJson}><Download size={16} /> Backup</button>
        <button type="button" className={btn} onClick={() => file.current?.click()}><Upload size={16} /> Import</button>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && void importJson(e.target.files[0])} />
      </div>
      <p className="mt-2 text-[11px] text-label">Backup enthält das Journal, nicht den API-Key. Import ergänzt vorhandene Einträge.</p>

      <h3 className="label mt-5 mb-2">Profil fürs Fitness-Alter</h3>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['birthYear', 'Geburtsjahr', prof?.birthYear],
            ['heightCm', 'Größe cm', prof?.heightCm],
            ['weight', 'Gewicht kg', null],
          ] as const
        ).map(([k, l, fromIcu]) => (
          <label key={k} className="text-[11px] text-label">
            {l}
            <input
              inputMode="decimal"
              defaultValue={manual[k] ?? ''}
              placeholder={fromIcu ? String(fromIcu) : 'auto'}
              onBlur={(e) => {
                const v = Number(e.target.value.replace(',', '.'))
                setManual({ ...manual, [k]: e.target.value && Number.isFinite(v) && v > 0 ? v : undefined })
              }}
              className="num mt-1 min-h-11 w-full rounded-xl border border-line bg-bg px-2 text-sm text-text outline-none focus:border-text"
            />
          </label>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        {(['M', 'F'] as const).map((sx) => (
          <button key={sx} type="button" aria-pressed={(manual.sex ?? prof?.sex ?? 'M') === sx} onClick={() => setManual({ ...manual, sex: sx })} className={`${btn} ${(manual.sex ?? prof?.sex ?? 'M') === sx ? 'bg-text text-bg' : ''}`}>
            {sx === 'M' ? 'Männlich' : 'Weiblich'}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-label">Leer = Wert aus Intervals.icu (Platzhalter). Eigene Werte haben Vorrang.</p>

      <h3 className="label mt-5 mb-2">App</h3>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>Version <span className="num">{BUILD}</span></span>
        <button type="button" className={`${btn} max-w-48`} onClick={() => void initUpdater(notify, true)}>Nach Update suchen</button>
      </div>
      <p className="mt-2 text-[11px] text-label">Die Android-App lädt neue Versionen beim Start selbst nach. Neu installieren musst du nur noch bei Änderungen am Android-Teil.</p>
    </Card>
  )
}
