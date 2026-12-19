import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { queryClient } from '../api/queries'
import { useJournal, type JournalEntry } from '../store/journalStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { Card } from './Card'

const btn = 'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold active:bg-line'

/** API-Key ändern, Journal-Backup (ohne API-Key) */
export function Settings() {
  const { apiKey, setApiKey } = useSettings()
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
    </Card>
  )
}
