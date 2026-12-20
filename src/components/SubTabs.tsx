import { tick } from '../lib/haptics'

/** Unterreiter als Chips (horizontal scrollbar) */
export function SubTabs<T extends string>({ value, options, onChange }: { value: T; options: { v: T; t: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5" data-noswipe role="tablist" aria-label="Bereich">
      {options.map((o) => (
        <button
          key={o.v}
          role="tab"
          type="button"
          aria-selected={value === o.v}
          onClick={() => (tick(), onChange(o.v))}
          className={`min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold ${value === o.v ? 'border-text bg-text text-bg' : 'border-line text-label'}`}
        >
          {o.t}
        </button>
      ))}
    </div>
  )
}
