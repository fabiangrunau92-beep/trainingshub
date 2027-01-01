import { ENERGY_INFO, EnergyCourse } from './EnergyCourse'
import { useShallow } from 'zustand/react/shallow'
import { useEffect, type ReactNode } from 'react'
import { isoDay } from '../api/intervals'
import { useBody, useDayMetrics, useHealthspan, useIntervals, useReadiness } from '../api/queries'
import { athleteRank, MIN_N, peers } from '../utils/vo2train'
import { LEVEL_LABEL, type Readiness } from '../utils/readiness'
import { QUALITY_LABEL, SOURCE_LABEL, type QualityInfo, type Source } from '../utils/quality'
import { de1, hm, hoursDe } from '../lib/format'
import { useUi, type InfoKey, type TabId } from '../store/uiStore'
import type { MetricId } from '../lib/metricDefs'
import { colors, recoveryColor } from '../theme/tokens'
import { addDaysIso, type DayMetrics } from '../utils/biometricsEngine'
import type { BodyMetrics } from '../api/queries'
import { AgeBadge, BatteryScene, FlameScene, HeartScene, MoonScene, SummitScene } from './Illustrations'
import { InfoLine } from './Info'
import { Sheet } from './Sheet'
import { Vo2Compare } from './Vo2Compare'

interface Info {
  title: string
  art: ReactNode
  value: string
  unit?: string
  color?: string
  facts: [string, string][]
  text: string[]
  tab?: TabId
  source: Source
  quality?: QualityInfo
}

const dmy = (iso: string) => iso.split('-').reverse().join('.')
const f0 = (v: number | null | undefined, u = '') => (v == null ? '–' : `${Math.round(v)}${u}`)
const zTxt = (z: number | null) => (z == null ? '–' : `${z >= 0 ? '+' : '−'}${de1(Math.abs(z))} σ`)

const ANALYSIS: Partial<Record<InfoKey, MetricId>> = { recovery: 'recovery', sleep: 'sleepPct', strain: 'strain', hrv: 'hrv', rhr: 'rhr', sleepDur: 'sleepH', weight: 'weight', points: 'ctl', resp: 'respiration', spo2: 'spO2' }

