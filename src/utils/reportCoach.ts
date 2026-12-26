/**
 * Bericht in Worten: ein Fließtext wie von einem Trainer (coach) und 1–2 Sätze je Wert (note).
 * Feste Regeln, keine KI. Der Text übersetzt die Zahlen, statt sie zu wiederholen, und sagt nur, was die Werte hergeben:
 * fehlt ein Vergleich, fehlt auch der Satz dazu. Schwellen: Schlaf ab 20 min unter dem Ziel, Fitness ab 7 Punkten pro Woche
 * zu schnell (wie utils/insights), Schritte ab 8.000 (Paluch 2022, Saint-Maurice 2020; lib/facts).
 */
import { dm, hmH, type Metric, type MetricKey, type Report } from './report'

const NUM = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']
const word = (n: number) => NUM[n] ?? String(n)
const BY: Record<string, string> = { Radfahren: 'auf dem Rad', Laufen: 'beim Laufen', Kraft: 'beim Krafttraining', 'Gehen und Wandern': 'beim Gehen und Wandern' }
const STEPS_GOOD = 8000
const FAST_WEEK = 7
const LACK_H = 1 / 3

const known = (m: Metric) => m.points.flatMap((p) => (p.v ? [p.v] : []))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const sd = (l: number[]) => { const m = mean(l); return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / l.length) }

/** Dauer in Worten auf Viertelstunden, z. B. „eine Dreiviertelstunde“ */
export function spoken(h: number): string {
  const q = Math.max(1, Math.round(h * 4))
  if (q < 4) return ['', 'eine Viertelstunde', 'eine halbe Stunde', 'eine Dreiviertelstunde'][q]
  if (q === 4) return 'eine Stunde'
  return q % 4 ? `über ${word(Math.floor(q / 4))} Stunde${q < 8 ? '' : 'n'}` : `${word(q / 4)} Stunden`
}

/** längste Reihe von Tagen ohne Training */
export function longestGap(m: Metric): number {
  let best = 0
  let run = 0
  for (const p of m.points) { run = p.v ? 0 : run + 1; best = Math.max(best, run) }
  return best
}
const perWeek = (m: Metric) => ((m.count ?? 0) / m.points.length) * 7
/** Veränderung der Fitness in den letzten 7 Tagen */
const lastWeek = (m: Metric) => { const l = known(m); return l.length > 7 ? l[l.length - 1] - l[l.length - 8] : 0 }
const lack = (m: Metric) => (m.goal ?? 0) - mean(known(m))

