/**
 * Prüfer für jeden Satz des Coaches, bevor er erscheint. Zweite Sicherung nach coach/claim: Die Belege entscheiden, was
 * gesagt werden darf; dieser Prüfer liest den fertigen Text und findet Formulierungen, die mehr behaupten.
 * Ein beanstandeter Satz wird abgeschwächt, wenn das sicher geht, sonst gestrichen. Die Muster sind technische Regeln:
 * Sie kennen die Wendungen dieser App und ersetzen kein Sprachverständnis.
 */
import { atLeast, type Claim } from './claim'
import type { Picture } from './coachEngine'

export type Problem = 'cause' | 'diagnosis' | 'overconfident' | 'missing' | 'outlier' | 'device' | 'plateau' | 'load' | 'state'
export interface Hit { kind: Problem; sentence: string }
/** was der Prüfer über die Lage wissen muss */
export interface Ground { claims: Claim[]; missing: string[] }
export const groundOf = (p: Picture): Ground => ({ claims: p.findings.map((f) => f.claim), missing: p.missing })

/** ganze Wörter, auch mit Umlaut am Anfang (\b kennt nur a bis z) */
const words = (w: string, loose = true) => new RegExp(`(?<![\\p{L}\\d])(?:${w})(?![\\p{L}])`, loose ? 'iu' : 'u')
const HEDGE = words(String.raw`kann|können|kannst|könnte\p{L}*|möglich\p{L}*|vielleicht|wahrscheinlich|vermutlich|oft|häufig|meist\p{L}*|manchmal|eventuell|spricht für|sprechen für|nicht|kein\p{L}*|offen|ob|zum Beispiel|infrage|geschätzt|falls|wenn|rechnerisch|im Schnitt|im Mittel`)
/** Begründung einer Empfehlung, keine Ursache im Körper */
const CHOICE = words(String.raw`ich|plane|lass|mach|geh|würde|liegt der harte|bleibt es|halte ich|damit`)
const BODY = words(String.raw`HRV|Ruhepuls|Puls|Erholung\p{L}*|Leistung\p{L}*|Ausdauer|Fitness\p{L}*|müde|Müdigkeit|Schlaf\p{L}*|Körper|langsamer|schneller|stärker|schwächer|Form`)
const CAUSE = words(String.raw`weil|wegen|dadurch|deswegen|aufgrund|führt zu|führen zu|verursacht\p{L}*|liegt an|liegt am|kommt von|kommt vom|ist schuld|ist der Grund|sorgt dafür|macht dich|hat dich`)
const ILLNESS = words(String.raw`Übertrainingssyndrom|Übertraining|übertrainiert|Infekt|Infektion|Entzündung|Grippe|Herzrhythmus\p{L}*|Vorhofflimmern|Depression\p{L}*|Burnout|Schlafapnoe|Schlafstörung|Eisenmangel|Blutarmut|Long Covid|Herzerkrankung`)
const ASSERT = words(String.raw`du hast|du bist|du leidest|deutet auf|zeigt ein\p{L}*|ist ein\p{L}*|das ist|klares Zeichen|Anzeichen für`)
const SURE = words(String.raw`definitiv|garantiert|zweifellos|beweist|bewiesen|eindeutig|ganz sicher|mit Sicherheit|auf jeden Fall|hundertprozentig|immer wenn|zwangsläufig`)
const NEG = words(String.raw`nicht|kein\p{L}*|nie|ob|kann ich nicht`)
const TREND = words(String.raw`seit (Tagen|Wochen|einigen)|Trend|wird schlechter|wird besser|dauerhaft|anhaltend`)
const STALL = words(String.raw`Stillstand|Plateau|steht still|stagnier\p{L}*|auf der Stelle|geht es nicht voran`)
const MODEL = words(String.raw`CTL|ATL|TSB|Fitnesspunkte|Trainingslast|Belastung|Last|Formwert`, false)
const STATE = words(String.raw`erholt|ausgeruht|frisch|müde|erschöpft|übermüdet`)
/** Zustand des Körpers als Tatsache, obwohl die App nur Werte kennt */
const BEING = words(String.raw`du (?:bist|warst|hast dich) (?:\p{L}+ ){0,3}?(?:erholt|ausgeruht|frisch|belastbar|müde|erschöpft|bereit)|bist du (?:\p{L}+ ){0,3}?(?:erholt|ausgeruht|frisch|müde|erschöpft)|(?:erholt|ausgeruht|müde|erschöpft) bist du|dein Körper (?:ist|hat|braucht|konnte|erholt|kennt)`)
const NERVES = words(String.raw`\p{L}* ?Nervensystem\p{L}*`)
const SAID = words(String.raw`Messwerten|rechnerisch|errechnet\p{L}*|Erholungswert|Schlafmodell|Schätzung|fühlst|angegeben|getippt`)
const NOW = words('heute|liegt|ist'), PAST = words('gestern|davor|drei Tagen|drei Morgen')
const SHIFTED = words('niedriger|höher|besser|schlechter|gestiegen|gesunken'), USUAL = words('als sonst|als üblich|als zuvor|deutlich|klar')
const COMPUTED = words(String.raw`errechnet\p{L}*|Modell|ich`)
const GAP = /(fehl|noch kein|keinen Wert|unvollständig|nicht gemessen|gestern|ohne|ob )/i
const METRIC: [string, RegExp][] = [['HRV', /\bHRV\b/], ['Ruhepuls', /\bRuhepuls\b/], ['Schlaf', /\b(letzte Nacht|heute Nacht geschlafen)\b/i]]

