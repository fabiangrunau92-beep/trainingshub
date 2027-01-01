import { success, tick } from '../../lib/haptics'
import { useFeelLog } from '../../store/feelStore'
import { MIN_SIDE, mean } from '../../utils/feelModel'
import { Card } from '../Card'
import { Fold, Rows } from '../Findings'
import type { FeelBrain } from './useFeel'

const f1 = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}`
/** Nachfrage zu einem Rat, den keine Uhr nachprüfen kann */
export function FollowUp({ b }: { b: FeelBrain }) {
  const setDid = useFeelLog((s) => s.setDid)
  const p = b.advice.pending
  if (!p) return null
  return (
    <div data-follow className="mt-3 border-t border-line pt-3">
        <p className="mb-3 text-[15px] leading-snug font-semibold">{p.ask}</p>
        <div className="grid grid-cols-2 gap-1.5">
          {([['Ja', 1], ['Nein', 0]] as const).map(([t, v]) => <button key={t} type="button" onClick={() => (v ? success() : tick(), setDid(p.id, v))} className="min-h-11 rounded-md border border-line text-[13px] font-semibold active:bg-line">{t}</button>)}
        </div>
    </div>
  )
}

/** Haben die Ratschläge geholfen? */
export function AdviceCheckCard({ b }: { b: FeelBrain }) {
  const l = b.advice.stats
  const say = (x: (typeof l)[number]) => (x.clear === 1 ? 'Hilft dir klar' : x.clear === -1 ? 'Danach ging es dir klar schlechter als ohne' : x.did.length < MIN_SIDE || x.not.length < MIN_SIDE ? `${x.did.length}-mal befolgt, ${x.not.length}-mal nicht` : 'Kein klarer Unterschied')
  return (
    <Card title="Haben meine Ratschläge geholfen?">
      {!l.length && <p className="text-[14px] leading-snug text-label">Ich prüfe, ob du einen Rat befolgt hast und wie es dir am nächsten Tag ging. Dafür brauche ich Eingaben an zwei Tagen hintereinander.</p>}
      <div className="space-y-2">
        {l.map((x) => (
          <Fold key={x.key} id={`advice-${x.key}`} title={x.t} text={say(x)}>
            <Rows rows={[[`Befolgt, ${x.did.length}-mal`, x.did.length ? `${f1(mean(x.did))} Stufen` : '–'], [`Nicht befolgt, ${x.not.length}-mal`, x.not.length ? `${f1(mean(x.not))} Stufen` : '–']]} />
            <p className="mt-2 text-[12px] text-label">Veränderung deines Gefühls bis zum nächsten Tag. Eine klare Aussage gibt es frühestens ab {MIN_SIDE} Tagen je Seite. Ob du den Rat befolgt hast, lese ich aus Schlaf und Training ab, bei Essen und Stress frage ich nach.</p>
          </Fold>
        ))}
      </div>
    </Card>
  )
}
