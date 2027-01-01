import { useToday } from '../../lib/clock'
import { useMemo, useRef, useState } from 'react'
import { LocateFixed, Lock, MapPin, Search } from 'lucide-react'
import { useStandings } from '../../api/queries'
import { tick } from '../../lib/haptics'
import { EXTRA_LABEL, EXTRA_TIER, WARDROBE, type Extra } from '../../lib/lumoOutfit'
import { useExtras } from '../../store/extrasStore'
import { BODY_NAMES, useLumoBodyStore } from '../../store/lumoStore'
import { geocode } from '../../utils/weather'
import { LumoFace } from '../lumo/LumoFace'
import { CARRY, PROUD, STILL } from '../lumo/poses'

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

/** Fester Ruhetag (Sabbat-Modus) */
export function RestDayPicker() {
  const v = useExtras((s) => s.restDay)
  const set = useExtras((s) => s.setRestDay)
  return (
    <div className="flex flex-wrap gap-1">
      {[null, 1, 2, 3, 4, 5, 6, 0].map((d) => (
        <button key={String(d)} type="button" onClick={() => (tick(), set(d))} className={`min-h-9 min-w-9 rounded-md border px-2 text-xs font-semibold ${v === d ? 'border-text bg-text text-bg' : 'border-line text-label'}`}>
          {d == null ? 'Aus' : WD[d]}
        </button>
      ))}
    </div>
  )
}

/** Ort für den Wetter-Hinweis (Open-Meteo, ohne Konto; es wird nur der Ortsname gesendet) */
export function PlaceSearch() {
  const place = useExtras((s) => s.place)
  const setPlace = useExtras((s) => s.setPlace)
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ name: string; lat: number; lon: number }[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // nur die zuletzt gestartete Anfrage darf etwas anzeigen
  const turn = useRef(0)
  const ask = async (job: () => Promise<void>, fail: string) => {
    const id = ++turn.current
    setBusy(true)
    setErr(null)
    setRes(null)
    try {
      await job()
    } catch {
      if (id === turn.current) setErr(fail)
    }
    if (id === turn.current) setBusy(false)
  }
  const run = async () => {
    if (q.trim().length < 2) return
    await ask(async () => {
      const id = turn.current
      const r = await geocode(q.trim())
      if (id === turn.current) setRes(r)
    }, 'Die Suche hat nicht geklappt. Prüfe deine Internetverbindung.')
  }
  return (
    <div className="space-y-2 px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[13px] font-medium">
        <MapPin size={15} className="shrink-0 text-label" aria-hidden /> <span className="shrink-0">Wetter-Ort:</span> <span className="min-w-0 text-label">{place?.name ?? 'keiner'}</span>
      </p>
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), run())}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Stadt suchen" aria-label="Stadt suchen" className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-bg px-3 text-sm outline-none focus:border-text" />
        <button type="submit" aria-label="Suchen" className="grid min-h-11 w-11 place-items-center rounded-md bg-text text-bg">
          <Search size={18} />
        </button>
      </form>
      <button
        type="button"
        onClick={() =>
          void ask(async () => {
            const id = turn.current
            const { Geolocation } = await import('@capacitor/geolocation')
            const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 3600000 })
            if (id === turn.current) setPlace({ name: 'Mein Standort', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) })
          }, 'Der Standort ist nicht verfügbar. Prüfe die Freigabe oder such deine Stadt.')
        }
        className="flex min-h-10 items-center gap-1.5 rounded-md border border-line px-3 text-sm"
      >
        <LocateFixed size={15} /> Aktuellen Standort nutzen <span className="text-[12px] text-label">(auf ~1 km gerundet)</span>
      </button>
      {busy && <p className="text-xs text-label">Suche …</p>}
      {err && !busy && <p role="alert" className="text-xs text-rec-yellow">{err}</p>}
      {res && !busy && (
        <div className="space-y-1">
          {res.length === 0 && <p className="text-xs text-label">Nichts gefunden.</p>}
          {res.map((r) => (
            <button key={`${r.lat},${r.lon}`} type="button" onClick={() => (tick(), setPlace(r), setRes(null), setQ(''))} className="block min-h-10 w-full rounded-md border border-line px-3 text-left text-sm">
              {r.name}
            </button>
          ))}
        </div>
      )}
      {place && (
        <button type="button" onClick={() => setPlace(null)} className="text-xs text-label underline">
          Ort entfernen
        </button>
      )}
    </div>
  )
}

