import { useToday } from '../../lib/clock'
import { useState } from 'react'
import { Camera, ImagePlus, Plus, Syringe, Trash2 } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { tick } from '../../lib/haptics'
import { useSmart } from '../../store/smartStore'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { addYears, CHECK_VACCINES, LAB_DEFS, VACCINES, labFlag, parseDate, parseLabs } from '../../utils/labs'
import { parseNum } from '../../utils/num'
import { Card } from '../Card'
import { Sheet } from '../Sheet'
import { isNative } from '../../native/native'

const fmtD = (d: string) => d.split('-').reverse().join('.')
const de = (v: number) => String(v).replace('.', ',')

async function ocr(source: 'camera' | 'gallery'): Promise<string> {
  const { Camera: Cam } = await import('@capacitor/camera')
  const { TextRecognition } = await import('@capacitor-mlkit/text-recognition')
  let path: string | undefined
  if (source === 'camera') path = (await Cam.takePhoto({})).uri
  else path = (await Cam.chooseFromGallery({ limit: 1 })).results?.[0]?.uri
  if (!path) throw new Error('kein Bild')
  const r = await TextRecognition.processImage({ path })
  return r.text
}

/** Laborwerte: Foto des Befunds → Werte erkennen (auf dem Gerät, nichts wird hochgeladen) */
export function LabsCard() {
  const labs = useSmart((s) => s.labs)
  const add = useSmart((s) => s.addLabs)
  const remove = useSmart((s) => s.removeLab)
  const notify = useUi((s) => s.notify)
  const [draft, setDraft] = useState<{ date: string; rows: { name: string; value: string; unit: string; on: boolean }[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [nat] = useState(isNative)
  const today = isoDay(useToday())
  const scan = async (src: 'camera' | 'gallery') => {
    setBusy(true)
    try {
      const text = await ocr(src)
      const rows = parseLabs(text)
      if (!rows.length) notify('Keine bekannten Laborwerte erkannt – manuell ergänzen')
      setDraft({ date: parseDate(text, isoDay(new Date())) ?? isoDay(new Date()), rows: rows.map((r) => ({ ...r, value: de(r.value), on: true })) })
    } catch {
      notify('Foto konnte nicht gelesen werden')
    } finally {
      setBusy(false)
    }
  }
  // neuester Wert je Marker + Verlauf
  const latest = new Map<string, typeof labs>()
  for (const l of labs) latest.set(l.name, [...(latest.get(l.name) ?? []), l])
  return (
    <Card title="Laborwerte">
      {labs.length === 0 && <p className="mb-2 text-[13px] text-label">Fotografiere deinen Blutbefund – die App erkennt Ferritin, Vitamin D, Hämoglobin, TSH, Cholesterin & Co. Alles bleibt auf dem Handy.</p>}
      <ul className="divide-y divide-line">
        {[...latest.entries()].map(([name, list]) => {
          const l = list[0]
          const f = labFlag(name, l.value)
          const d = LAB_DEFS.find((x) => x.name === name)
          const prev = list[1]
          const col = f === 'ok' ? colors.recGreen : f ? colors.recYellow : colors.label
          return (
            <li key={name} className="grid grid-cols-[1fr_auto] gap-x-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{name}</p>
                <p className="text-[12px] leading-snug text-label">{d?.why ?? ''}{d && (d.lo != null || d.hi != null) ? ` · Ziel ${d.lo != null ? de(d.lo) : ''}${d.lo != null && d.hi != null ? '–' : d.lo != null ? '+' : '< '}${d.hi != null ? de(d.hi) : ''}` : ''}</p>
              </div>
              <div className="text-right">
                <p className="num text-base" style={{ color: col }}>
                  {de(l.value)} <span className="text-[12px] text-label">{l.unit}</span>
                </p>
                <p className="text-[12px] text-label">
                  {fmtD(l.date)}
                  {prev && ` · vorher ${de(prev.value)}`}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex gap-2">
        {nat && (
          <button type="button" disabled={busy} onClick={() => (tick(), scan('camera'))} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-line text-sm font-semibold">
            <Camera size={16} /> {busy ? 'Lese …' : 'Befund fotografieren'}
          </button>
        )}
        {nat && (
          <button type="button" disabled={busy} onClick={() => (tick(), scan('gallery'))} className="grid size-11 place-items-center rounded-md border border-line" aria-label="Bild aus Galerie">
            <ImagePlus size={16} />
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => setDraft({ date: isoDay(new Date()), rows: [] })} className={`flex min-h-11 items-center justify-center gap-1 rounded-md border border-line px-3 text-sm ${nat ? '' : 'flex-1'}`}>
          <Plus size={16} /> Manuell
        </button>
      </div>
      <Sheet open={!!draft} onClose={() => setDraft(null)} title="Laborwerte prüfen">
        {draft && (
          <div className="space-y-2.5">
            <label className="flex items-center justify-between gap-2 text-sm">
              Datum des Befunds
              <input type="date" max={today} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className="rounded-md border border-line bg-transparent px-2 py-1.5" />
            </label>
            <ul className="space-y-1.5">
              {draft.rows.map((r, i) => (
                <li key={r.name} className="grid grid-cols-[24px_1fr_90px_auto] items-center gap-2 text-sm">
                  <input type="checkbox" checked={r.on} onChange={(e) => setDraft({ ...draft, rows: draft.rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)) })} aria-label={`${r.name} übernehmen`} />
                  <span className="truncate">{r.name}</span>
                  <input inputMode="decimal" value={r.value} aria-label={`${r.name}, Wert`} onChange={(e) => setDraft({ ...draft, rows: draft.rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} className="num rounded-md border border-line bg-transparent px-2 py-1 text-right" />
                  <span className="text-[12px] text-label">{r.unit}</span>
                </li>
              ))}
            </ul>
            <select
              className="w-full rounded-md border border-line bg-transparent px-2 py-2 text-sm"
              value=""
              onChange={(e) => {
                const d = LAB_DEFS.find((x) => x.key === e.target.value)
                if (d && !draft.rows.some((r) => r.name === d.name)) setDraft({ ...draft, rows: [...draft.rows, { name: d.name, value: '', unit: d.unit, on: true }] })
              }}
            >
              <option value="">+ Wert hinzufügen …</option>
              {LAB_DEFS.map((d) => (
                <option key={d.key} value={d.key}>{d.name}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={!draft.date || draft.date > today || !draft.rows.some((r) => r.on && (parseNum(r.value) ?? -1) >= 0)}
              onClick={() => {
                add(draft.rows.flatMap((r) => {
                  const value = parseNum(r.value)
                  return r.on && value != null && value >= 0 ? [{ date: draft.date, name: r.name, value, unit: r.unit }] : []
                }))
                setDraft(null)
              }}
              className="min-h-11 w-full rounded-md text-sm font-semibold text-bg disabled:opacity-40"
              style={{ background: colors.recGreen }}
            >
              Speichern
            </button>
            {labs.length > 0 && (
              <details className="text-[12px] text-label">
                <summary className="cursor-pointer py-1">Gespeicherte Werte löschen</summary>
                <ul>
                  {labs.map((l) => (
                    <li key={l.id} className="flex items-center justify-between py-1">
                      {fmtD(l.date)} · {l.name} {de(l.value)}
                      <button type="button" onClick={() => remove(l.id)} aria-label="Löschen" className="grid size-9 place-items-center"><Trash2 size={14} /></button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </Sheet>
    </Card>
  )
}

/** Impfungen mit Fälligkeit (STIKO-Auffrischungen) */
export function VaccineCard() {
  const list = useSmart((s) => s.vaccines)
  const add = useSmart((s) => s.addVaccine)
  const remove = useSmart((s) => s.removeVaccine)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(VACCINES[0].name)
  const [date, setDate] = useState(() => isoDay(new Date()))
  const today = isoDay(useToday())
  const latest = new Map<string, (typeof list)[number]>()
  for (const v of list) if (!latest.has(v.name)) latest.set(v.name, v)
  return (
    <Card title="Impfungen">
      {latest.size === 0 && <p className="mb-2 text-[13px] text-label">Trag deine letzten Impfungen ein – die App sagt dir, wann eine Auffrischung fällig ist.</p>}
      <ul className="divide-y divide-line">
        {[...latest.values()].map((v) => {
          const due = v.every ? addYears(v.date, v.every) : null
          const over = due != null && due <= today
          return (
            <li key={v.id} className="flex items-center gap-3 py-2">
              <Syringe size={16} style={{ color: over ? colors.recYellow : colors.recGreen }} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{v.name}</p>
                <p className="text-[12px] text-label">zuletzt {fmtD(v.date)}{due ? ` · ${CHECK_VACCINES.includes(v.name) ? 'Auffrischung prüfen ab' : over ? 'fällig seit' : 'fällig'} ${fmtD(due)}` : ''}</p>
              </div>
              <button type="button" onClick={() => remove(v.id)} aria-label="Löschen" className="grid size-9 place-items-center text-label"><Trash2 size={14} /></button>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={() => setOpen(true)} className="mt-2 flex min-h-11 w-full items-center justify-center gap-1 rounded-md border border-line text-sm">
        <Plus size={16} /> Impfung eintragen
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Impfung eintragen">
        <div className="space-y-2.5">
          <select value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-md border border-line bg-transparent px-2 py-2 text-sm">
            {VACCINES.map((v) => (
              <option key={v.name}>{v.name}</option>
            ))}
          </select>
          <label className="flex items-center justify-between gap-2 text-sm">
            Datum
            <input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border border-line bg-transparent px-2 py-1.5" />
          </label>
          <button
            type="button"
            disabled={!date || date > today}
            onClick={() => {
              add({ name, date, every: VACCINES.find((v) => v.name === name)?.every ?? undefined })
              setOpen(false)
            }}
            className="min-h-11 w-full rounded-md text-sm font-semibold text-bg disabled:opacity-40"
            style={{ background: colors.recGreen }}
          >
            Speichern
          </button>
          <p className="text-[12px] text-label">Grippe und COVID-19 empfiehlt die STIKO nur bestimmten Gruppen jährlich, etwa Älteren, chronisch Kranken und Personal mit Patientenkontakt. FSME: nach 3 bis 5 Jahren, je nach Alter und Impfstoff. Keuchhusten in der Regel einmal. Nur auf deinem Handy gespeichert.</p>
        </div>
      </Sheet>
    </Card>
  )
}
