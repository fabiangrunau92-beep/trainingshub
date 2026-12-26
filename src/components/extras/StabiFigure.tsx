import { colors } from '../../theme/tokens'
import { skeleton, type Exercise } from '../../utils/stabi'

const pts = (l: [number, number][]) => l.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')
const loop = { dur: '3.6s', repeatCount: 'indefinite', calcMode: 'spline', keyTimes: '0;0.4;0.55;0.95;1', keySplines: '.4 0 .2 1;0 0 1 1;.4 0 .2 1;0 0 1 1' } as const
const cycle = (a: string, b: string) => [a, b, b, a, a].join(';')

/** Bewegung als Strichfigur: im Ablauf bewegt, in der Liste steht die Endhaltung */
export function StabiFigure({ ex, mirror = false, move = false, className = '' }: { ex: Exercise; mirror?: boolean; move?: boolean; className?: string }) {
  const a = skeleton(ex.a)
  const b = skeleton(ex.b)
  const top = -14
  return (
    <svg viewBox={`4 ${top} 112 ${78 - top}`} className={className} style={mirror ? { transform: 'scaleX(-1)' } : undefined} aria-hidden>
      <line x1="6" x2="114" y1="77" y2="77" stroke={colors.line} strokeWidth="2" strokeLinecap="round" />
      {ex.wall != null && <line x1={ex.wall} x2={ex.wall} y1="-12" y2="77" stroke={colors.line} strokeWidth="2.5" strokeLinecap="round" />}
      {b.lines.map((l, i) => (
        <polyline key={i} points={pts(l)} fill="none" stroke={i < 2 ? colors.label : i === 2 ? colors.text : colors.strain} strokeOpacity={i < 2 ? 0.6 : 1} strokeWidth={i === 2 ? 7.5 : 5} strokeLinecap="round" strokeLinejoin="round">
          {move && <animate attributeName="points" values={cycle(pts(a.lines[i]), pts(l))} {...loop} />}
        </polyline>
      ))}
      <circle cx={b.head[0]} cy={b.head[1]} r="5.8" fill={colors.text}>
        {move && <animate attributeName="cx" values={cycle(String(a.head[0]), String(b.head[0]))} {...loop} />}
        {move && <animate attributeName="cy" values={cycle(String(a.head[1]), String(b.head[1]))} {...loop} />}
      </circle>
    </svg>
  )
}
