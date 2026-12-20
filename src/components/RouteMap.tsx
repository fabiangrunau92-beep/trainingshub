import { motion } from 'framer-motion'
import { useRoute } from '../api/queries'
import { colors } from '../theme/tokens'

/** Streckenbild (eigene Vektorgrafik aus GPS) + Höhenprofil */
export function RouteMap({ id }: { id: string }) {
  const { data: r, isLoading } = useRoute(id)
  if (isLoading) return <div className="mb-3 h-40 animate-pulse rounded-xl bg-line/40" />
  if (!r) return null
  const lat0 = r.pts.reduce((s, p) => s + p[0], 0) / r.pts.length
  const kx = Math.cos((lat0 * Math.PI) / 180)
  const xs = r.pts.map((p) => p[1] * kx)
  const ys = r.pts.map((p) => -p[0])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const W = 320
  const H = 170
  const pad = 12
  const sc = Math.min((W - 2 * pad) / (x1 - x0 || 1), (H - 2 * pad) / (y1 - y0 || 1))
  const ox = (W - (x1 - x0) * sc) / 2
  const oy = (H - (y1 - y0) * sc) / 2
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${(ox + (x - x0) * sc).toFixed(1)},${(oy + (ys[i] - y0) * sc).toFixed(1)}`).join('')
  const s = d.split('L')[0].slice(1).split(',').map(Number)
  const e = [ox + (xs.at(-1)! - x0) * sc, oy + (ys.at(-1)! - y0) * sc]
  const amin = Math.min(...r.alt)
  const amax = Math.max(...r.alt)
  const alt = r.alt.length > 1 ? r.alt.map((v, i) => `${(i / (r.alt.length - 1)) * W},${36 - ((v - amin) / (amax - amin || 1)) * 30}`).join(' ') : null
  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-line bg-[radial-gradient(circle_at_30%_20%,color-mix(in_srgb,var(--color-strain)_10%,transparent),transparent_60%)]">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-label="Strecke">
        <defs>
          <pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M16 0H0V16" fill="none" stroke={colors.line} strokeWidth=".5" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#grid)" opacity=".6" />
        <path d={d} fill="none" stroke={colors.strain} strokeOpacity=".25" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" />
        <motion.path d={d} fill="none" stroke={colors.strain} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: 'easeInOut' }} />
        <circle cx={s[0]} cy={s[1]} r="4" fill={colors.recGreen} stroke={colors.card} strokeWidth="1.5" />
        <circle cx={e[0]} cy={e[1]} r="4" fill={colors.recRed} stroke={colors.card} strokeWidth="1.5" />
      </svg>
      {alt && (
        <svg viewBox={`0 0 ${W} 40`} preserveAspectRatio="none" className="block h-10 w-full" aria-label={`Höhenprofil ${Math.round(amin)}–${Math.round(amax)} m`}>
          <polygon points={`0,40 ${alt} ${W},40`} fill={colors.strain} fillOpacity=".18" />
          <polyline points={alt} fill="none" stroke={colors.strain} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </div>
  )
}
