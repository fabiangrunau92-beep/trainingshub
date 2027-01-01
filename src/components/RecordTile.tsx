import { go, type Goal } from '../lib/go'
import type { ReactNode } from 'react'

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(2, 4)}`

/** Rekord-Kachel: Bezeichnung, großer Wert, Datum, optional Anteil „jetzt“ */
export function Tile({ k, v, unit, date, sub, color, now, to }: { k: string; v: string; unit?: string; date?: string; sub?: string; color: string; now?: number | null; to?: Goal | (() => void) }) {
  return (
    <li className="grid">
    <div {...(to ? go(to) : {})} className={`relative overflow-hidden rounded-md border border-line bg-bg/30 px-2.5 py-2 ${to ? 'cursor-pointer active:bg-line/50' : ''}`}>
      <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: color }} />
      <div className="flex flex-wrap items-start justify-between gap-x-1.5 text-[12px] leading-tight text-label">
        <p className="min-w-0">{k}</p>
        {date && <p className="shrink-0">{dmy(date)}</p>}
      </div>
      <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-2">
        <p className="num text-xl whitespace-nowrap">
          {v}
          {unit && <span className="ml-1 text-xs text-label">{unit}</span>}
        </p>
        {sub && <p className="num text-[12px] whitespace-nowrap" style={{ color }}>{sub}</p>}
      </div>
      {now != null && (
        <div className="mt-0.5 flex items-center gap-2">
          <div className="h-1 min-w-0 flex-1 rounded-sm bg-line">
            <div className="h-full rounded-sm" style={{ width: `${Math.min(100, now)}%`, background: color }} />
          </div>
          <p className="shrink-0 text-[12px] leading-tight text-label">jetzt {now} %</p>
        </div>
      )}
    </div>
    </li>
  )
}

export const Grid = ({ children }: { children: ReactNode }) => <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</ul>

