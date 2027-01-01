import { useState } from 'react'
import { saveWeight, useBody } from '../api/queries'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { todayStart } from '../store/uiStore'
import { parseNum, within } from '../utils/num'

/** Gewicht eingeben → Intervals.icu (Wellness heute) */
export function WeightField({ big = false }: { big?: boolean }) {
  const notify = useUi((s) => s.notify)
  const b = useBody(todayStart())
  const [val, setVal] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const kg = parseNum(val)
    if (!within(kg, [25, 300])) return notify('Gewicht zwischen 25 und 300 kg')
    setBusy(true)
    try {
      await saveWeight(Math.round(kg * 10) / 10)
      tick()
      setVal('')
      notify('Gewicht in Intervals.icu gespeichert')
    } catch {
      notify('Speichern fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="flex items-center gap-1.5" onSubmit={(e) => (e.preventDefault(), void save())}>
      <input
        inputMode="decimal"
        disabled={busy}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder={b?.weight != null ? String(b.weight).replace('.', ',') : 'kg'}
        aria-label="Gewicht in kg"
        className={`${big ? 'min-h-12 w-28 text-lg' : 'min-h-10 w-20 text-sm'} rounded-lg border border-line bg-bg px-2 text-right outline-none focus:border-text`}
      />
      <button type="submit" disabled={busy || !val} className={`${big ? 'min-h-12 px-4' : 'min-h-10 px-3'} rounded-lg bg-text text-sm font-semibold text-bg disabled:opacity-40`}>
        {busy ? '…' : 'OK'}
      </button>
    </form>
  )
}
