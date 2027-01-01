/** Alle Werte einer Einheit mit Erklärung und Verlauf der letzten Einheiten derselben Sportart */
import type { ActivityDetail } from '../api/intervals'
import { activityLoad, strainFromLoad, type Activity } from './biometricsEngine'
import { cadenceOf, isFoot, isRide, isRun, paceOf, peers } from './workoutInsights'

export type ValueGroup = 'Umfang' | 'Belastung' | 'Leistung' | 'Puls' | 'Technik' | 'Energie' | 'Bedingungen'

export interface ActValue {
  k: string
  group: ValueGroup
  label: string
  show: string
  /** Bedeutung in 1–2 Sätzen */
  about: string
  /** Vergleich mit den letzten Einheiten (älteste zuerst, letzter Wert = diese Einheit) */
  hist: number[] | null
  compare: string | null
}

const d0 = (v: number) => Math.round(v).toLocaleString('de-DE')
const d1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const d2 = (v: number) => v.toFixed(2).replace('.', ',')
const clock = (sec: number) => { const m = Math.round(sec / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h` }

type F = (a: Activity) => number | null | undefined

export function actValues(a: Activity, all: Activity[], d?: ActivityDetail | null, cleanHr?: number | null): ActValue[] {
  const out: ActValue[] = []
  const prev = peers(a, all, 19)
  const foot = isFoot(a.type)
  const ride = isRide(a.type)
  const run = isRun(a.type)
  /** f = Verlaufswert (nur Felder, die für alle Einheiten vorliegen) */
  const add = (group: ValueGroup, k: string, label: string, v: number | null | undefined, fmt: (v: number) => string, about: string, f?: F, less = 'niedriger', more = 'höher') => {
    if (v == null || !Number.isFinite(v)) return
    let hist: number[] | null = null
    let compare: string | null = null
    if (f) {
      const h = prev.map(f).filter((x): x is number => x != null && Number.isFinite(x) && (x !== 0 || k === 'dec'))
      if (h.length >= 4) {
        hist = [...h].reverse().concat(v)
        const s = [...h].sort((x, y) => x - y)
        const med = s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
        const below = h.filter((x) => x < v).length
        const above = h.filter((x) => x > v).length
        const pos = below === h.length ? `Der höchste Wert der letzten ${h.length + 1} Einheiten` : above === h.length ? `Der niedrigste Wert der letzten ${h.length + 1} Einheiten` : below >= above ? `Höher als bei ${below} der letzten ${h.length} Einheiten` : `Niedriger als bei ${above} der letzten ${h.length} Einheiten`
        const rel = med ? (v - med) / Math.abs(med) : 0
        // Prozentwerte um null: nur der Abstand in Punkten ist sinnvoll
        const gap = v - med
        if (k === 'dec') compare = `${pos}. Üblich sind ${fmt(med)}${Math.abs(gap) < 0.5 ? ', also fast gleich.' : `, hier ${d1(Math.abs(gap))} Punkte ${gap > 0 ? more : less}.`}`
        else compare = `${pos}. Üblich sind ${fmt(med)}${Math.abs(rel) < 0.03 ? ', also fast gleich.' : `, hier ${d0(Math.abs(rel) * 100)} % ${rel > 0 ? more : less}.`}`
      }
    }
    out.push({ k, group, label, show: fmt(v), about, hist, compare })
  }
  const load = activityLoad(a)
  const bad = !!a.hrIssue

  add('Umfang', 'dur', 'Dauer', a.durationSec, clock, 'Zeit in Bewegung, Pausen zählen nicht mit.', (x) => x.durationSec, 'kürzer', 'länger')
  if (d?.elapsedSec && a.durationSec && d.elapsedSec - a.durationSec > 60) add('Umfang', 'elapsed', 'Dauer mit Pausen', d.elapsedSec, clock, 'Vom Start bis zum Ende, einschließlich aller Pausen.')
  if (a.distanceM) add('Umfang', 'dist', 'Distanz', a.distanceM / 1000, (v) => `${d1(v)} km`, 'Zurückgelegte Strecke.', (x) => (x.distanceM ? x.distanceM / 1000 : null), 'kürzer', 'länger')
  if (a.avgSpeed) {
    if (foot) add('Umfang', 'speed', 'Tempo', a.avgSpeed, (v) => `${paceOf(v)} /km`, 'Zeit für einen Kilometer im Schnitt.', (x) => x.avgSpeed, 'langsamer', 'schneller')
    else add('Umfang', 'speed', 'Geschwindigkeit', a.avgSpeed * 3.6, (v) => `${d1(v)} km/h`, d?.indoor ? 'Auf der Rolle berechnet das Programm die Geschwindigkeit aus Watt, Gewicht und Strecke.' : 'Schnitt in Bewegung. Wind, Höhenmeter und Verkehr wirken stark mit.', (x) => (x.avgSpeed ? x.avgSpeed * 3.6 : null), 'langsamer', 'schneller')
  }
  if (d?.gap && foot) add('Umfang', 'gap', 'Tempo auf flach gerechnet', d.gap, (v) => `${paceOf(v)} /km`, 'Rechnet Steigungen heraus. Damit lassen sich hügelige und flache Läufe vergleichen.')
  if (d?.maxSpeed) add('Umfang', 'vmax', foot ? 'Schnellstes Tempo' : 'Höchstgeschwindigkeit', d.maxSpeed, (v) => (foot ? `${paceOf(v)} /km` : `${d1(v * 3.6)} km/h`), 'Kurzer Spitzenwert, bei GPS manchmal ungenau.')
  if (a.elevationM) add('Umfang', 'up', 'Höhenmeter aufwärts', a.elevationM, (v) => `${d0(v)} m`, 'Summe aller Anstiege.', (x) => x.elevationM, 'weniger', 'mehr')
  if (d?.elevationLoss) add('Umfang', 'down', 'Höhenmeter abwärts', d.elevationLoss, (v) => `${d0(v)} m`, 'Bergab arbeiten die Muskeln bremsend, das macht beim Laufen eher Muskelkater als bergauf.')
  if (d?.minAlt != null && d.maxAlt != null) out.push({ k: 'alt', group: 'Umfang', label: 'Höhe über dem Meer', show: `${d0(d.minAlt)}–${d0(d.maxAlt)} m`, about: 'Tiefster und höchster Punkt der Strecke. Spürbar dünner wird die Luft erst ab etwa 1.500 m.', hist: null, compare: null })

  add('Belastung', 'load', 'Trainingslast', load, d0, 'Dauer mal Intensität in einer Zahl. Eine Stunde an deiner Schwelle ergibt 100 Punkte.', (x) => activityLoad(x), 'weniger', 'mehr')
  if (load != null) add('Belastung', 'strain', 'Last auf der Tagesskala', strainFromLoad(load), d1, 'Dieselbe Belastung auf der Skala von 0 bis 21, wie bei der Tageslast.')
  if (load != null) add('Belastung', 'pts', 'Fitnesspunkte', load / 42, (v) => `+${d1(v)}`, 'So viel hebt diese Einheit deinen Fitnesswert (CTL). Ohne Training sinkt er täglich um gut 2 %.')
  if (a.trimp && !bad) add('Belastung', 'trimp', 'TRIMP', a.trimp, d0, 'Belastung allein aus dem Puls berechnet. Praktisch, wenn keine Watt gemessen werden.', (x) => x.trimp, 'weniger', 'mehr')
  if (d?.strainScore) add('Belastung', 'ss', 'Strain Score', d.strainScore, d0, 'Belastungswert von Intervals, der Ausdauer, Tempohärte und Sprint getrennt zählt.')
  if (a.rpe) add('Belastung', 'rpe', 'Gefühlte Anstrengung', a.rpe, (v) => `${d0(v)} von 10`, 'Deine eigene Einschätzung. Liegt sie höher als sonst bei gleicher Last, kann das ein Zeichen für Müdigkeit sein.', (x) => x.rpe)
  if (d?.compliance) add('Belastung', 'comp', 'Plan erfüllt', d.compliance, (v) => `${d0(v)} %`, 'Wie genau die Einheit zur geplanten Einheit in Intervals passt.')

  if (a.avgWatts) add('Leistung', 'watts', 'Durchschnitt', a.avgWatts, (v) => `${d0(v)} W`, 'Mittlere Leistung einschließlich der Rollphasen.', (x) => x.avgWatts, 'weniger', 'mehr')
  if (a.avgWatts && d?.weight) add('Leistung', 'wkg', 'Pro Kilo Körpergewicht', a.avgWatts / d.weight, (v) => `${d2(v)} W/kg`, 'Entscheidend am Berg. In der Ebene zählen eher die reinen Watt.')
  if (a.np) add('Leistung', 'np', 'Gewichtete Leistung', a.np, (v) => `${d0(v)} W`, 'Normalized Power: gewichtet Antritte stärker und zeigt, wie anstrengend es für den Körper war.', (x) => x.np, 'weniger', 'mehr')
  if (a.intensity) add('Leistung', 'if', 'Intensität', a.intensity, (v) => `${d0(v)} %`, `Anteil an deiner Schwelle${a.ftp ? `, gerechnet mit ${d0(a.ftp)} W FTP` : ''}. Bis 75 % ruhig, 75 bis 88 % zügig, darüber hart.`, (x) => x.intensity)
  const vi = a.vi ?? (a.np && a.avgWatts ? a.np / a.avgWatts : null)
  if (vi && ride) add('Leistung', 'vi', 'Gleichmäßigkeit (VI)', vi, d2, 'Gewichtete Leistung geteilt durch Durchschnitt. 1,00 ist völlig gleichmäßig, ab etwa 1,15 sehr wechselhaft.', (x) => x.vi ?? (x.np && x.avgWatts ? x.np / x.avgWatts : null))
  const eftp = a.eftp ?? d?.eftp
  if (eftp && ride) add('Leistung', 'eftp', 'Geschätzte Schwelle (eFTP)', eftp, (v) => `${d0(v)} W`, 'Leistung, die du nach deinen letzten Bestwerten etwa eine Stunde halten könntest.', (x) => x.eftp)
  if (d?.actEftp) add('Leistung', 'aeftp', 'Schwelle nur aus dieser Einheit', d.actEftp, (v) => `${d0(v)} W`, 'Liegt meist unter der echten Schwelle, weil nicht jede Einheit bis ans Limit geht.')
  if (d?.pmax) add('Leistung', 'pmax', 'Maximalleistung (Modell)', d.pmax, (v) => `${d0(v)} W`, 'Geschätzte Spitzenleistung für wenige Sekunden aus dieser Einheit.')
  if (d?.wbalDropKj) add('Leistung', 'wbal', 'Anaerobe Reserve verbraucht', d.wbalDropKj, (v) => `${d1(v)} kJ`, `Energie oberhalb der Schwelle am tiefsten Punkt${d.wPrimeKj ? `, von geschätzt ${d1(d.wPrimeKj)} kJ` : ''}. Unterhalb der Schwelle füllt sie sich wieder.`)
  if (d?.workAboveFtpKj) add('Leistung', 'above', 'Arbeit über der Schwelle', d.workAboveFtpKj, (v) => `${d1(v)} kJ`, 'Je mehr davon, desto eher passt danach ein lockerer Tag.')

  const hr = bad ? a.hrRaw : a
  const hrAbout = bad ? ' Das Signal war gestört, der Wert ist nicht zuverlässig.' : ''
  add('Puls', 'hr', 'Durchschnitt', hr?.avgHr, (v) => `${d0(v)} bpm`, `Mittlerer Puls der ganzen Einheit.${d?.lthr ? ` Dein Schwellenpuls liegt bei ${d0(d.lthr)}.` : ''}${cleanHr ? ` Ohne die Aussetzer des Signals waren es ${d0(cleanHr)}.` : ''}${hrAbout}`, bad ? undefined : (x) => x.avgHr)
  add('Puls', 'hrmax', 'Höchster Puls', hr?.maxHr, (v) => `${d0(v)} bpm`, `Spitzenwert dieser Einheit.${hrAbout}`, bad ? undefined : (x) => x.maxHr)
  if (a.ef) add('Puls', 'ef', 'Effizienz', a.ef, d2, ride ? 'Gewichtete Leistung pro Herzschlag. Steigt sie über Wochen, wird deine Ausdauer besser.' : 'Meter pro Herzschlag. Steigt der Wert über Wochen, spricht das für bessere Ausdauer.', (x) => x.ef)
  if (a.decoupling != null) add('Puls', 'dec', 'Entkopplung', a.decoupling, (v) => `${d1(v)} %`, 'Wie stark der Puls in der zweiten Hälfte bei gleicher Leistung steigt. Unter 5 % gilt als stabil.', (x) => x.decoupling)
  if (d?.hrr) add('Puls', 'hrr', 'Puls-Erholung in 1 Minute', d.hrr, (v) => `${d0(v)} Schläge`, 'Abfall nach der härtesten Stelle. Über 25 ist gut, 12 oder weniger ist langsam.')
  if (d?.powerHrZ2) add('Puls', 'z2', 'Watt je Puls in Zone 2', d.powerHrZ2, d2, `Effizienz nur aus den ruhigen Abschnitten${d.powerHrZ2Min ? ` (${d0(d.powerHrZ2Min)} Minuten)` : ''}. Gut vergleichbar, weil Antritte nicht mitzählen.`)

  const cad = cadenceOf(a)
  if (cad) add('Technik', 'cad', foot ? 'Schrittfrequenz' : 'Trittfrequenz', cad, (v) => `${d0(v)} /min`, foot ? 'Schritte beider Beine pro Minute. Sie steigt mit dem Tempo.' : 'Kurbelumdrehungen pro Minute. Höher schont die Muskeln, niedriger fordert die Kraft.', (x) => cadenceOf(x))
  if (d?.strideM && foot) add('Technik', 'stride', 'Schrittlänge', d.strideM * 100, (v) => `${d0(v)} cm`, 'Strecke pro Schritt. Wächst mit Tempo und Kraft.')
  if (d?.lrBalance && ride) out.push({ k: 'lr', group: 'Technik', label: 'Verteilung links und rechts', show: `${d0(100 - d.lrBalance)} / ${d0(d.lrBalance)} %`, about: 'Bis etwa 48 zu 52 ist normal. Größere Unterschiede können von Ermüdung oder einer alten Verletzung kommen.', hist: null, compare: null })
  if (d?.coastingSec && ride && d.coastingSec >= 60) add('Technik', 'coast', 'Ohne Treten', d.coastingSec / 60, (v) => `${d0(v)} min`, 'Zeit mit höchstens 10 Watt, während das Rad rollt.')

  add('Energie', 'kcal', 'Kalorien', a.kcal, (v) => `${d0(v)} kcal`, 'Geschätzter Verbrauch durch die Einheit.', (x) => x.kcal, 'weniger', 'mehr')
  if (d?.workKj) add('Energie', 'kj', 'Geleistete Arbeit', d.workKj, (v) => `${d0(v)} kJ`, 'Am Pedal gemessene Energie. Beim Radfahren entspricht 1 kJ ungefähr 1 kcal Verbrauch.')
  if (d?.carbsUsed) add('Energie', 'carbs', 'Kohlenhydrate verbraucht', d.carbsUsed, (v) => `${d0(v)} g`, 'Schätzung von Intervals aus Intensität und Dauer. Gefüllte Speicher fassen etwa 400 bis 500 g.')
  if (d?.carbsIn) add('Energie', 'carbsin', 'Kohlenhydrate gegessen', d.carbsIn, (v) => `${d0(v)} g`, 'Deine Angabe in Intervals.')

  if (d?.weatherTemp != null && !d.indoor) add('Bedingungen', 'temp', 'Temperatur', d.weatherTemp, (v) => `${d0(v)} °C`, 'Wetterdaten zur Strecke. Am günstigsten für Ausdauer sind etwa 5 bis 15 °C.')
  if (d?.feelsLike != null && !d.indoor) add('Bedingungen', 'feels', 'Gefühlt', d.feelsLike, (v) => `${d0(v)} °C`, 'Temperatur mit Wind und Feuchte.')
  if (d?.windMps != null && !d.indoor) add('Bedingungen', 'wind', 'Wind', d.windMps * 3.6, (v) => `${d0(v)} km/h`, `Mittlerer Wind auf der Strecke.${d.headwindPct ? ` Gegenwind auf ${d0(d.headwindPct)} % der Strecke.` : ''}`)
  if (d?.deviceTemp != null) add('Bedingungen', 'dtemp', 'Temperatur am Gerät', d.deviceTemp, (v) => `${d0(v)} °C`, 'Am Handgelenk gemessen, durch die Körperwärme meist deutlich zu hoch.')
  if (d?.device) out.push({ k: 'device', group: 'Bedingungen', label: 'Gerät', show: d.device.replace(/_/g, ' ').replace(/^GARMIN /, 'Garmin ').replace(/^ZEPP /, '').replace(/^ZWIFT\b.*/, 'Zwift'), about: 'Verschiedene Geräte messen Puls und Strecke leicht unterschiedlich.', hist: null, compare: null })
  if (d?.gear) out.push({ k: 'gear', group: 'Bedingungen', label: run || foot ? 'Schuhe' : 'Ausrüstung', show: d.gear, about: 'Ausrüstung, die in Intervals für diese Einheit eingetragen ist.', hist: null, compare: null })
  return out
}