/** Sätze trennen; Zahlen wie „3.“ oder „1.1.“ und Titel in Anführungszeichen bleiben ganz */
export const sentences = (t: string): string[] => t.split(/(?<=[a-zäöüß%“)][.!?:]|[.!?]“)\s+(?=[A-ZÄÖÜ„])/)

export function inspect(text: string, g: Ground): Hit[] {
  const out: Hit[] = []
  for (const raw of sentences(text)) {
    const s = raw.replace(/„[^“]*“/g, '„“'), add = (kind: Problem) => out.push({ kind, sentence: raw })
    const of = (...ids: string[]) => g.claims.filter((c) => ids.includes(c.id))
    if (CAUSE.test(s) && BODY.test(s) && !HEDGE.test(s) && !CHOICE.test(s)) add('cause')
    if (ILLNESS.test(s) && ASSERT.test(s) && !HEDGE.test(s)) add('diagnosis')
    if (SURE.test(s) && !NEG.test(s)) add('overconfident')
    // Aussage über den heutigen Wert, obwohl er fehlt
    for (const [name, re] of METRIC) if (g.missing.includes(name) && re.test(s) && NOW.test(s) && !GAP.test(s) && !HEDGE.test(s) && !PAST.test(s)) add('missing')
    // ein Tag ist kein Trend
    if (TREND.test(s) && /\b(HRV|Ruhepuls)\b/.test(s) && !of('signs3').length && !HEDGE.test(s)) add('outlier')
    // Vergleich mit Werten einer anderen Uhr
    if (SHIFTED.test(s) && /\b(HRV|Ruhepuls)\b/.test(s) && USUAL.test(s)) {
      const c = of('signs3', 'signs1', 'hrvlow', 'rhrhigh')
      if (c.length && c.every((x) => x.issues.includes('device')) && !/vergleich/i.test(text)) add('device')
    }
    if (STALL.test(s) && !NEG.test(s) && !of('flat').some((c) => atLeast(c.level, 'emerging'))) add('plateau')
    if (NERVES.test(s) || (BEING.test(s) && !SAID.test(s) && !HEDGE.test(s))) add('state')
    // aus einem Lastwert folgt kein Zustand des Körpers
    if (MODEL.test(s) && STATE.test(s) && !HEDGE.test(s) && !COMPUTED.test(s)) add('load')
  }
  return out
}

/** Sätze abschwächen, bei denen das ohne Verlust geht */
const SOFTER: Partial<Record<Problem, (s: string) => string>> = {
  cause: (s) => s.replace(/\bliegt (an|am)\b/, 'kann $1').replace(/^(.*\bkann (?:an|am)\b[^.]*)\.$/, '$1 liegen.'),
  overconfident: (s) => s.replace(/\b(definitiv|garantiert|zweifellos|eindeutig|ganz sicher|mit Sicherheit|auf jeden Fall|hundertprozentig|zwangsläufig)\b/gi, 'wahrscheinlich').replace(/\bbeweist\b/gi, 'spricht für'),
  plateau: () => 'Ob du gerade auf der Stelle trittst, lässt sich nicht sicher sagen, dafür fehlen vergleichbare Einheiten.',
}
const NOTHING = 'Dazu kann ich aus deinen Daten gerade nichts Sicheres sagen.'

/** Text so, wie er erscheinen darf */
export function guard(text: string, g: Ground): string {
  const bad = inspect(text, g)
  if (!bad.length) return text
  const out = sentences(text).flatMap((s) => {
    const hit = bad.filter((h) => h.sentence === s)
    if (!hit.length) return [s]
    const soft = hit.reduce((t, h) => SOFTER[h.kind]?.(t) ?? '', s)
    return soft && soft !== s && !inspect(soft, g).length ? [soft] : []
  })
  return out.length ? out.join(' ') : NOTHING
}