function build(k: InfoKey, m: DayMetrics | null, b: BodyMetrics | null, r: Readiness | null, hs: ReturnType<typeof useHealthspan> = null, dupes = 0): Info {
  const rc = m?.recovery != null ? recoveryColor(m.recovery) : colors.label
  switch (k) {
    case 'recovery':
      return {
        source: 'S',
        quality: m?.quality.recovery,
        title: 'Erholung',
        art: <HeartScene color={rc} />,
        value: f0(m?.recovery),
        unit: '%',
        color: rc,
        facts: [
          ['HRV heute', `${f0(m?.hrv)} ms (${zTxt(m?.hrvZ ?? null)})`],
          ['Ruhepuls heute', `${f0(m?.restingHR)} bpm (${zTxt(m?.rhrZ ?? null)})`],
          ['Schlafleistung', f0(m?.sleepPct, ' %')],
          ['Basis', m?.hrvBase ? `${m.hrvBase.n} Vortage${m.hrvBase.building ? ' (im Aufbau)' : ''}` : 'zu wenig Daten'],
        ],
        text: [
          'Der Erholungswert ist eine Schätzung, wie gut heute Belastung passt. Er vergleicht HRV und Ruhepuls von heute mit deinem eigenen 30-Tage-Normal und bezieht den Schlaf ein.',
          'Grün (67–99 %): auch harte Einheiten passen. Gelb (34–66 %): eher moderat trainieren. Rot (1–33 %): eher ruhig machen. Die Grenzen sind Regeln dieser App. Solche Gesamtwerte sind wissenschaftlich kaum geprüft (Doherty 2025), dein Gefühl zählt deshalb mehr.',
          `Gewichtung${m?.factors.length ? ` an diesem Tag: ${m.factors.map((f) => `${f.label} ${Math.round(f.weight * 100)} %`).join(', ')}` : ': HRV 50 %, Ruhepuls 35 %, Schlaf 15 %'}. Höhere HRV und niedrigerer Ruhepuls als normal heben den Wert.`,
        ],
        tab: 'recovery',
      }
    case 'sleep':
      return {
        source: 'B',
        quality: m?.quality.sleep,
        title: 'Schlafleistung',
        art: <MoonScene />,
        value: f0(m?.sleepPct),
        unit: '%',
        color: colors.sleep,
        facts: [
          ['Geschlafen', `${hm(m?.sleepSecs)} h`],
          ['Bedarf', m ? hoursDe(m.need.totalH) : '–'],
          ['davon Belastung gestern', m ? hoursDe(m.need.strainH) : '–'],
          ['Schlafqualität (Uhr)', b?.sleepQuality != null ? ['', 'sehr gut', 'gut', 'mäßig', 'schlecht'][b.sleepQuality] ?? '–' : 'nicht geliefert'],
        ],
        text: [
          'Schlafleistung = geschlafene Zeit geteilt durch deinen Bedarf, höchstens 100 %.',
          'Der Bedarf startet bei 8 Stunden. Je anstrengender der Vortag war, desto mehr kommt dazu (0,05 h pro Tageslast-Punkt aus Training). Maximal 10 Stunden. Schlafschuld zählt nicht doppelt: Sie steckt nur im Schlafkonto.',
          'Ab 85 % zählt die Nacht als ausreichend.',
        ],
        tab: 'sleep',
      }
    case 'strain':
      return {
        source: 'B',
        quality: m?.quality.strain,
        title: 'Tageslast',
        art: <FlameScene />,
        value: m ? de1(m.strain) : '–',
        unit: '/ 21',
        color: colors.strain,
        facts: [
          ['Ziel heute', m?.target ? `${de1(m.target[0])}–${de1(m.target[1])}` : 'braucht Erholungswert'],
          ['Last aus Schritten', m ? String(Math.round(m.stepLoad)) : '–'],
          ['Skala', '0 leicht · 10 mittel · 14+ hart · 18+ sehr hart'],
        ],
        text: [
          'Die Tageslast sagt, wie stark dein Herz-Kreislauf heute gefordert war, durch Sport und durch Schritte im Alltag: unter 5 ist ein ruhiger Tag, um 7 eine lockere Stunde, um 10 bis 11 eine Stunde an deiner Schwelle, ab 14 ein sehr harter Tag, ab 18 extrem. Die Skala geht bis 21. Die Skala ist logarithmisch: je höher du schon bist, desto mehr Training braucht der nächste Punkt.',
          'Berechnung: 6,2 × ln(1 + Last ÷ 22). Die Last einer Einheit kommt aus Intervals.icu, sonst aus der Zeit in den Herzfrequenz-Zonen. Dazu kommen 2 Punkte je 1.000 Schritte. Schritte aus aufgezeichneten Läufen und Spaziergängen werden vorher abgezogen.',
          'Das Ziel richtet sich nach deiner Erholung und deiner Fitness (CTL): an grünen Tagen das 1,5- bis 2,5-Fache deiner CTL, an gelben das 0,75- bis 1,5-Fache, an roten weniger. Erst das Ergebnis wird mit der Formel oben auf die Skala bis 21 umgerechnet.',
        ],
        tab: 'strain',
      }
    case 'hrv':
      return {
        source: m?.hrv != null ? 'I' : 'NA',
        title: 'Herzfrequenzvariabilität',
        art: <HeartScene color={colors.recGreen} />,
        value: f0(m?.hrv),
        unit: 'ms',
        color: colors.recGreen,
        facts: [
          ['Dein Normal (30 Tage)', m?.hrvBase ? `${f0(m.hrvBase.mean)} ± ${f0(m.hrvBase.sd)} ms` : '–'],
          ['Abweichung', zTxt(m?.hrvZ ?? null)],
          ['Messmethode', m?.hrvMethod === 'sdnn' ? 'SDNN (nicht mit rMSSD vergleichbar)' : m?.hrvMethod === 'rmssd' ? 'rMSSD' : '–'],
          ['7-Tage-Schnitt', m?.hrvTrend ? `${f0(m.hrvTrend.avg7)} ms (${m.hrvTrend.status === 'below' ? 'unter' : m.hrvTrend.status === 'above' ? 'über' : 'im'} Normalbereich ${f0(m.hrvTrend.low)}–${f0(m.hrvTrend.high)})` : 'braucht mehr Messtage'],
        ],
        text: [
          `Die HRV misst, wie stark die Abstände zwischen deinen Herzschlägen in Ruhe schwanken (${m?.hrvMethod === 'sdnn' ? 'SDNN' : 'rMSSD'}, von deiner Uhr). Eine höhere HRV ist meist ein gutes Zeichen, sie kann nach sehr viel Training aber auch steigen (Le Meur 2013).`,
          'Wichtig ist nicht der absolute Wert, sondern der Vergleich mit deinem eigenen Normal. Liegt sie mehrere Tage deutlich darunter, können zum Beispiel Stress, Krankheit, Alkohol oder viel Training dahinterstecken.',
          `Der 7-Tage-Schnitt (aus ln ${m?.hrvMethod === 'sdnn' ? 'SDNN' : 'rMSSD'}) ist aussagekräftiger als ein einzelner Tag. Der Normalbereich ist dein 30-Tage-Mittel ± 0,5 Standardabweichungen; Ausreißer werden vorher entfernt.`,
        ],
        tab: 'recovery',
      }
    case 'rhr':
      return {
        source: 'I',
        title: 'Ruhepuls',
        art: <HeartScene color={colors.recRed} />,
        value: f0(m?.restingHR),
        unit: 'bpm',
        color: colors.recRed,
        facts: [
          ['Dein Normal (30 Tage)', m?.rhrBase ? `${f0(m.rhrBase.mean)} ± ${f0(m.rhrBase.sd)} bpm` : '–'],
          ['Abweichung', zTxt(m?.rhrZ ?? null)],
        ],
        text: [
          'Dein Puls in Ruhe, so wie ihn die Uhr misst. Ein Wert über deinem Normal kann von Ermüdung, einem beginnenden Infekt, Hitze oder Alkohol kommen.',
          'Langfristig sinkt der Ruhepuls oft mit besserer Ausdauer.',
        ],
        tab: 'recovery',
      }
    case 'resp':
      return {
        source: m?.respiration != null ? 'I' : 'NA',
        title: 'Atemfrequenz',
        art: <MoonScene />,
        value: m?.respiration != null ? de1(m.respiration) : '–',
        unit: '/min',
        color: colors.strain2,
        facts: [],
        text: ['Atemzüge pro Minute im Schlaf. Der Wert ist bei dir meist sehr stabil. Ein deutlicher Anstieg kann viele Gründe haben, auch einen Infekt oder einen Messfehler.'],
        tab: 'recovery',
      }
    case 'spo2':
      return {
        source: m?.spO2 != null ? 'I' : 'NA',
        title: 'Sauerstoffsättigung',
        art: <HeartScene color={colors.sleep} />,
        value: f0(m?.spO2),
        unit: '%',
        color: colors.sleep,
        facts: [],
        text: ['Anteil des mit Sauerstoff beladenen Hämoglobins im Schlaf. Normal sind 95–100 %. Uhren messen das ungenau, achte eher auf Ausreißer.'],
        tab: 'recovery',
      }
    case 'sleepDur':
      return {
        source: 'I',
        title: 'Schlafdauer',
        art: <MoonScene />,
        value: hm(m?.sleepSecs),
        unit: 'h',
        color: colors.sleep,
        facts: [['Bedarf', m ? hoursDe(m.need.totalH) : '–']],
        text: ['Gesamte Schlafzeit der Nacht laut Uhr. Der Vergleich darunter zeigt die Abweichung zu deinem 30-Tage-Schnitt.'],
        tab: 'sleep',
      }
    case 'energy':
      return {
        source: 'S',
        quality: m?.quality.recovery,
        title: 'Energie-Akku',
        art: <BatteryScene level={b?.energy ?? null} size={120} />,
        value: f0(b?.energy),
        unit: '%',
        color: colors.recGreen,
        facts: [],
        text: ENERGY_INFO,
      }
    case 'weight':
      return {
        source: b?.weight != null ? 'I' : 'NA',
        title: 'Gewicht',
        art: <SummitScene size={110} progress={0.5} />,
        value: b?.weight != null ? de1(b.weight) : '–',
        unit: 'kg',
        color: colors.text,
        facts: [['Quelle', 'letzte Messung in Intervals.icu, sonst Profil oder eigene Angabe']],
        text: ['Das Gewicht geht in die VO2max-Schätzung aus der Radleistung und damit ins Fitness-Alter ein. Fehlt es, kannst du es in den Einstellungen unter Profil eintragen.'],
      }
    case 'fitAge':
      return {
        source: hs ? 'S' : 'NA',
        title: 'Fitness-Alter',
        art: <AgeBadge size={110} />,
        value: hs ? de1(hs.fitnessAge) : '–',
        unit: 'Jahre',
        color: colors.recGreen,
        facts: hs
          ? [
              ['Echtes Alter', `${hs.age} Jahre`],
              ['Unterschied', `${de1(Math.abs(hs.ageDelta))} Jahre ${hs.ageDelta <= 0 ? 'jünger' : 'älter'}`],
              ['VO2max', b?.vo2.list.some((e) => e.key === 'watch') ? `${de1(b.vo2.best ?? 0)} ml/kg/min ${b.vo2.list[0].name === 'Aus dem Labor' ? 'aus dem Labor' : 'von der Uhr'}` : b?.vo2Train ? `${f0(b.vo2Train.value)}, geschätzt` : 'grob geschätzt'],
            ]
          : [['Es fehlt', b?.missing.join(', ') || 'Daten']],
        text: [
          'Schätzung, kein biologisches Alter. Überall in der App dieselbe Rechnung: Schlaf, Regelmäßigkeit, Schritte, lockeres und hartes Ausdauertraining, Krafttraining, VO2max, Ruhepuls und fettfreie Masse der letzten Monate, gewichtet nach großen Bevölkerungsstudien zur Lebenserwartung.',
          'Der Ruhepuls zählt nur einmal: Fehlt eine VO2max von der Uhr, wird sie aus deinen Einheiten geschätzt, nicht aus dem Ruhepuls allein.',
        ],
      }
    case 'readiness':
      return {
        title: 'Trainingsbereitschaft',
        source: r ? 'S' : 'NA',
        quality: r?.quality,
        art: <FlameScene />,
        value: f0(r?.score),
        unit: '/ 100',
        color: r ? (r.level === 'high' ? colors.recGreen : r.level === 'normal' ? colors.strain : r.level === 'reduced' ? colors.recYellow : colors.recRed) : colors.label,
        facts: r ? [['Einschätzung', LEVEL_LABEL[r.level]], ...r.parts.map((p) => [`${p.label} (${Math.round(p.weight * 100)} %)`, `${p.score} / 100`] as [string, string])] : [['Es fehlt', 'Erholungswert (HRV oder Ruhepuls)']],
        text: [
          'Schätzt, ob heute eher eine intensive, normale oder lockere Einheit passt. Eigene Berechnung, keine Diagnose.',
          'Gewichtung: Erholung 65 %, Form aus Intervals (Fitness − Ermüdung) 35 %. HRV, Ruhepuls und Schlaf stecken schon in der Erholung, die Last der letzten Tage in der Form – nichts zählt doppelt.',
          'Bei roter Erholung, oder wenn der HRV-Trend unter deinem Normalbereich liegt und die Erholung nicht grün ist, zeigt die App nie „intensiv“ oder „normal“, auch wenn die Form gut ist.',
          'Stufen: ab 75 intensiv möglich, 55–74 normal, 35–54 reduziert, darunter Regeneration.',
        ],
        tab: 'recovery',
      }
    case 'vo2': {
      const v = b?.vo2
      const way = v?.list[0]?.key
      const t = b?.vo2Train
      const old = b?.vo2Watch
      const sure = way === 'watch' || way === 'train' ? v!.best : null
      const all = peers(sure, b?.age ?? null, b?.sex ?? 'M')
      const rank = b && athleteRank(sure, b.age, b.sex, t?.way ?? 'ride')
      return {
        source: way === 'watch' ? 'I' : 'S',
        title: 'VO₂max',
        art: <HeartScene color={colors.strain2} />,
        value: f0(sure),
        unit: 'ml/kg/min',
        color: colors.strain2,
        facts: [
          ...(way === 'train' && t ? [['Wahrscheinlich zwischen', `${f0(t.value - t.half)} und ${f0(t.value + t.half)}`], ['Letzte 6 Wochen', `${t.n} Einheiten`]] as [string, string][] : way === 'watch' ? v!.list.map((e): [string, string] => [e.name, de1(e.value)]) : [['Einheiten mit sauberem Puls', `${b?.vo2Clean ?? 0} von ${MIN_N}`]] as [string, string][]),
          ...(old && way !== 'watch' ? [[`Letzter Uhrwert (${dmy(old.date)})`, f0(old.value)] as [string, string]] : []),
        ],
        text: [
          'Die VO₂max sagt, wie viel Sauerstoff dein Körper bei voller Belastung aufnehmen kann. Je höher, desto besser die Ausdauer.',
          ...(way === 'watch'
            ? [v!.list[0].name === 'Aus dem Labor' ? 'Das ist dein Laborwert aus den Einstellungen.' : `Der Wert kommt von deiner Uhr, zuletzt am ${dmy(old!.date)}. Nach 30 Tagen ohne neuen Uhrwert rechnet die App selbst.`]
            : way === 'train' && t
              ? [
                  'Die App rechnet aus Watt und Gewicht oder aus dem Lauftempo aus, wie viel Sauerstoff eine Einheit gebraucht hat, und teilt das durch die Auslastung deines Herzens. Es zählt die Mitte aus den letzten Einheiten. Einheiten, in denen der Pulsmesser länger ausfiel, zählen nicht.',
                  t.cal
                    ? `Das Ergebnis ist an ${t.cal} Einheiten mit den Werten deiner früheren Uhr abgeglichen. Im Rückblick auf 2026 lag die Rechnung im Schnitt 3 Punkte neben der Uhr, meist höchstens 5.`
                    : 'Ohne Werte einer Uhr zum Abgleichen kann eine solche Schätzung um rund 10 Punkte danebenliegen.',
                  'Genau misst nur ein Labor. Ein neuer Pulsgurt, ein anderer Wattmesser oder ein Infekt verschieben den Wert ebenfalls.',
                ]
              : ['Für eine Schätzung braucht es in 6 Wochen drei Läufe oder Radfahrten mit sauberem Puls. Einheiten, in denen der Pulsmesser länger ausfiel, zählen nicht, denn ein falscher Puls ergibt eine falsche VO₂max.']),
          ...(rank ? [`Verglichen wird mit ${rank.n.toLocaleString('de-DE')} ${rank.way === 'ride' ? 'Radsportlern' : 'Läufern'}${b!.sex === 'F' ? ' (Frauen)' : ''}, deren VO₂max im Labor gemessen wurde (Wiecha 2023). ${b!.sex === 'M' ? 'Sie waren im Schnitt 36 bis 37 Jahre alt. ' : ''}Nach einzelnen Jahrgängen getrennt gibt die Studie die Werte nicht an.`] : []),
          ...(all ? [`Die Werte für alle ${b!.sex === 'M' ? 'Männer' : 'Frauen'} zwischen ${all.from} und ${all.from + 9} stammen von gesunden Menschen in den USA, gemessen auf dem Laufband (FRIEND 2015). Auf dem Rad fallen Werte meist etwas niedriger aus.`] : []),
        ],
        tab: 'age',
      }
    }
    case 'points':
      return {
        source: 'I',
        title: 'Fitnesspunkte',
        art: <SummitScene size={120} progress={b?.points ? b.points.points / Math.max(1, b.points.peak) : 0.5} />,
        value: f0(b?.points?.points),
        unit: 'Punkte',
        color: colors.strain2,
        facts: b?.points
          ? [
              ['Seit gestern', `${b.points.day != null && b.points.day >= 0 ? '+' : ''}${b.points.day != null ? de1(b.points.day) : '–'}`],
              ['Seit 7 Tagen', `${b.points.week != null && b.points.week >= 0 ? '+' : ''}${b.points.week ?? '–'}`],
              ['In 7 Tagen ohne Training', String(b.points.restIn7)],
              ['Hoch (42 Tage)', String(b.points.peak)],
              ['Ermüdung (ATL)', f0(b.atl)],
              ...(dupes ? ([['Doppelte Aufnahmen abgezogen', String(dupes)]] as [string, string][]) : []),
              ['Form (CTL − ATL)', b.ctl != null && b.atl != null ? String(Math.round(b.ctl) - Math.round(b.atl)) : '–'],
              ['Ramp Rate', b.rampRate != null ? `${de1(b.rampRate)} / Woche` : '–'],
              ['eFTP (Rad)', b.eftp != null ? `${Math.round(b.eftp)} W` : '–'],
              ['FTP (Einstellung)', b.ftp != null ? `${Math.round(b.ftp)} W` : '–'],
            ]
          : [],
        text: [
          'Wie die Fitness bei Strava: Jedes Training bringt Punkte, abhängig von der Last. Ohne Training verlierst du sie langsam wieder.',
          'Technisch ist das die Fitness (CTL) aus Intervals.icu: ein gewichteter Schnitt deiner Trainingslast über etwa 6 Wochen. Eine Woche Pause kostet rund 15 %.',
          'Wichtig: Die Punkte zeigen, wie viel du trainierst, nicht wie leistungsfähig du bist. Ob das Training wirkt, zeigt die Karte „Wirkt dein Training?“ (Tempo und Watt bei gleichem Puls).',
        ],
        tab: 'strain',
      }
  }
}

