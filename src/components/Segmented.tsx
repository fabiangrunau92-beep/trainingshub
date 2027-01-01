import { arrows } from '../lib/arrows'
import { tick } from '../lib/haptics'

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; t: string }[]; onChange: (v: T) => void; label: string }) {
  const cur = options.findIndex((o) => o.v === value)
  return (
    <div onKeyDown={(e) => arrows(e, options.length, cur, (i) => (tick(), onChange(options[i].v)))} role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-line p-0.5">
      {options.map((o, i) => (
        <button
          key={String(o.v)}
          type="button"
          tabIndex={i === Math.max(0, cur) ? 0 : -1}
          role="radio"
          aria-checked={value === o.v}
          onClick={() => (tick(), onChange(o.v))}
          className={`min-h-8 min-w-[42px] rounded px-2 text-xs font-semibold ${value === o.v ? 'seg-on bg-text text-bg' : 'text-label transition-colors'}`}
        >
          {o.t}
        </button>
      ))}
    </div>
  )
}
