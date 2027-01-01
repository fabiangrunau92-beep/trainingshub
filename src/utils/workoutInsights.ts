/**
 * Ausführliche Analyse einer Einheit: jede Kennzahl mit Einordnung in ganzen Sätzen.
 * Grundsatz: nur gemessene bzw. von Intervals gelieferte Werte. Was fehlt, erscheint nicht.
 * Quellen: Coggan/Allen (IF, VI, EF), Friel (Entkopplung < 5 %, Pulszonen nach Schwellenpuls),
 * Cole 1999 (Puls-Erholung ≤ 12 Schläge auffällig), Ely 2007 (Hitze), Jeukendrup 2014 (Kohlenhydrate).
 */
import type { WindEffect } from './wind'
import type { ActivityDetail, PaceCurve, PowerCurve } from '../api/intervals'
import { activityLoad, type Activity, type DayMetrics } from './biometricsEngine'
import type { More } from './details'
import { curveOf } from './perfProfile'
import { carbsPerHour, heatHrBpm, heatPenaltyPct } from './science'
import { hm } from '../lib/format'
import { SPORT_RE } from './sport'
import type { StreamInfo } from './streamAnalysis'
import { hrFaulty } from './streamAnalysis'

export type Tone = 'good' | 'ok' | 'warn' | 'info'
export type Group = 'Belastung' | 'Leistung und Einteilung' | 'Puls' | 'Technik' | 'Energie' | 'Bedingungen' | 'Wirkung danach'
export const GROUPS: Group[] = ['Belastung', 'Leistung und Einteilung', 'Puls', 'Technik', 'Energie', 'Bedingungen', 'Wirkung danach']

export interface Finding {
  id: string
  group: Group
  title: string
  value: string
  text: string
  tone: Tone
  more?: More
}

export interface InsightInput {
  a: Activity
  all: Activity[]
  detail?: ActivityDetail | null
  stream?: StreamInfo | null
  power?: PowerCurve[]
  pace?: PaceCurve[]
  /** Werte am Morgen der Einheit und am Morgen danach */
  day?: DayMetrics | null
  next?: DayMetrics | null
  /** Form (CTL − ATL) am Vorabend */
  tsbBefore?: number | null
  ctl?: number | null
  /** Radfahrt draußen: Wirkung des Windes */
  wind?: WindEffect | null
}

