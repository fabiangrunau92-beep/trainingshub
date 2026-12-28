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
const missing = (h: number) => { const t = spoken(h); return `${t.endsWith('Stunden') ? 'fehlen' : 'fehlt'} dir ${t.startsWith('über') ? '' : 'etwa '}${t} zu deinem Ziel` }

/** 1–2 Sätze unter jedem Wert: was die Zahl bedeutet, ohne den Text oben zu wiederholen */
export function note(m: Metric): string {
  const l = known(m)
  switch (m.id) {
    case 'train': {
      if (!m.count) return 'In diesem Zeitraum ist keine Einheit aufgezeichnet.'
      const w = Math.round(perWeek(m))
      const gap = longestGap(m)
      return `${w < 1 ? 'Das ist weniger als eine Einheit pro Woche' : `Das ${w === 1 ? 'ist' : 'sind'} etwa ${word(w)} Einheit${w === 1 ? '' : 'en'} pro Woche`}, ${gap <= 3 ? 'und lange Pausen gab es dabei keine.' : `die längste Pause dauerte ${word(gap)} Tage.`}`
    }
    case 'ctl':
      return `So viel Training ist dein Körper gewohnt${
        lastWeek(m) > FAST_WEEK ? '. Der Wert steigt gerade sehr schnell, also gönn dir auch ruhige Tage.'
        : m.verdict === 'better' ? ', und es ist mehr als vor einem Monat.'
        : m.verdict === 'worse' ? '. Mit regelmäßigen Einheiten geht es wieder nach oben.'
        : m.verdict === 'same' ? ', und dieses Niveau hältst du gut.' : '.'}`
    case 'steps': {
      const v = mean(l)
      const km = Math.round((v * 0.7) / 1000)
      return `Das ${km === 1 ? 'ist rund ein Kilometer' : `sind rund ${km} Kilometer`} zu Fuß am Tag, ${v >= STEPS_GOOD ? 'laut Studien ein richtig guter Bereich für die Gesundheit.' : 'und bis etwa 8.000 Schritte lohnt sich laut Studien jedes bisschen mehr.'}`
    }
    case 'kcal': {
      const both = m.points.filter((p) => p.v && p.part != null)
      if (!both.length) return 'Das ist dein gesamter Verbrauch, also Grundbedarf und Bewegung zusammen.'
      const rest = 1 - both.reduce((s, p) => s + p.part!, 0) / both.reduce((s, p) => s + p.v!, 0)
      const top = both.reduce((a, b) => (b.part! > a.part! ? b : a))
      return `Rund ${Math.round(rest * 20) * 5} % davon braucht dein Körper schon in Ruhe, der Rest kommt vom Bewegen, am meisten am ${dm(top.date)}`
    }
    case 'sleep': {
      const d = lack(m)
      const a = d >= LACK_H ? `Pro Nacht ${missing(d)}` : d > -LACK_H ? 'Damit bist du ziemlich genau bei deinem Ziel' : 'Damit schläfst du sogar mehr, als du dir vorgenommen hast'
      if (l.length < 6) return `${a}.`
      if (sd(l) > 1) return `${a}. Deine Nächte sind aber sehr unterschiedlich lang, von ${hmH(Math.min(...l))} bis ${hmH(Math.max(...l))} Stunden.`
      return `${a}, ${d >= LACK_H ? 'dafür' : 'und'} sind deine Nächte recht gleichmäßig lang.`
    }
    case 'hrv':
      return `Eine höhere HRV als sonst spricht für gute Erholung${
        m.trend === 'up' ? ', und zuletzt ist deine gestiegen.' : m.trend === 'down' ? '. Zuletzt lag deine niedriger, also gönn dir etwas Ruhe.' : m.trend === 'same' ? ', deine ist stabil geblieben.' : '. Für einen Trend braucht es noch ein paar Nächte.'}`
    case 'rhr':
      return `Je niedriger der Ruhepuls, desto ausgeruhter bist du meistens${
        m.trend === 'down' ? ', und zuletzt ist deiner gesunken.' : m.trend === 'up' ? '. Zuletzt lag deiner höher, dahinter stecken oft Müdigkeit, Stress oder ein Infekt.' : m.trend === 'same' ? ', deiner ist stabil geblieben.' : '. Für einen Trend braucht es noch ein paar Nächte.'}`
    case 'weight':
      return m.verdict === 'same' ? 'Dein Gewicht hält sich, kleine Sprünge von Tag zu Tag kommen meist vom Essen und Trinken.' : 'Achte hier auf den Schnitt, denn einzelne Tage schwanken durch Essen und Trinken.'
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
 * Fließtext in höchstens drei kurzen Absätzen mit rotem Faden: Training und Fitness, wie der Körper es verkraftet, ein Rat.
 * Gewicht und Einzelheiten stehen nur unten beim Wert. now = Zeitraum endet heute (sonst kein Rat);
 * paused = krank, verletzt oder im Urlaub: dann kein Rat zum Training.
 */
export function coach(r: Report, now: boolean, paused = false): string[] {
  const by = new Map<MetricKey, Metric>(r.metrics.map((m) => [m.id, m]))
  const [train, ctl, steps, sleep, hrv, rhr] = (['train', 'ctl', 'steps', 'sleep', 'hrv', 'rhr'] as const).map((k) => by.get(k))
  const du = (verb: string) => (now ? `Du ${verb} zuletzt` : `In diesen 30 Tagen ${verb} du`)
  const fit = ctl?.verdict
  const walk = steps ? mean(known(steps)) : null
  const out: string[] = []

  // Training und Fitness
  const a: string[] = []
  const gap = train?.count ? longestGap(train) : 0
  if (train?.pair) {
    const [h, p] = train.pair
    const x = p > 0 ? h / p : 0
    /** Satz zur Fitness anhängen, passend zur Veränderung des Trainings */
    const add = (first: string, t: { better: string; same: string; worse: string }) => a.push(fit === 'better' || fit === 'same' || fit === 'worse' ? `${first}${t[fit]}` : `${first}.`)
    const back = '. Deine Fitness ist dadurch gesunken, aber das holst du wieder auf.'
    if (!h) add(`${du('hast')} Trainingspause gemacht`, { better: '.', same: ', deine Fitness hat sich trotzdem gehalten.', worse: back })
    else if (!p) add(`${du('bist')} wieder ins Training eingestiegen`, { better: ', und deine Fitness steigt schon.', same: '.', worse: '.' })
    else if (train.verdict === 'better') add(`${du('hast')} ${x >= 2 ? 'viel' : x >= 1.3 ? 'deutlich' : 'etwas'} mehr trainiert`, { better: ', und das zahlt sich aus: Deine Fitness steigt.', same: ', und deine Fitness hält sich.', worse: ', nur deine Fitness hinkt noch etwas hinterher.' })
    else if (train.verdict === 'same') add(`${du('hast')} so viel trainiert wie davor`, { better: ', und deine Fitness ist trotzdem gestiegen.', same: ', und deine Fitness hält sich.', worse: ', nur deine Fitness ist etwas gesunken.' })
    else add(`${du('hast')} ${x < 0.6 ? 'deutlich' : 'etwas'} weniger trainiert`, { better: ', und deine Fitness ist trotzdem gestiegen.', same: ', und deine Fitness hat sich trotzdem gehalten.', worse: back })
    if (h) {
      const w = Math.round(perWeek(train))
      const main = train.main && BY[train.main]
      a.push(`Du warst ${w < 1 ? 'seltener als einmal' : w === 1 ? 'etwa einmal' : `etwa ${word(w)}mal`} pro Woche dran${main ? `, vor allem ${main}` : ''}${gap >= 7 ? `, einmal mit ${word(gap)} Tagen Pause` : walk != null && walk >= STEPS_GOOD ? ', und auch im Alltag bist du viel zu Fuß unterwegs' : ''}.`)
    }
  } else if (fit === 'better') a.push('Deine Fitness ist gestiegen.')
  if (a.length) out.push(a.join(' '))

  // Erholung und Schlaf: hängen zusammen, deshalb ein Gedanke
  const b: string[] = []
  const s: [string, Sign][] = [['HRV', sign(hrv, 'up')], ['Ruhepuls', sign(rhr, 'down')]]
  const names = (k: Sign) => s.filter((n) => n[1] === k).map((n) => n[0])
  const [bad, good, calm] = [names('bad'), names('good'), names('calm')]
  const shows = (l: string[]) => (l.length === 2 ? 'zeigen HRV und Ruhepuls' : l[0] === 'HRV' ? 'zeigt die HRV' : 'zeigt der Ruhepuls')
  const d = sleep ? lack(sleep) : 0
  const short = d >= LACK_H
  const miss = `pro Nacht ${missing(d)}${sleep?.verdict === 'better' ? ', immerhin weniger als davor' : ''}.`
  const warn = bad.length > 0 && !good.length
  if (warn) {
    b.push(`Dein Körper hat ${now ? 'gerade ' : ''}mehr zu tun als sonst, das ${shows(bad)}.`)
    b.push(short ? `Ein Grund kann der Schlaf sein, denn ${miss}` : sleep ? 'Am Schlaf liegt es eher nicht, vielleicht am Training, an Stress oder einem Infekt.' : 'Das kann am Training liegen, an Stress oder einem Infekt.')
  } else {
    if (bad.length) b.push('HRV und Ruhepuls zeigen gerade in verschiedene Richtungen.')
    else if (good.length) b.push(`Dein Körper erholt sich gut, das ${shows(good)}.`)
    else if (calm.length) b.push(`Dein Körper ${out.length ? 'kommt damit gut zurecht' : 'ist im Gleichgewicht'}, das ${shows(calm)}.`)
    if (short) b.push(`${b.length && !bad.length ? 'Nur beim' : 'Beim'} Schlaf ist noch Luft: ${miss[0].toUpperCase()}${miss.slice(1)}`)
    else if (sleep) b.push(b.length && !bad.length ? 'Auch dein Schlaf passt.' : 'Dein Schlaf passt.')
  }
  if (b.length) out.push(b.join(' '))

  // genau ein Rat, der wichtigste zuerst
  if (now && !paused && (out.length || walk != null)) {
    const tip =
      warn ? 'Nimm ein paar Tage Tempo raus, bis sich die Werte beruhigt haben.'
      : ctl && lastWeek(ctl) > FAST_WEEK ? 'Bleib erst mal auf diesem Niveau und pack nicht noch mehr drauf, denn deine Fitness steigt gerade sehr schnell.'
      : short ? 'Geh an freien Tagen etwas früher ins Bett, dann verarbeitet dein Körper das Training besser.'
      : gap >= 7 ? 'Halte die Pausen kürzer, schon eine lockere kurze Einheit zwischendurch hilft.'
      : walk != null && walk < 5000 ? 'Geh im Alltag öfter zu Fuß, da ist für dich gerade am meisten drin.'
      : train?.count ? 'Mach genau so weiter, denn Dranbleiben bringt mehr als einzelne harte Tage.' : null
    if (tip) out.push(`Mein Rat: ${tip}`)
  }
  return out
}
