import { tick } from '../lib/haptics'

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; t: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-line p-0.5">
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => (tick(), onChange(o.v))}
          className={`min-h-8 min-w-12 rounded px-3 text-xs font-semibold ${value === o.v ? 'seg-on bg-text text-bg' : 'text-label transition-colors'}`}
        >
          {o.t}
        </button>
      ))}
    </div>
  )
}