const d0 = (v: number) => Math.round(v).toLocaleString('de-DE')
const d1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const sgn = (v: number, dec = 0) => `${Math.abs(v) < (dec ? 0.05 : 0.5) ? '' : v > 0 ? '+' : '−'}${dec ? d1(Math.abs(v)) : d0(Math.abs(v))}`
const mmss = (sec: number) => { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const paceOf = (mps: number) => mmss(1000 / mps)
const mins = (sec: number) => { const m = Math.round(sec / 60); return m === 1 ? '1 Minute' : `${m} Minuten` }
const mean = (l: number[]) => (l.length ? l.reduce((x, y) => x + y, 0) / l.length : null)

/** Wert, Ton und Text zur Windrechnung */
export function windText(w: WindEffect, mps: number): [string, Tone, string] {
  // genauer als 10 Sekunden ist die Schätzung nicht
  const s = Math.round(Math.abs(w.sec) / 10) * 10
  const kmh = mps * 3.6
  const calm = kmh * w.ratio
  if (s < 30) return ['kaum Wirkung', 'info', 'Gegenwind und Rückenwind haben sich fast ausgeglichen oder der Wind war schwach. Dein Tempo zeigt also deine eigene Leistung.']
  const lost = w.sec > 0
  return [
    `${lost ? '+' : '−'}${mmss(s)} min`,
    'info',
    `Der Wind hat dir auf dieser Fahrt etwa ${s < 90 ? `${s} Sekunden` : mins(s)} ${lost ? 'gekostet' : 'geschenkt'}. Mit derselben Leistung wärst du ohne Wind ${d1(calm)} statt ${d1(kmh)} km/h gefahren.`,
  ]
}

export const isRun = (t: string) => SPORT_RE.run.test(t)
export const isRide = (t: string) => SPORT_RE.ride.test(t)
export const isFoot = (t: string) => /Run|Walk|Hike/.test(t)

/** Lauf: Intervals zählt die Schritte eines Beins, üblich ist die Angabe für beide */
export const cadenceOf = (a: Activity, v = a.cadence) => (v == null || v <= 0 ? null : isFoot(a.type) && v < 120 ? v * 2 : v)

/** frühere Einheiten derselben Sportart (neueste zuerst) */
export function peers(a: Activity, all: Activity[], n = 20): Activity[] {
  const same = (t: string) => t === a.type || (isRun(t) && isRun(a.type)) || (isRide(t) && isRide(a.type))
  return all.filter((x) => x.id !== a.id && same(x.type) && x.start < a.start && (x.durationSec ?? 0) >= 600).sort((x, y) => (x.start < y.start ? 1 : -1)).slice(0, n)
}

/** Abweichung der FTP, mit der Intervals gerechnet hat, von der damals geschätzten Schwelle; null, wenn unter 5 % */
export function ftpGap(a: Activity, eftp = a.eftp): { ftp: number; eftp: number; ifNew: number; ifOld: number; loadNew: number | null } | null {
  if (!isRide(a.type) || !a.np || !a.ftp || !eftp || eftp < 80 || Math.abs(a.ftp - eftp) / eftp < 0.05) return null
  const ifNew = a.np / eftp
  return { ftp: a.ftp, eftp, ifNew, ifOld: a.np / a.ftp, loadNew: a.durationSec ? (a.durationSec / 3600) * ifNew * ifNew * 100 : null }
}

const ifWord = (x: number) => (x >= 1.05 ? 'über der Schwelle, also sehr hart' : x >= 0.88 ? 'nahe der Schwelle, also hart' : x >= 0.75 ? 'zügige Ausdauer' : x >= 0.55 ? 'ruhige Ausdauer' : 'aktive Erholung')

/** Aussetzer gelten als bedeutsam ab 1 Minute und 3 % der Zeit */
export const hrBroken = (s?: StreamInfo | null) => !!s && s.hrBadSec != null && hrFaulty(s.hrBadSec, s.sec)

export function workoutInsights(i: InsightInput): Finding[] {
  const { a, all, detail: d, stream: s, day, next } = i
  const out: Finding[] = []
  const add = (id: string, group: Group, title: string, value: string, tone: Tone, text: string) => out.push({ id, group, title, value, tone, text })
  const dur = a.durationSec ?? 0
  const run = isRun(a.type)
  const ride = isRide(a.type)
  const foot = isFoot(a.type)
  // beim Krafttraining sagt der Puls nichts über Ausdauer oder Grundlage
  const strength = SPORT_RE.strength.test(a.type)
  const load = activityLoad(a)
  const prev = peers(a, all, 10)
  const avgOf = (f: (x: Activity) => number | null | undefined, min = 3) => {
    const v = prev.map(f).filter((x): x is number => x != null && x > 0)
    return v.length >= min ? mean(v) : null
  }
  const broken = hrBroken(s)
  const ctl = d?.ctl ?? i.ctl ?? null
  const gap = ftpGap(a, a.eftp ?? d?.eftp)

  /* ---- Belastung ---- */
  if (load != null && load > 0 && ctl != null && ctl >= 5) {
    const r = load / ctl
    const t = `Deine Einheiten und Ruhetage ergeben zusammen eine Grundlast von ${d0(ctl)} Punkten am Tag.`
    if (r >= 2.5) add('load', 'Belastung', 'Trainingsreiz', `Last ${d0(load)}`, 'warn', `${t} Diese Einheit war das ${d1(r)}-Fache davon, ein starker Reiz. Ein bis zwei ruhige Tage danach sind sinnvoll.`)
    else if (r >= 1.2) add('load', 'Belastung', 'Trainingsreiz', `Last ${d0(load)}`, 'good', `${t} Diese Einheit war das ${d1(r)}-Fache davon. Das reicht, um deine Fitness zu steigern, und ist in der Regel nach einem Tag verarbeitet.`)
    else if (r >= 0.6) add('load', 'Belastung', 'Trainingsreiz', `Last ${d0(load)}`, 'ok', `${t} Diese Einheit lag etwa auf dieser Höhe. Damit bleiben deine Fitnesspunkte etwa gleich.`)
    else add('load', 'Belastung', 'Trainingsreiz', `Last ${d0(load)}`, 'ok', `${t} Diese Einheit lag darunter, sie war also leichter als dein üblicher Tag.`)
  }
  if (gap) {
    add('ftp', 'Belastung', 'Intensität', `${d0(gap.ifNew * 100)} % der Schwelle`, gap.ifNew >= 0.88 ? 'warn' : 'ok',
      `Intervals hat hier mit einer FTP von ${d0(gap.ftp)} W gerechnet und kommt auf ${d0(gap.ifOld * 100)} %. Deine geschätzte Schwelle lag an diesem Tag bei ${d0(gap.eftp)} W. Daran gemessen war es ${ifWord(gap.ifNew)}${gap.loadNew != null && load != null ? `, mit rund ${d0(gap.loadNew)} statt ${d0(load)} Lastpunkten` : ''}.`)
  } else if (ride && a.intensity) {
    const x = a.intensity / 100
    add('ftp', 'Belastung', 'Intensität', `${d0(x * 100)} % der Schwelle`, 'ok', `Gewichtete Leistung ${a.np ? `${d0(a.np)} W ` : ''}im Verhältnis zu deiner FTP${a.ftp ? ` von ${d0(a.ftp)} W` : ''}: ${ifWord(x)}.`)
  }
  if (d?.ssAerobic != null && d.strainScore) {
    const tot = d.strainScore
    const g = ((d.ssGlyco ?? 0) / tot) * 100
    const p = ((d.ssNeuro ?? 0) / tot) * 100
    const ae = Math.max(0, 100 - g - p)
    add('systems', 'Belastung', 'Energiesysteme', `${d0(ae)} % Ausdauer`, 'info',
      g + p >= 12
        ? `${d0(g)} % der Belastung kamen aus harten Antritten von etwa einer halben bis drei Minuten und ${d0(p)} % aus Sprints. Das trainiert neben der Ausdauer auch Tempohärte und Spritzigkeit.`
        : g + p >= 4
          ? `Fast alles lief über die Ausdauer, dazu ${d0(g + p)} % aus kurzen harten Antritten.`
          : `Praktisch die ganze Belastung lief über die Ausdauer. Schnellkraft und Tempohärte wurden kaum gefordert.`)
  }
  if (!gap && d?.wbalDropKj && d.wPrimeKj && d.wbalDropKj / d.wPrimeKj >= 0.05) {
    const x = Math.min(100, (d.wbalDropKj / d.wPrimeKj) * 100)
    add('wbal', 'Belastung', 'Anaerobe Reserve', `${d0(x)} % genutzt`, x >= 75 ? 'warn' : 'info',
      x >= 75
        ? `Oberhalb der Schwelle hast du ${d1(d.wbalDropKj)} von ${d1(d.wPrimeKj)} kJ verbraucht. Du warst nah an deiner Grenze.`
        : `Am tiefsten Punkt waren ${d1(d.wbalDropKj)} von ${d1(d.wPrimeKj)} kJ verbraucht. ${x >= 40 ? 'Die harten Abschnitte haben dich gefordert, ein Rest blieb übrig.' : 'Für einen Endspurt oder härtere Antritte war noch viel Reserve da.'}`)
  }

  /* ---- Leistung und Einteilung ---- */
  if (a.avgWatts && ride) {
    const kg = d?.weight
    const w = avgOf((x) => x.avgWatts)
    const rel = w ? ((a.avgWatts - w) / w) * 100 : null
    add('watts', 'Leistung und Einteilung', 'Durchschnittsleistung', `${d0(a.avgWatts)} W`, rel != null && rel >= 4 ? 'good' : 'ok',
      `${kg ? `Das sind ${d1(a.avgWatts / kg)} W pro Kilo Körpergewicht. ` : ''}${rel == null ? 'Für einen Vergleich fehlen noch frühere Fahrten.' : Math.abs(rel) < 4 ? `Genau dein übliches Niveau (Schnitt der letzten Fahrten: ${d0(w!)} W).` : `${d0(Math.abs(rel))} % ${rel > 0 ? 'mehr' : 'weniger'} als im Schnitt deiner letzten Fahrten (${d0(w!)} W).`}`)
  }
  if (foot && a.avgSpeed) {
    const w = avgOf((x) => x.avgSpeed)
    const diff = w ? 1000 / a.avgSpeed - 1000 / w : null
    const g = d?.gap && Math.abs(1000 / d.gap - 1000 / a.avgSpeed) >= 5 ? ` Auf flacher Strecke entspricht das ${paceOf(d.gap)} /km.` : ''
    add('pace', 'Leistung und Einteilung', 'Tempo', `${paceOf(a.avgSpeed)} /km`, diff != null && diff <= -8 ? 'good' : 'ok',
      `${diff == null ? 'Für einen Vergleich fehlen noch frühere Einheiten.' : Math.abs(diff) < 8 ? `Dein übliches Tempo (Schnitt zuletzt: ${paceOf(w!)} /km).` : `${d0(Math.abs(diff))} Sekunden pro Kilometer ${diff < 0 ? 'schneller' : 'ruhiger'} als zuletzt (${paceOf(w!)} /km).`}${g}`)
  }
  const h = s?.halves
  const useW = !!(h && h[0].w && h[1].w && ride)
  if (h && (useW || (foot && h[0].v && h[1].v))) {
    const x = useW ? h[0].w! : h[0].v!
    const y = useW ? h[1].w! : h[1].v!
    const r = ((y - x) / x) * 100
    const show = useW ? `${d0(x)} W, danach ${d0(y)} W` : `${paceOf(x)} /km, danach ${paceOf(y)} /km`
    add('halves', 'Leistung und Einteilung', 'Einteilung', `${sgn(r)} %`, r >= -4 ? 'good' : r < -10 ? 'warn' : 'ok',
      `Erste Hälfte ${show}. ${Math.abs(r) <= 4 ? 'Beide Hälften waren fast gleich, sehr gut eingeteilt.' : r > 4 ? 'Du bist hinten raus stärker geworden, du hattest wahrscheinlich noch Reserven.' : r < -10 ? 'Der Abfall ist deutlich. Beim nächsten Mal ruhiger beginnen, dann bleibt die Leistung länger stabil.' : 'Hinten raus wurdest du etwas langsamer, das ist bei lockerem Ausklang normal.'}`)
  }
  const vi = a.vi ?? (a.np && a.avgWatts ? a.np / a.avgWatts : null)
  if (ride && vi && vi >= 1) {
    add('vi', 'Leistung und Einteilung', 'Gleichmäßigkeit', d1(vi * 100 - 100) + ' % Schwankung', vi <= 1.06 ? 'good' : 'ok',
      vi <= 1.06 ? 'Sehr gleichmäßig gefahren, die Beine mussten kaum Spitzen verkraften.' : vi <= 1.15 ? 'Leicht wechselnde Leistung, typisch für welliges Gelände oder Intervalle.' : 'Stark wechselnde Leistung mit vielen Antritten. Das strengt meist mehr an, als die Durchschnittsleistung vermuten lässt.')
  }
  if (foot && s && s.parts.length >= 3) {
    const full = s.parts.filter((p) => p.v && !p.label.endsWith('*') && !p.label.startsWith('ab'))
    if (full.length >= 3) {
      const f = full.reduce((x, y) => (y.v! > x.v! ? y : x))
      const l = full.reduce((x, y) => (y.v! < x.v! ? y : x))
      const diff = 1000 / l.v! - 1000 / f.v!
      add('split', 'Leistung und Einteilung', 'Schnellster Abschnitt', `${paceOf(f.v!)} /km`, 'info', `Am schnellsten war Kilometer ${f.label}, am langsamsten Kilometer ${l.label} mit ${paceOf(l.v!)} /km. ${diff <= 20 ? 'Das Tempo war damit sehr gleichmäßig.' : diff <= 60 ? 'Das ist eine normale Spanne.' : 'Die Spanne ist groß, etwa durch Pausen, Gehabschnitte oder Steigungen.'}`)
    }
  }
  const work = (d?.intervals ?? []).filter((x) => x.work && x.sec >= 20)
  if (work.length >= 3) {
    const med = [...work].map((x) => x.sec).sort((x, y) => x - y)[work.length >> 1]
    const like = work.filter((x) => Math.abs(x.sec - med) / med <= 0.25)
    if (like.length >= 3) {
      const v = (x: (typeof like)[number]) => (ride ? x.watts : x.speed)
      const f = v(like[0])
      const l = v(like.at(-1)!)
      const m = mean(like.map(v).filter((x): x is number => x != null))
      if (f && l && m) {
        const r = ((l - f) / f) * 100
        add('ivl', 'Leistung und Einteilung', 'Intervalle', `${like.length} × ${med >= 60 ? `${mmss(med)} min` : `${med} s`}`, r >= -5 ? 'good' : 'warn',
          `Im Schnitt ${ride ? `${d0(m)} W` : `${paceOf(m)} /km`}, letzte Wiederholung ${sgn(r)} % gegenüber der ersten. ${r >= -5 ? 'Du hast die Leistung bis zum Schluss gehalten.' : 'Die letzten Wiederholungen fielen ab. Beginnst du etwas ruhiger, hältst du die Leistung eher bis zum Schluss.'}`)
      }
    }
  }
  // Nähe zu den Bestwerten der letzten 90 Tage
  if (s && ride && s.best.length) {
    const c = curveOf(i.power, 'd90')
    const L: Record<number, string> = { 5: '5 Sekunden', 60: '1 Minute', 300: '5 Minuten', 1200: '20 Minuten' }
    const near = s.best.flatMap((b) => {
      const k = c ? c.secs.indexOf(b.sec) : -1
      const top = k >= 0 ? c!.watts[k] : null
      return top ? [{ ...b, top, r: b.w / top }] : []
    })
    const hit = [...near].sort((x, y) => y.r - x.r)[0]
    if (hit && hit.r >= 0.9) add('best', 'Leistung und Einteilung', `Beste ${L[hit.sec]}`, `${d0(hit.w)} W`, hit.r >= 0.98 ? 'good' : 'ok', hit.r >= 0.98 ? (hit.r >= 0.998 ? 'Das ist dein Bestwert der letzten 90 Tage für diese Dauer.' : `Das liegt knapp an deinem Bestwert der letzten 90 Tage (${d0(hit.top)} W).`) : `Das sind ${d0(hit.r * 100)} % deines Bestwerts der letzten 90 Tage (${d0(hit.top)} W).`)
  }
  if (s && run && s.bestRun.length) {
    const c = curveOf(i.pace, 'd90')
    const hit = s.bestRun.flatMap((b) => {
      const k = c ? c.distance.findIndex((m) => Math.abs(m - b.m) / b.m < 0.01) : -1
      const top = k >= 0 ? c!.secs[k] : null
      return top ? [{ ...b, top, r: top / b.sec }] : []
    }).sort((x, y) => y.r - x.r)[0]
    if (hit && hit.r >= 0.93) add('best', 'Leistung und Einteilung', `Schnellste ${hit.m >= 1000 ? `${hit.m / 1000} km` : `${hit.m} m`}`, `${mmss(hit.sec)} min`, hit.r >= 0.985 ? 'good' : 'ok', hit.r >= 0.985 ? (hit.r >= 0.998 ? 'Das ist deine Bestzeit der letzten 90 Tage auf dieser Strecke.' : `Das liegt knapp an deiner Bestzeit der letzten 90 Tage (${mmss(hit.top)} min).`) : `Deine Bestzeit der letzten 90 Tage liegt bei ${mmss(hit.top)} min.`)
  }

  /* ---- Puls ---- */
  const hrAvg = broken || a.avgHr == null ? (a.hrIssue ? null : s?.hrAvg ?? a.avgHr) : a.avgHr
  if (a.hrIssue) add('hrbad', 'Puls', 'Pulssignal', 'nicht verwertbar', 'warn', `${a.hrIssue}. Der Puls dieser Einheit bleibt deshalb aus allen Auswertungen heraus, Watt und Last zählen weiter.`)
  else if (broken && s) {
    const real = s.hrAvg
    add('hrbad', 'Puls', 'Pulssignal', `${mins(s.hrBadSec!)} Ausfall`, 'warn',
      `Das Signal ist zeitweise abgebrochen.${real && a.avgHr && Math.abs(real - a.avgHr) >= 3 ? ` Ohne die Aussetzer lag dein Schnitt bei ${d0(real)} statt ${d0(a.avgHr)} Schlägen.` : ''} Entkopplung, Pulszonen und Effizienz sind bei dieser Einheit nicht zuverlässig. Uhr oder Gurt enger tragen und vor dem Start anfeuchten hilft meist.`)
  }
  if (hrAvg && d?.lthr) {
    const x = (hrAvg / d.lthr) * 100
    add('hravg', 'Puls', 'Durchschnittspuls', `${d0(hrAvg)} bpm`, 'ok', `Das sind ${d0(x)} % deines Schwellenpulses von ${d0(d.lthr)}. ${strength ? 'Beim Krafttraining bestimmt die Kraft den Reiz, der Puls sagt darüber wenig.' : x < 80 ? 'Ein lockerer Bereich, gut für die Grundlage.' : x < 90 ? 'Der klassische Bereich für Grundlagenausdauer.' : x < 96 ? 'Zügig, auf Dauer anstrengend.' : 'Sehr hart, das hält man nur begrenzt durch.'}`)
  }
  if (!strength && !a.hrIssue && dur >= 1800) {
    const own = broken || a.decoupling == null
    const val = own ? (s && s.hrShare >= 0.75 && !broken ? s.drift : null) : a.decoupling!
    const uneven = s?.cv != null && s.cv > 0.3
    if (val != null && Math.abs(val) < 30 && !uneven)
      add('drift', 'Puls', 'Pulsdrift', `${d1(val)} %`, val < 5 ? 'good' : val <= 8 ? 'ok' : 'warn',
        val < 5 ? `Puls und ${ride ? 'Leistung' : 'Tempo'} blieben im Gleichgewicht (unter 5 % gilt als stabil). Für diese Dauer reicht deine Grundlage.` : val <= 8 ? `Für dieselbe ${ride ? 'Leistung' : 'Geschwindigkeit'} brauchte dein Herz am Ende etwas mehr Schläge. Das ist bei dieser Dauer noch normal.` : `Dein Herz musste zum Ende deutlich mehr arbeiten. Dahinter können Wärme, zu wenig Trinken, Müdigkeit oder ein zu schneller Beginn stecken.`)
  }
  if (!a.hrIssue && !broken && d?.hrr) {
    const x = d.hrr
    add('hrr', 'Puls', 'Puls-Erholung', `−${d0(x)} in 1 min`, x >= 25 ? 'good' : x > 12 ? 'ok' : 'warn', `${d.hrrFrom ? `Nach der härtesten Stelle fiel der Puls von ${d0(d.hrrFrom)} auf ${d0(d.hrrFrom - x)}. ` : ''}${x >= 25 ? 'Das ist ein schneller Abfall und spricht für gute Ausdauer.' : x > 12 ? 'Ein normaler Abfall. Mit mehr Ausdauer sinkt der Puls schneller.' : 'Ein langsamer Abfall, oft bei Müdigkeit, oder weil du nach der harten Stelle weiter Druck gemacht hast.'}`)
  }
  if (!strength && !a.hrIssue && !broken && a.ef) {
    const e = avgOf((x) => (x.hrIssue ? null : x.ef))
    if (e) {
      const r = ((a.ef - e) / e) * 100
      add('ef', 'Puls', 'Effizienz', `${sgn(r)} %`, r >= 3 ? 'good' : r <= -5 ? 'warn' : 'ok', `${ride ? 'Leistung' : 'Meter'} pro Herzschlag im Vergleich zu deinen letzten Einheiten. ${r >= 3 ? 'Das ist mehr als zuletzt und kann für bessere Ausdauer sprechen.' : r <= -5 ? 'Dein Puls war für dieselbe Arbeit höher, das kann zum Beispiel an Müdigkeit, Wärme oder einem harten Vortag liegen.' : 'Alles im gewohnten Bereich.'}`)
    }
  }

  /* ---- Technik ---- */
  const cad = cadenceOf(a)
  if (cad && (ride || run)) {
    const c = avgOf((x) => cadenceOf(x))
    const diff = c ? cad - c : null
    const cmp = diff == null ? '' : Math.abs(diff) < (run ? 4 : 3) ? ' Das ist dein gewohnter Wert.' : ` Das sind ${d0(Math.abs(diff))} ${diff > 0 ? 'mehr' : 'weniger'} als zuletzt.`
    const low = ride && s && s.lowCadSec >= 180
    add('cad', 'Technik', ride ? 'Trittfrequenz' : 'Schrittfrequenz', `${d0(cad)} /min`, 'ok',
      ride
        ? `${cad >= 85 ? 'Ein runder, schneller Tritt schont die Muskeln.' : cad >= 75 ? 'Eine mittlere Trittfrequenz.' : 'Ein langsamer, kraftbetonter Tritt.'}${cmp}${low ? ` ${mins(s!.lowCadSec)} bist du mit hohem Druck und unter 65 Umdrehungen gefahren. Das trainiert die Kraftausdauer und belastet die Knie stärker.` : ''}`
        : `Schritte beider Beine pro Minute.${cmp}${cad < 160 ? ' Bei ruhigem Tempo ist eine niedrige Frequenz normal. Etwas kürzere, schnellere Schritte entlasten Knie und Hüfte.' : ''}`)
  }
  if (run && d?.strideM) add('stride', 'Technik', 'Schrittlänge', `${d0(d.strideM * 100)} cm`, 'info', 'Die Schrittlänge wächst von allein mit dem Tempo. Absichtlich längere Schritte können bremsen, denn der Fuß setzt dann weiter vor dem Körper auf.')
  if (ride && d && !d.indoor && d.coastingSec != null && dur >= 1800) {
    const x = (d.coastingSec / dur) * 100
    if (x >= 5) add('coast', 'Technik', 'Rollen ohne Treten', `${d0(x)} %`, 'info', `${mins(d.coastingSec)} hast du nicht getreten. ${x >= 20 ? 'Das ist viel, etwa durch Abfahrten, Stadtverkehr oder Windschatten. Der Trainingsreiz fällt kleiner aus, als die Fahrzeit vermuten lässt.' : 'Das ist draußen üblich.'}`)
  }

  /* ---- Energie ---- */
  if (a.kcal) {
    const min = dur / 60
    const c = carbsPerHour(min)
    const used = d?.carbsUsed ? ` Davon stammen nach Schätzung von Intervals etwa ${d0(d.carbsUsed)} g aus Kohlenhydraten.` : ''
    const inn = d?.carbsIn ? ` Aufgenommen hast du ${d0(d.carbsIn)} g.` : ''
    add('kcal', 'Energie', 'Verbrauch', `${d0(a.kcal)} kcal`, 'info', `${dur ? `Pro Stunde sind das ${d0(a.kcal / (dur / 3600))} kcal.` : 'So viel hat die Einheit insgesamt verbraucht.'}${used}${inn} ${!dur ? '' : strength ? 'Eine normale Mahlzeit mit Eiweiß danach reicht aus.' : min >= 60 ? `Bei dieser Dauer helfen ${c.g[0] === c.g[1] ? c.g[0] : c.g.join(' bis ')} g Kohlenhydrate pro Stunde unterwegs.` : 'Bei dieser Dauer reicht Wasser, eine normale Mahlzeit danach füllt die Speicher wieder auf.'}`.trim())
  }

  /* ---- Bedingungen ---- */
  if (day && (day.recovery != null || day.sleepSecs != null)) {
    const p: string[] = []
    if (day.sleepSecs != null) p.push(`${hm(day.sleepSecs)} Stunden Schlaf`)
    if (i.tsbBefore != null) p.push(`Form ${sgn(i.tsbBefore)}`)
    const r = day.recovery
    add('state', 'Bedingungen', 'Ausgangslage', r != null ? `Erholung ${d0(r)} %` : p[0], r == null ? 'info' : r >= 67 ? 'good' : r >= 34 ? 'ok' : 'warn',
      `${p.length ? `Vor der Einheit: ${p.join(', ')}. ` : ''}${r == null ? '' : r >= 67 ? 'Dein Erholungswert war hoch, eine harte Einheit passte an diesem Tag.' : r >= 34 ? 'Dein Erholungswert war mittel. Das kann einen etwas höheren Puls oder weniger Leistung miterklären.' : 'Dein Erholungswert war niedrig. Das kann schwächere Werte miterklären.'}`)
  }
  const temp = d && !d.indoor ? d.weatherTemp ?? null : null
  if (temp != null) {
    const pen = heatPenaltyPct(temp)
    const wind = d?.windMps != null ? d.windMps * 3.6 : null
    const feels = d?.feelsLike != null && Math.abs(d.feelsLike - temp) >= 2 ? `, gefühlt ${d0(d.feelsLike)} °C` : ''
    const heat = pen >= 1 && run && a.avgSpeed ? ` Das kostet etwa ${d1(pen)} % Tempo${heatHrBpm(temp) ? ` und treibt den Puls um rund ${heatHrBpm(temp)} Schläge` : ''}. Bei kühlem Wetter entspräche das ${paceOf(a.avgSpeed * (1 + pen / 100))} /km.` : temp > 24 ? ' Bei Wärme steigt der Puls schneller, ohne dass du schlechter in Form bist.' : temp >= 5 && temp <= 16 ? ' Das sind sehr gute Bedingungen für Ausdauersport.' : ''
    const wd = wind == null ? '' : wind >= 15 ? ` Der Wind wehte mit ${d0(wind)} km/h${d?.headwindPct ? `, ${d0(d.headwindPct)} % der Strecke gegen dich` : ''}.` : (isRide(a.type) ? '' : ' Der Wind spielte keine Rolle.')
    add('weather', 'Bedingungen', 'Wetter', `${d0(temp)} °C`, pen >= 3 ? 'warn' : 'info', `Außentemperatur ${d0(temp)} °C${feels}.${heat}${wd}`)
  }

  if (i.wind && a.avgSpeed) add('wind', 'Bedingungen', 'Wind herausgerechnet', ...windText(i.wind, a.avgSpeed))

  /* ---- Wirkung danach ---- */
  if (day && next) {
    const p: string[] = []
    let bad = 0
    let good = 0
    if (day.hrv && next.hrv) {
      const r = ((next.hrv - day.hrv) / day.hrv) * 100
      p.push(d0(next.hrv) === d0(day.hrv) ? `HRV unverändert bei ${d0(next.hrv)} ms` : `HRV ${d0(next.hrv)} statt ${d0(day.hrv)} ms`)
      if (r <= -10) bad++
      else if (r >= -3) good++
    }
    if (day.restingHR && next.restingHR) {
      const x = next.restingHR - day.restingHR
      p.push(d0(next.restingHR) === d0(day.restingHR) ? `Ruhepuls unverändert bei ${d0(next.restingHR)}` : `Ruhepuls ${d0(next.restingHR)} statt ${d0(day.restingHR)}`)
      if (x >= 2) bad++
      else if (x <= 0) good++
    }
    if (p.length) {
      const n = next.recovery != null ? `Erholung ${d0(next.recovery)} %` : p[0]
      add('after', 'Wirkung danach', 'Am nächsten Morgen', n, bad > good ? 'warn' : good > bad ? 'good' : 'ok', `${p.join(' und ')}. ${bad > good ? 'Das kann an der Einheit liegen, aber auch an Schlaf, Alkohol oder Stress.' : good > bad ? 'Eine Nachwirkung ist in diesen Werten nicht zu sehen.' : 'Die Zeichen sind gemischt, also keine klare Nachwirkung.'}`)
    }
  }
  return out
}

/** Ein bis zwei konkrete Punkte fürs nächste Mal, abgeleitet aus den Auffälligkeiten (kein Trainingsplan) */
export function nextTime(f: Finding[], a: Activity): string[] {
  const by = new Map(f.map((x) => [x.id, x]))
  const out: string[] = []
  if (by.get('hrbad')) out.push('Pulsmessung vor dem Start prüfen: Uhr zwei Finger breit über dem Handgelenk und eng, oder Brustgurt anfeuchten.')
  if (by.get('halves')?.tone === 'warn') out.push('Die ersten zehn Minuten bewusst ruhiger angehen.')
  if (by.get('ivl')?.tone === 'warn') out.push('Intervalle etwa 5 % leichter beginnen und bis zur letzten Wiederholung halten.')
  if (by.get('drift')?.tone === 'warn') out.push('Früh trinken und etwas ruhiger beginnen, damit der Puls stabil bleibt.')
  if (by.get('after')?.tone === 'warn' || by.get('load')?.tone === 'warn') out.push('Nach einer Einheit dieser Größe einen ruhigen Tag folgen lassen.')
  if (!out.length && by.get('drift')?.tone === 'good' && (a.durationSec ?? 0) >= 2700) out.push('Diese Dauer beherrschst du. Beim nächsten Mal sind zehn Minuten mehr im gleichen Tempo möglich, wenn dein Tageslimit es zulässt.')
  return out.slice(0, 2)
}
