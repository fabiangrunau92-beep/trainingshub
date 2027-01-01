import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useGear } from '../../api/queries'
import { tick } from '../../lib/haptics'
import { GEAR_KIND, KITS, useGearStore, type GearKind } from '../../store/gearStore'
import { Segmented } from '../Segmented'

const int = (v: number) => Math.round(v).toLocaleString('de-DE')

/** Hilfsmittel, die in den Übungen benutzt werden */
export function KitChips({ hint = false }: { hint?: boolean }) {
  const { kits, toggleKit } = useGearStore()
  return (
    <div className={hint ? 'divide-y divide-line' : 'flex flex-wrap gap-2'}>
      {KITS.map(({ k, t, hint: h }) => {
        const on = kits.includes(k)
        return hint ? (
          <button key={k} type="button" role="switch" aria-checked={on} onClick={() => (tick(), toggleKit(k))} className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-line/60">
            <span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{t}</span><span className="block text-[12px] leading-snug text-label">{h}</span></span>
            <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-rec-green' : 'bg-line'}`}><span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow" style={{ left: on ? 22 : 2 }} /></span>
          </button>
        ) : (
          <button key={k} type="button" aria-pressed={on} onClick={() => (tick(), toggleKit(k))} className={`min-h-11 rounded-full border px-3.5 text-[13px] font-semibold ${on ? 'border-text bg-text text-bg' : 'border-line text-label active:bg-line/60'}`}>{t}</button>
        )
      })}
    </div>
  )
}

/** Räder, Rolle und Schuhe: aus Intervals mit Kilometern, dazu selbst Eingetragenes */
export function GearSettings() {
  const { data } = useGear()
  const { own, addOwn, removeOwn } = useGearStore()
  const [kind, setKind] = useState<GearKind>('bike')
  const [name, setName] = useState('')
  const list = (data ?? []).filter((g) => !g.retired)
  const add = () => { const n = name.trim(); if (!n) return; tick(); addOwn(kind, n); setName('') }
  return (
    <>
      <KitChips hint />
      {list.map((g) => <div key={g.id} className="flex min-h-12 items-center gap-3 px-3.5 py-2"><span className="min-w-0 flex-1"><span className="block text-[13px] leading-snug font-medium [overflow-wrap:anywhere]">{g.name}</span><span className="block text-[12px] text-label">aus Intervals</span></span><span className="num shrink-0 text-[13px]">{int(g.km)} km</span></div>)}
      {own.map((g) => <div key={g.id} className="flex min-h-12 items-center gap-3 py-1 pr-1.5 pl-3.5"><span className="min-w-0 flex-1"><span className="block text-[13px] leading-snug font-medium [overflow-wrap:anywhere]">{g.name}</span><span className="block text-[12px] text-label">{GEAR_KIND[g.kind]}</span></span><button type="button" aria-label={`${g.name} entfernen`} onClick={() => (tick(), removeOwn(g.id))} className="grid size-11 shrink-0 place-items-center rounded-full text-label active:bg-line"><X size={18} aria-hidden /></button></div>)}
      <form className="space-y-2.5 px-3.5 py-3" onSubmit={(e) => (e.preventDefault(), add())}>
        <p className="text-[13px] font-medium">Rad, Rolle oder Schuhe eintragen</p>
        <Segmented label="Art" value={kind} options={(Object.keys(GEAR_KIND) as GearKind[]).map((v) => ({ v, t: GEAR_KIND[v] }))} onChange={setKind} />
        <div className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Name der Ausrüstung" placeholder="Marke und Modell" className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 text-sm outline-none focus:border-text" />
          <button type="submit" disabled={!name.trim()} aria-label="Ausrüstung hinzufügen" className="grid size-11 shrink-0 place-items-center rounded-lg bg-text text-bg disabled:opacity-40"><Plus size={20} aria-hidden /></button>
        </div>
        <p className="text-[12px] leading-snug text-label">Kilometer zählt die App nur für Räder und Schuhe, die in Intervals angelegt sind.</p>
      </form>
    </>
  )
}
