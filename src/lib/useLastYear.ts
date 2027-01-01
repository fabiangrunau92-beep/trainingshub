import { useDaily, type DailyRow } from '../api/queries'
import { useUi } from '../store/uiStore'
import type { MetricDef } from './metricDefs'
import type { Bucket, Unit } from '../utils/buckets'
import { isDevice } from '../utils/eras'
import { lastYear } from '../utils/lastYear'

/** Tageszeilen des Vorjahres mit etwas Rand, damit Wochen- und Kalenderversatz hineinpassen; range < 0 = keine */
export function useLastYearRows(range: number): DailyRow[] {
  const date = useUi((s) => s.date)
  const end = new Date(date)
  end.setDate(end.getDate() - 362)
  return useDaily(end, range > 0 ? range + 6 : 0)
}

/**
 * Vorjahreswerte zu den Marken, egal von welcher Uhr (Fabian 01.01.2027). `other` = damals hat eine andere Uhr gemessen.
 * Nur zum Anzeigen: Basiswerte, Erholung und Urteile mischen die Uhren weiterhin nicht.
 */
export function yearBefore(def: MetricDef, rows: DailyRow[], era: number | undefined, list: Bucket[], unit: Unit): { v: (number | null)[] | null; other: boolean } {
  return { v: lastYear(list, rows.map((r) => ({ date: r.date, v: def.get(r) })), unit, def.agg), other: isDevice(def.id) && rows.some((r) => r.era !== era && def.get(r) != null) }
}
