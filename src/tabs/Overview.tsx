import { Card, Skeleton } from '../components/Card'
import { colors } from '../theme/tokens'

const RINGS = [
  { label: 'Schlaf', color: colors.sleep },
  { label: 'Erholung', color: colors.recGreen },
  { label: 'Belastung', color: colors.strain },
]

export function Overview() {
  return (
    <div className="space-y-3">
      <Card>
        <div className="grid grid-cols-3 gap-2">
          {RINGS.map((r) => (
            <div key={r.label} className="flex flex-col items-center gap-2">
              <div className="aspect-square w-full max-w-[104px] rounded-full border-[7px]" style={{ borderColor: `${r.color}33` }} />
              <span className="label">{r.label}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Coach">
        <Skeleton className="mb-2 h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </Card>
      <div className="grid grid-cols-2 gap-3">
        {['HRV', 'Ruhepuls', 'Atemfrequenz', 'Schlafdauer'].map((t) => (
          <Card key={t} title={t}>
            <Skeleton className="h-7 w-20" />
          </Card>
        ))}
      </div>
      <p className="px-1 text-center text-xs text-label">Ringe, Coach und Kacheln kommen in Paket 3, Daten in Paket 2.</p>
    </div>
  )
}
