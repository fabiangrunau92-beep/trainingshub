import { arrows } from '../lib/arrows'
import { tick } from '../lib/haptics'

/** Unterreiter als Chips (horizontal scrollbar) */
export function SubTabs<T extends string>({ value, options, onChange }: { value: T; options: { v: T; t: string }[]; onChange: (v: T) => void }) {
  const cur = options.findIndex((o) => o.v === value)
  return (
    <div onKeyDown={(e) => arrows(e, options.length, cur, (i) => (tick(), onChange(options[i].v)))} className="flex gap-1 rounded-lg border border-line p-1" role="tablist" aria-label="Bereich">
      {options.map((o, i) => (
        <button
          key={o.v}
          role="tab"
          type="button"
          tabIndex={i === Math.max(0, cur) ? 0 : -1}
          aria-selected={value === o.v}
          onClick={() => (tick(), onChange(o.v))}
          className={`min-h-11 min-w-0 flex-auto rounded-md px-1 text-[13px] font-semibold ${value === o.v ? 'seg-on bg-text text-bg' : 'text-label transition-colors'}`}
        >
          {o.t}
        </button>
      ))}
    </div>
  )
}