export function InfoSheet() {
  const { info, openInfo, date, openAnalysis } = useUi(useShallow((s) => ({ info: s.info, openInfo: s.openInfo, date: s.date, openAnalysis: s.openAnalysis })))
  const m = useDayMetrics(date)
  const b = useBody(date)
  const hs = useHealthspan(date)
  const day = isoDay(date)
  const dupes = useIntervals().data?.removed?.filter((x) => x.load > 0 && x.date <= day && x.date > addDaysIso(day, -180)).length ?? 0
  const r = useReadiness(date)
  const direct = useUi((s) => s.infoDirect)
  // Antippen = zuerst Datentrainer-Analyse; die Erklärung gibt es dort per Knopf
  useEffect(() => {
    if (info && ANALYSIS[info] && !direct) openAnalysis(ANALYSIS[info]!)
  }, [info, direct, openAnalysis])
  const i = info && !(ANALYSIS[info] && !direct) ? build(info, m, b, r, hs, dupes) : null
  const sure = b?.vo2.list.some((e) => e.key === 'watch' || e.key === 'train') ? b.vo2.best : null
  const rank = b && athleteRank(sure, b.age, b.sex, b.vo2Train?.way ?? 'ride')
  const all = b && peers(sure, b.age, b.sex)
  const src = i && `${SOURCE_LABEL[i.source]}${i.quality && i.quality.level !== 'high' ? ` · Daten ${QUALITY_LABEL[i.quality.level].toLowerCase()}` : ''}`
  return (
    <Sheet open={!!i} onClose={() => openInfo(null)} title={i?.title ?? ''}>
      {i && (
        <div>
          <div className="relative -mx-4 -mt-4 mb-4 flex flex-col items-center overflow-hidden bg-gradient-to-b from-line/60 to-transparent px-4 pt-5 pb-3">
            {i.art}
            <p className="num mt-2 text-4xl" style={{ color: i.color }}>
              {i.value}
              {i.unit && <span className="ml-1.5 text-base font-medium text-label">{i.unit}</span>}
            </p>
          </div>
          {direct ? <p className="mb-3 text-center text-xs text-label">{src}</p> : <InfoLine key={info} of={i.title} line={src} className="mb-4">{i.text.map((t) => <p key={t}>{t}</p>)}</InfoLine>}
          {info === 'energy' && (
            <div className="mb-4">
              <EnergyCourse date={date} full />
            </div>
          )}
          {info === 'vo2' && b && sure != null && (rank || all) && <Vo2Compare value={sure} half={b.vo2.list[0].key === 'train' ? (b.vo2Train?.half ?? null) : null} rank={rank} all={all} sex={b.sex} />}
          {i.facts.length > 0 && (
            <dl className="mb-4 divide-y divide-line rounded-lg border border-line">
              {i.facts.map(([k, v]) => {
                const sc = /^(\d+(?:[.,]\d+)?)\s*\/\s*100$/.exec(v)
                const p = sc ? Math.min(100, Number(sc[1].replace(',', '.'))) : null
                return (
                  <div key={k} className="px-3 py-2">
                    <div className="flex items-baseline justify-between gap-3 text-[13px]">
                      <dt className="min-w-0 text-label">{k}</dt>
                      <dd className="num shrink-0 text-right whitespace-nowrap">
                        {sc ? (
                          <>
                            {sc[1]}
                            <span className="text-[12px] font-medium text-label">/100</span>
                          </>
                        ) : (
                          v
                        )}
                      </dd>
                    </div>
                    {p != null && (
                      <div className="mt-1 h-1 rounded bg-line">
                        <div className="h-full rounded" style={{ width: `${p}%`, background: p >= 67 ? colors.recGreen : p >= 34 ? colors.recYellow : colors.recRed }} />
                      </div>
                    )}
                  </div>
                )
              })}
            </dl>
          )}
          {direct && (
            <>
              <h3 className="label mb-2">Was bedeutet das?</h3>
              <div className="space-y-1.5 border-l-2 pl-3 text-[13px] leading-snug text-text/85" style={{ borderColor: i.color }}>
                {i.text.map((t) => (
                  <p key={t}>{t}</p>
                ))}
              </div>
            </>
          )}
          {ANALYSIS[info!] && (
            <button type="button" className="mt-5 min-h-12 w-full rounded-lg font-semibold text-bg active:opacity-80" style={{ background: i.color }} onClick={() => openAnalysis(ANALYSIS[info!]!)}>
              Zurück zur Analyse
            </button>
          )}
        </div>
      )}
    </Sheet>
  )
}
