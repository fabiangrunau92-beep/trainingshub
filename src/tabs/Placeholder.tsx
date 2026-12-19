import { Card, Skeleton } from '../components/Card'

export function Placeholder({ title, pkg, items }: { title: string; pkg: number; items: string[] }) {
  return (
    <div className="space-y-3">
      <Card title={title}>
        <div className="mb-4 flex justify-center">
          <div className="h-44 w-44 animate-pulse rounded-full border-[10px] border-line/60" />
        </div>
        <p className="text-sm text-label">Inhalt folgt in Paket {pkg}:</p>
        <ul className="mt-2 space-y-1 text-sm">
          {items.map((i) => (
            <li key={i} className="flex gap-2">
              <span className="text-label">·</span>
              {i}
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((k) => (
          <Card key={k}>
            <Skeleton className="mb-2 h-3 w-16" />
            <Skeleton className="h-7 w-20" />
          </Card>
        ))}
      </div>
    </div>
  )
}
