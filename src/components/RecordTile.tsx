import type { ReactNode } from 'react'

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(2, 4)}`

/** Rekord-Kachel: Bezeichnung, großer Wert, Datum, optional Anteil „jetzt“ */
export function Tile({ k, v, unit, date, sub, color, now }: { k: string; v: string; unit?: string; date?: string; sub?: string; color: string; now?: number | null }) {
  return (
    <li className="relative overflow-hidden rounded-md border border-line bg-bg/30 p-2.5">
      <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: color }} />
      <p className="text-[11.5px] leading-tight text-label">{k}</p>
      <p className="num mt-0.5 text-xl leading-tight">
        {v}
        {unit && <span className="ml-1 text-xs text-label">{unit}</span>}
      </p>
      {sub && <p className="num text-[11px]" style={{ color }}>{sub}</p>}
      {now != null && (
        <div className="mt-1.5">
          <div className="h-1 rounded-sm bg-line">
            <div className="h-full rounded-sm" style={{ width: `${Math.min(100, now)}%`, background: color }} />
          </div>
          <p className="mt-0.5 text-[10.5px] text-label">jetzt {now} %</p>
        </div>
      )}
      {date && <p className="mt-1 text-[10.5px] text-label">{dmy(date)}</p>}
    </li>
  )
}

export const Grid = ({ children }: { children: ReactNode }) => <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</ul>