/** Lumos Figur: 12 Schritte wie die Ränge, folgt automatisch dem aktuellen Gesamtfitness-Rang */
export function BodyPicker() {
  const { stage, now, pick, setPick } = useLumoBodyStore()
  return (
    <div className="px-3.5 pt-3">
      <p className="text-[13px] font-medium">Lumos Figur</p>
      <p className="mb-2 text-[12px] text-label">Wird mit deinem Rang sportlicher und bei weniger Training oder mehr Gewicht wieder runder. Jetzt: {BODY_NAMES[now]}.</p>
      <div className="flex gap-2 overflow-x-auto pb-1" data-noswipe>
        {[null, ...BODY_NAMES.map((_, i) => i)].map((i) => {
          const open = i == null || i <= stage
          const on = pick === i
          return (
            <button key={i ?? 'auto'} type="button" disabled={!open} onClick={() => (tick(), setPick(i))} className={`relative flex w-[96px] shrink-0 flex-col items-center rounded-md border p-1.5 ${on ? 'border-text bg-line' : 'border-line'} ${open ? '' : 'opacity-45'}`} aria-pressed={on}>
              <LumoFace size={52} stage={i ?? now} pose={(i ?? now) >= 5 ? PROUD : STILL} />
              <span className="mt-0.5 w-full text-center text-[12px] leading-tight">{i == null ? 'Automatisch' : BODY_NAMES[i]}</span>
              {!open && (
                <span className="absolute top-1 right-1 flex items-center gap-0.5 text-[12px] text-label">
                  <Lock size={10} /> {i + 1}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Lumo-Garderobe: Accessoires werden mit der besten Liga freigeschaltet */
export function Wardrobe() {
  const now = useToday()
  const st = useStandings(now)
  const w = useExtras((s) => s.wardrobe)
  const set = useExtras((s) => s.setWardrobe)
  const top = useMemo(() => (st ? Math.max(0, ...Object.values(st).map((x) => x.now?.league ?? 0)) : 0), [st])
  const items: (Extra | null)[] = [null, ...[...WARDROBE].sort((a, b) => EXTRA_TIER[a] - EXTRA_TIER[b])]
  return (
    <div className="px-3.5 py-3">
      <p className="mb-2 text-[12px] text-label">Neue Teile mit jeder höheren Stufe in einem Bereich. Deine beste Stufe: {top + 1} von 12.</p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
        {items.map((e) => {
          const need = e ? EXTRA_TIER[e] : 0
          const open = top >= need
          const on = w === e
          return (
            <button
              key={e ?? 'auto'}
              type="button"
              disabled={!open}
              onClick={() => (tick(), set(e))}
              className={`relative flex flex-col items-center rounded-md border p-1.5 ${on ? 'border-text bg-line' : 'border-line'} ${open ? '' : 'opacity-45'}`}
              aria-pressed={on}
            >
              <LumoFace size={48} outfit="headband" extra={e ?? 'none'} pose={CARRY} />
              <span className="mt-0.5 w-full text-center text-[12px] leading-tight break-words hyphens-auto">{EXTRA_LABEL[e ?? 'none']}</span>
              {!open && (
                <span className="absolute top-1 right-1 flex items-center gap-0.5 text-[12px] text-label">
                  <Lock size={10} /> {need + 1}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
