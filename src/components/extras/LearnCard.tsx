import { Sparkles } from 'lucide-react'
import { useCalib } from '../../store/calibStore'
import { colors } from '../../theme/tokens'
import { BASE_WEIGHTS, MIN_PAIRS } from '../../utils/calibrate'
import { Card } from '../Card'

const pc = (x: number) => `${Math.round(x * 100)} %`
const pc1 = (x: number) => `${(x * 100).toFixed(1).replace('.', ',')} %`
const NAME = { hrv: 'HRV', rhr: 'Ruhepuls', sleep: 'Schlaf' } as const

/** Lernende Erholung: Passt der Erholungswert zu deinen echten Leistungen? */
export function LearnCard() {
  const c = useCalib()
  const keys = ['hrv', 'rhr', 'sleep'] as const
  return (
    <Card title="Lernt dich kennen" action={<Sparkles size={14} className="text-label" aria-hidden />}>
      {c.n < MIN_PAIRS ? (
        <>
          <p className="text-[13px] leading-snug">
            Ich vergleiche deine Erholung mit deiner Effizienz im Training (Leistung je Herzschlag). Gesammelt: <b className="num">{c.n}</b> von {MIN_PAIRS} Trainingstagen mit HRV von deiner jetzigen Uhr.
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-sm bg-line">
            <div className="h-full" style={{ width: `${Math.min(100, (c.n / MIN_PAIRS) * 100)}%`, background: colors.recGreen }} />
          </div>
          <p className="mt-2 text-[11.5px] leading-snug text-label">Bis dahin gilt die Standard-Gewichtung HRV 50 %, Ruhepuls 35 %, Schlaf 15 %. Läufe und Radfahrten ab 20 Minuten zählen. Gelernt wird an älteren Tagen, geprüft an den neuesten – nur wenn es dort besser passt, wird es übernommen.</p>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            {keys.map((k) => (
              <div key={k} className="rounded-md bg-line/50 py-1.5">
                <p className="text-[11px] text-label">{NAME[k]}</p>
                <p className="num text-xl">{pc(c.weights[k])}</p>
                <p className="text-[10.5px] text-label">Standard {pc(BASE_WEIGHTS[k])}</p>
              </div>
            ))}
          </div>
          <p className="mt-2.5 border-l-2 pl-2.5 text-[13px] leading-snug" style={{ borderColor: c.applied ? colors.recGreen : colors.label }}>
            {c.applied ? (
              <>
                Aus {c.n} Trainingstagen gelernt: An deinen erholtesten Tagen warst du <b>{pc1(c.spreadMine ?? 0)}</b> effizienter als an den müdesten
                {c.spreadBase != null && <> (mit Standard-Gewichtung {pc1(c.spreadBase)})</>}. Deine Erholung nutzt jetzt diese Gewichtung.
              </>
            ) : c.spreadBase != null && c.spreadBase > 0 ? (
              <>Aus {c.n} Trainingstagen: Die Standard-Gewichtung passt zu dir. An erholten Tagen warst du {pc1(c.spreadBase)} effizienter als an müden.</>
            ) : (
              <>Aus {c.n} Trainingstagen ist noch kein klarer Zusammenhang zu sehen. Ich bleibe beim Standard und prüfe täglich neu.</>
            )}
          </p>
        </>
      )}
    </Card>
  )
}
