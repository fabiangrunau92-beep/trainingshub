import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useBody, useIntervals, useProfile } from '../../api/queries'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { weightClass, ZONE_LABEL, type WeightZone } from '../../utils/weightClass'
import { Card } from '../Card'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const n0 = (v: number) => String(v).replace('.', ',')
const COLOR: Record<WeightZone, string> = { under: colors.recYellow, normal: colors.recGreen, over: colors.recYellow, obese1: colors.recRed, obese2: colors.recRed, obese3: colors.recRed }

/** Skala von BMI 15 bis 40; Ziffern nur an den Grenzen */
const LO = 15
const HI = 40
const at = (v: number) => (Math.min(HI, Math.max(LO, v)) - LO) / (HI - LO)
const BANDS = [[15, 18.5, colors.recYellow], [18.5, 25, colors.recGreen], [25, 30, colors.recYellow], [30, 40, colors.recRed]] as const

function Scale({ bmi }: { bmi: number }) {
  return (
    <div className="mt-3" role="img" aria-label={`BMI ${f1(bmi)}, Normalbereich 18,5 bis unter 25`}>
      <div className="relative">
        <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full">
          {BANDS.map(([a, b, c]) => (
            <span key={a} style={{ width: `${(at(b) - at(a)) * 100}%`, background: c, opacity: bmi >= a && (bmi < b || b === HI) ? 1 : 0.35 }} />
          ))}
        </div>
        <span className="absolute top-[-4px] h-[18px] w-1 -translate-x-1/2 rounded-full border border-bg bg-text" style={{ left: `${at(bmi) * 100}%` }} aria-hidden />
      </div>
      <div className="relative mt-1.5 h-4 text-[12px] leading-4 text-label" aria-hidden>
        {[18.5, 25, 30].map((v) => (
          <span key={v} className="num absolute -translate-x-1/2 font-normal" style={{ left: `${at(v) * 100}%` }}>{n0(v)}</span>
        ))}
      </div>
    </div>
  )
}

/** Fitness → Körper und Analyse des Gewichts: zu viel oder nicht, und wie viel */
export function WeightClassCard() {
  const date = useUi((s) => s.date)
  const b = useBody(date)
  const { data } = useIntervals()
  const { data: prof } = useProfile()
  const own = useSettings((s) => s.manual.heightCm)
  const height = own ?? prof?.heightCm ?? null
  const day = isoDay(date)
  // letzter gemessener Bauchumfang, höchstens ein halbes Jahr alt
  const waist = useMemo(() => {
    const from = new Date(Date.parse(day) - 182 * 86400000).toISOString().slice(0, 10)
    let r: { date: string; v: number } | null = null
    for (const w of data?.wellness ?? []) if (w.abdomen && w.date <= day && w.date >= from && (!r || w.date > r.date)) r = { date: w.date, v: w.abdomen }
    return r?.v ?? null
  }, [data, day])
  const w = weightClass(b?.weight, height, b?.age)
  if (b?.weight == null || (b.age != null && b.age < 18)) return null
  if (!w)
    return (
      <Card title="Gewicht zur Größe">
        <p className="text-[13.5px] leading-snug">Ob dein Gewicht passt, hängt von deiner Körpergröße ab, und die fehlt noch. Trag sie in den Einstellungen unter „Ich“ ein.</p>
      </Card>
    )
  const c = COLOR[w.zone]
  const over = w.off > 0
  const waistOk = waist != null && waist < w.waistMax
  return (
    <Card title="Gewicht zur Größe" info={<p>Der BMI ist dein Gewicht geteilt durch die Körpergröße in Metern zum Quadrat. Quellen: WHO, S3-Leitlinie Adipositas 2024{w.off >= 0 && w.bmi < 35 ? ', NICE 2025' : ''}{over ? ', Garthe 2011' : ''}</p>}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-xl font-bold">{w.off === 0 ? 'Im Normalbereich' : `${f1(Math.abs(w.off))} kg ${over ? 'zu viel' : 'zu wenig'}`}</p>
        <p className="text-[13px] font-semibold whitespace-nowrap" style={{ color: c }}>
          {w.off === 0 ? '' : `${ZONE_LABEL[w.zone]} · `}BMI {f1(w.bmi)}
        </p>
      </div>
      <Scale bmi={w.bmi} />
      <div className="mt-2 space-y-2 text-[13.5px] leading-snug">
        {over ? (
          <p>
            Bei deiner Größe endet der Normalbereich bei {f1(w.max)} kg.
            {w.step != null ? ` Ein gutes erstes Ziel sind ${f1(w.step)} kg weniger, denn schon 5 % gelten als bedeutsam für die Gesundheit.` : ' Bis dahin ist es also nicht mehr weit.'}
          </p>
        ) : w.off < 0 ? (
          <p>Bei deiner Größe beginnt der Normalbereich bei {f1(w.min)} kg. Nimm also nicht weiter ab und lass ärztlich klären, woran es liegt, wenn das ungewollt ist.</p>
        ) : (
          <p>Du musst nicht abnehmen, denn bei deiner Größe reicht der Normalbereich von {f1(w.min)} bis {f1(w.max)} kg.</p>
        )}
        {over && (
          <p>
            Nimm höchstens etwa {f1(w.perWeek!)} kg pro Woche ab, damit möglichst wenig Muskelmasse verloren geht. Bis zum Normalbereich dauert es so mindestens {w.weeks === 1 ? 'eine Woche' : `${w.weeks} Wochen`}.
          </p>
        )}
        {w.off >= 0 && w.bmi < 35 && (
          <p className="text-label">
            {waist != null
              ? `Der BMI unterscheidet nicht zwischen Muskeln und Fett, deshalb zählt auch dein Bauchumfang. Mit ${n0(waist)} cm liegt er ${waistOk ? 'unter' : 'nicht unter'} der Hälfte deiner Größe (${n0(w.waistMax)} cm)${waistOk ? ', und das ist günstig.' : ', und das spricht für zu viel Bauchfett.'}`
              : `Der BMI unterscheidet nicht zwischen Muskeln und Fett. Miss deshalb auch deinen Bauchumfang, er sollte unter ${n0(w.waistMax)} cm liegen, also unter der Hälfte deiner Größe. Eintragen kannst du ihn auf der Startseite über das Plus.`}
          </p>
        )}
      </div>
    </Card>
  )
}
