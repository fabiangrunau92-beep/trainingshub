import { ChevronRight } from 'lucide-react'
import { openValue, type Goal } from '../lib/go'
import { tick } from '../lib/haptics'

/** Zeile in aufgeklappten Werten: von den Einzelheiten zur Seite mit allem dazu */
export const AllLink = ({ to, of }: { to: Goal; of: string }) => (
  <button type="button" data-go={to} onClick={() => (tick(), openValue(to))} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-left text-[13.5px] font-semibold active:bg-line/40">
    Alles zu {of}
    <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
  </button>
)
