import { useCallback, useMemo } from 'react'
import type { KcalPart } from '../../utils/report'
import { useKcal } from './Kcal'

/** Verbrauch je Datum für die letzten `days` abgeschlossenen Tage; Tage ohne vollständige Werte ergeben null */
export function useKcalOf(days: number): (date: string) => KcalPart | null {
  const past = useKcal(days)?.past
  const by = useMemo(() => new Map((past ?? []).filter((d) => d.total != null).map((d) => [d.date, d])), [past])
  return useCallback((date: string) => by.get(date) ?? null, [by])
}