/** 1–2 Sätze unter jedem Wert: was die Zahl bedeutet */
export function note(m: Metric): string {
  const l = known(m)
  switch (m.id) {
    case 'train': {
      if (!m.count) return 'In diesem Zeitraum ist keine Einheit aufgezeichnet.'
      const w = Math.round(perWeek(m))
      const gap = longestGap(m)
      const often = w < 1 ? 'Das ist weniger als eine Einheit pro Woche' : `Das ${w === 1 ? 'ist' : 'sind'} etwa ${word(w)} Einheit${w === 1 ? '' : 'en'} pro Woche`
      const main = m.main && BY[m.main]
      return `${often}${main ? `, die meiste Zeit ${main}` : ''}. ${gap <= 3 ? 'Lange Pausen gab es keine, du bist gleichmäßig drangeblieben.' : `Die längste Pause dauerte ${word(gap)} Tage.`}`
    }
    case 'ctl':
      return `Der Wert zeigt, wie viel Training dein Körper aus den letzten sechs Wochen gewohnt ist. ${
        lastWeek(m) > FAST_WEEK ? 'Er steigt gerade sehr schnell, dafür brauchst du genug Schlaf und ruhige Tage.'
        : m.verdict === 'better' ? 'Du verträgst also mehr als vor einem Monat.'
        : m.verdict === 'worse' ? 'Mit regelmäßigen Einheiten kommt er wieder zurück.'
        : m.verdict === 'same' ? 'Du trainierst gerade genug, um ihn zu halten.' : ''}`.trim()
    case 'steps': {
      const v = mean(l)
      const km = Math.round((v * 0.7) / 1000)
      return `Das entspricht ungefähr ${km} Kilometer${km === 1 ? '' : 'n'} zu Fuß am Tag. ${v >= STEPS_GOOD ? 'Damit bist du in dem Bereich, in dem Studien den größten Nutzen für die Gesundheit sehen.' : 'Bis etwa 8.000 Schritte bringt laut Studien jedes bisschen mehr noch etwas für die Gesundheit.'}`
    }
    case 'kcal': {
      const both = m.points.filter((p) => p.v && p.part != null)
      if (!both.length) return 'Das ist dein gesamter Verbrauch, also Grundbedarf und Bewegung zusammen.'
      const rest = 1 - both.reduce((s, p) => s + p.part!, 0) / both.reduce((s, p) => s + p.v!, 0)
      const top = both.reduce((a, b) => (b.part! > a.part! ? b : a))
      return `Rund ${Math.round(rest * 20) * 5} % davon braucht dein Körper schon ohne jede Bewegung. Der Rest kommt vom Bewegen, am meisten war es am ${dm(top.date)}`
    }
    case 'sleep': {
      const d = lack(m)
      const a = d >= LACK_H ? `Bis zu deinem Ziel fehlt dir pro Nacht im Schnitt etwa ${spoken(d)}.` : d > -LACK_H ? 'Damit schläfst du ungefähr so viel, wie du dir vorgenommen hast.' : 'Damit schläfst du mehr, als du dir vorgenommen hast.'
      if (l.length < 6) return a
      return `${a} ${sd(l) > 1 ? `Deine Nächte sind sehr unterschiedlich lang, von ${hmH(Math.min(...l))} bis ${hmH(Math.max(...l))} Stunden.` : 'Deine Nächte sind dabei recht gleichmäßig lang.'}`
    }
    case 'hrv':
      return `Die HRV zeigt, wie gut du dich erholst, höher als gewohnt ist gut. ${
        m.trend === 'up' ? 'In der letzten Woche lag sie höher als zuvor.' : m.trend === 'down' ? 'In der letzten Woche lag sie niedriger als zuvor, da tut etwas Ruhe gut.' : m.trend === 'same' ? 'Sie ist stabil geblieben.' : 'Für einen Trend braucht es noch ein paar Nächte.'}`
    case 'rhr':
      return `Ein niedriger Ruhepuls spricht für ein ausgeruhtes, trainiertes Herz. ${
        m.trend === 'down' ? 'In der letzten Woche ist er gesunken, das ist ein gutes Zeichen.' : m.trend === 'up' ? 'In der letzten Woche lag er höher als zuvor. Das kommt oft von Müdigkeit, Stress oder einem Infekt.' : m.trend === 'same' ? 'Er ist stabil geblieben.' : 'Für einen Trend braucht es noch ein paar Nächte.'}`
    case 'weight':
      return `${m.verdict === 'same' ? 'Dein Gewicht hält sich. ' : ''}Einzelne Tage schwanken durch Essen und Trinken, deshalb zählt hier der Schnitt.`
  }
}

type Sign = 'good' | 'bad' | 'calm' | null
/** Zeichen der Erholung: letzte Woche zuerst, sonst der Vergleich mit den 30 Tagen davor */
function sign(m: Metric | undefined, good: 'up' | 'down'): Sign {
  if (!m) return null
  if (m.trend === 'up' || m.trend === 'down') return m.trend === good ? 'good' : 'bad'
  if (m.verdict === 'better') return 'good'
  if (m.verdict === 'worse') return 'bad'
  return m.trend === 'same' || m.verdict === 'same' ? 'calm' : null
}

/**
 * Fließtext in Absätzen. now = Zeitraum endet heute (sonst kein Rat und „in diesen 30 Tagen“);
 * paused = krank, verletzt oder im Urlaub: dann kein Rat zum Training.
 */
export function coach(r: Report, now: boolean, paused = false): string[] {
  const by = new Map<MetricKey, Metric>(r.metrics.map((m) => [m.id, m]))
  const [train, ctl, steps, sleep, hrv, rhr, weight] = (['train', 'ctl', 'steps', 'sleep', 'hrv', 'rhr', 'weight'] as const).map((k) => by.get(k))
  const span = now ? 'in den letzten 30 Tagen' : 'in diesen 30 Tagen'
  const out: string[] = []

  // Training und Fitness
  const a: string[] = []
  const gap = train?.count ? longestGap(train) : 0
  if (train?.pair) {
    const [h, p] = train.pair
    const x = p > 0 ? h / p : 0
    const up = ctl?.verdict === 'better'
    const more = p > 0 && train.verdict === 'better'
    if (!h) a.push(`Du hast ${span} nicht trainiert.`)
    else if (!p) a.push(`Du bist ${span} wieder ins Training eingestiegen.`)
    else if (more) a.push(`Du hast ${span} ${x >= 2 ? 'viel' : x >= 1.3 ? 'deutlich' : 'etwas'} mehr trainiert als davor${up ? ', und das zahlt sich aus: Deine Fitness steigt' : ''}.`)
    else if (train.verdict === 'same') a.push(`Du hast ${span} etwa so viel trainiert wie davor.`)
    else a.push(`Du hast ${span} ${x < 0.6 ? 'deutlich' : 'etwas'} weniger trainiert als davor.`)
    if (ctl && !(more && up)) {
      if (up) a.push('Deine Fitness ist gestiegen.')
      else if (ctl.verdict === 'same') a.push('Deine Fitness hat sich dabei gehalten.')
      else if (ctl.verdict === 'worse') a.push(h > p ? 'Deine Fitness liegt trotzdem noch etwas unter dem Stand von davor.' : 'Deine Fitness ist dabei etwas gesunken. Das ist normal und lässt sich wieder aufholen.')
    }
    if (h) {
      const w = Math.round(perWeek(train))
      const main = train.main && BY[train.main]
      a.push(`Du warst ${w < 1 ? 'seltener als einmal' : w === 1 ? 'etwa einmal' : `etwa ${word(w)}mal`} pro Woche dran${main ? `, die meiste Zeit ${main}` : ''}${gap >= 7 ? `. Einmal lagen ${word(gap)} Tage Pause dazwischen` : ''}.`)
    }
  } else if (ctl?.verdict === 'better') a.push(`Deine Fitness ist ${span} gestiegen.`)
  if (a.length) out.push(a.join(' '))

  // Schlaf und Erholung
  const b: string[] = []
  const d = sleep ? lack(sleep) : 0
  if (sleep) {
    b.push(d >= LACK_H ? `Beim Schlaf ist noch Luft nach oben: Pro Nacht fehlt dir im Schnitt etwa ${spoken(d)} bis zu deinem Ziel.` : 'Du schläfst im Schnitt so viel, wie du dir vorgenommen hast.')
    if (sleep.verdict === 'better') b.push(d >= LACK_H ? 'Es ist aber schon mehr als davor.' : 'Das ist auch mehr als davor.')
    else if (sleep.verdict === 'worse') b.push('Davor war es mehr.')
  }
  const s: [string, Sign][] = [['HRV', sign(hrv, 'up')], ['Ruhepuls', sign(rhr, 'down')]]
  const names = (k: Sign) => s.filter((x) => x[1] === k).map((x) => x[0])
  const bad = names('bad')
  const good = names('good')
  const shows = (l: string[]) => (l.length === 2 ? 'zeigen HRV und Ruhepuls' : l[0] === 'HRV' ? 'zeigt die HRV' : 'zeigt der Ruhepuls')
  if (bad.length && good.length) b.push('HRV und Ruhepuls zeigen gerade in verschiedene Richtungen, daraus lässt sich noch nichts Klares ablesen.')
  else if (bad.length) b.push(`Dein Körper hat gerade mehr zu tun als sonst, das ${shows(bad)}. Das kann vom Training kommen, aber auch von wenig Schlaf, Stress oder einem Infekt.`)
  else if (good.length) b.push(`Dein Körper erholt sich gut, das ${shows(good)}.`)
  else if (names('calm').length) b.push(`${names('calm').length === 2 ? 'HRV und Ruhepuls bleiben' : names('calm')[0] === 'HRV' ? 'Die HRV bleibt' : 'Der Ruhepuls bleibt'} ruhig, dein Körper kommt mit der Belastung zurecht.`)
  if (b.length) out.push(b.join(' '))

  // Alltag und Gewicht
  const c: string[] = []
  const walk = steps ? mean(known(steps)) : null
  if (walk != null) c.push(walk >= STEPS_GOOD ? 'Im Alltag bist du viel auf den Beinen, das tut dir auch neben dem Training gut.' : walk >= 5000 ? 'Im Alltag bewegst du dich ordentlich, etwas mehr Gehen wäre noch drin.' : 'Im Alltag gehst du eher wenig.')
  if (weight?.verdict === 'same') c.push('Dein Gewicht ist stabil.')
  else if (weight?.verdict === 'changed' && weight.trend) c.push(`Dein Gewicht ist leicht ${weight.trend === 'up' ? 'gestiegen' : 'gesunken'}.`)
  if (c.length) out.push(c.join(' '))

  // genau ein Rat, der wichtigste zuerst
  if (now && !paused && out.length) {
    const tip =
      bad.length && !good.length ? 'Lass es ein paar Tage ruhiger angehen, bis sich die Werte wieder beruhigt haben.'
      : ctl && lastWeek(ctl) > FAST_WEEK ? 'Halte erst einmal dieses Niveau, statt noch mehr draufzupacken. Deine Fitness steigt gerade sehr schnell.'
      : sleep && d >= LACK_H ? 'Kümmere dich zuerst um den Schlaf. Schon etwas früher ins Bett an freien Tagen hilft deinem Körper, das Training zu verarbeiten.'
      : gap >= 7 ? 'Halte die Pausen kürzer. Eine kurze, lockere Einheit zwischendurch reicht schon.'
      : walk != null && walk < 5000 ? 'Bau mehr Wege zu Fuß ein, das bringt dir gerade am meisten.'
      : train?.count ? 'Mach so weiter. Regelmäßigkeit bringt dir mehr als einzelne harte Tage.' : null
    if (tip) out.push(`Mein Rat: ${tip}`)
  }
  return out
}
