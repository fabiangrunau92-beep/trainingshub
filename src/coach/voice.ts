/**
 * Die Sprache des Coaches. Hier entsteht kein Urteil: Jeder Satz gehört zu einer Beobachtung aus coach/coachEngine oder
 * einem Plantag aus coach/weekPlan und benutzt nur deren Werte. Abwechslung kommt aus mehreren Fassungen je Aussage,
 * die tageweise wechseln; am selben Tag bleibt der Wortlaut gleich.
 * Regeln: verbundene Sätze, Zahl nur, wenn sie etwas sagt, mögliche Zusammenhänge als möglich, keine Diagnose,
 * keine erfundenen Gefühle oder Erlebnisse.
 */
import { spotName } from '../utils/feelAsk'
import { word } from '../utils/reportCoach'
import { KIND_LABEL } from '../utils/shifts'
import { toClock } from '../utils/sleepPlan'
import { ISSUE_TEXT, LEVEL_TEXT, type Claim } from './claim'
import type { Finding, FindingId, Picture } from './coachEngine'
import type { Brake } from './performance'
import { isHardKind } from './sessions'
import { groundOf, guard } from './validate'
import { PERIOD_LABEL, windowOf, type PlanDay, type Review, type WeekPlan } from './weekPlan'

const dayNo = (iso: string) => Math.floor(Date.parse(iso) / 864e5)
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
/** aufeinanderfolgende Tage nehmen aufeinanderfolgende Fassungen, nie zweimal dieselbe hintereinander */
export const pick = <T>(l: T[], day: string, id = ''): T => l[(dayNo(day) + hash(id)) % l.length]
const d1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',').replace(',0', '')
const pct = (v: number) => `${d1(Math.abs(v) * 100)} %`
const pace = (v: number) => { const s = Math.round(1000 / v); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const inDays = (n: number) => (n < 14 ? `${word(n)} Tagen` : n < 60 ? `${word(Math.floor(n / 7))} Wochen` : `${word(Math.floor(n / 30))} Monaten`)
export const weekday = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long' })
export const rel = (iso: string, day: string) => { const n = dayNo(iso) - dayNo(day); return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === -1 ? 'gestern' : n === 2 ? 'übermorgen' : n === -2 ? 'vorgestern' : `am ${weekday(iso)}` }
const cap = (t: string) => t[0].toUpperCase() + t.slice(1)
const SPORT_IN: Record<string, string> = { run: 'beim Laufen', rideOut: 'draußen auf dem Rad', rideIn: 'auf der Rolle' }

/** Leistung bei gleichem Puls in Worten, mit echten Werten */
function at(f: Finding): string {
  const { g, a, b, hr } = f.v as { g: string; a: number; b: number; hr: number }
  return g === 'run' ? `Bei Puls ${hr} läufst du jetzt etwa ${pace(b)} statt ${pace(a)} pro Kilometer` : `Bei Puls ${hr} trittst du jetzt etwa ${Math.round(b)} statt ${Math.round(a)} Watt`
}

const BRAKE: Record<Brake, [string, string]> = {
  irregular: ['In den letzten zwölf Wochen gab es mehrere mit weniger als zwei Einheiten', 'Zwei bis drei feste Einheiten pro Woche wären ein guter erster Versuch'],
  tired: ['Dein Erholungswert lag in den letzten Wochen im Schnitt eher niedrig', 'Du könntest eine leichtere Woche und etwas mehr Schlaf ausprobieren'],
  toohard: ['Ein großer Teil deiner Trainingszeit ist hart', 'Du könntest ausprobieren, die lockeren Einheiten bewusst ruhiger zu machen'],
  nohard: ['Harte Einheiten gibt es bei dir kaum', 'Eine pro Woche wäre ein neuer Reiz, den du ausprobieren könntest'],
  grey: ['Viel von deinem Training liegt im mittleren Bereich', 'Du könntest klarer zwischen locker und hart trennen. Ob das bei dir mehr bringt, ist offen'],
  volume: ['Du trainierst zurzeit eher wenig', 'Etwas mehr lockere Zeit wäre ein möglicher nächster Schritt'],
}

type Line = (f: Finding) => string[]
/** Was mir auffällt. Fassung für „erste Hinweise“ und „gut gestützt“; was nur beobachtet ist, steht in CALM */
const SAY: Record<FindingId, Line> = {
  nodata: () => ['Ich kenne dich noch kaum, weil erst wenige Tage mit Werten da sind. Nach etwa zwei Wochen kann ich dich besser einschätzen.'],
  short: (f) => [`Ich kenne erst ${f.v.n} Tage von dir. Nimm meine Einschätzung deshalb als groben Anhaltspunkt.`],
  late: (f) => [`Von heute fehlen noch Werte (${f.v.what}). Sobald deine Uhr sie überträgt, schaue ich noch einmal drauf.`, `Mir fehlen von heute noch Werte (${f.v.what}), meine Einschätzung ist also unvollständig.`],
  faulty: (f) => [`Beim Wert ${f.v.what} stand zuletzt etwas, das kaum stimmen kann. Ich habe diesen Messwert ignoriert.`],
  device: (f) => [`Seit ${f.v.days === 1 ? 'einem Tag' : `${word(f.v.days as number)} Tagen`} läuft eine neue Messreihe, vermutlich nach einem Uhrenwechsel oder einer Lücke. Alte und neue Werte lassen sich nicht direkt vergleichen, deshalb bin ich bei HRV und Ruhepuls vorsichtig.`],
  pain: (f) => (f.v.at === 'chest'
    ? ['Du hast Schmerzen in der Brust angegeben. Mach damit keinen Sport und lass es ärztlich abklären. Bei Druck, Atemnot oder Ausstrahlung in Arm, Rücken oder Kiefer ruf sofort die 112.']
    : [`Du hast Schmerzen angegeben (${spotName(f.v.at as string)})${(f.v.days as number) >= 3 ? `, und das an ${f.v.days} der letzten sieben Tage` : ''}. Darauf nehme ich im Plan Rücksicht.${(f.v.days as number) >= 3 ? ' Wenn es so bleibt, lass die Stelle ärztlich ansehen.' : ''}`]),
  ill: () => ['Du hast Krankheitsanzeichen angegeben. Dann hat Training gerade keinen Vorrang.', 'Du hast angegeben, dass du dich angeschlagen fühlst. Heute würde ich nichts erzwingen.'],
  feels: (f) => [`Du hast heute ${f.v.what} angegeben. Das zählt für mich mehr als gute Messwerte.`, `Du hast heute ${f.v.what} angegeben, deshalb plane ich nichts Hartes.`],
  signs3: () => [
    'Deine HRV ist seit drei Tagen niedriger als sonst, und gleichzeitig ist dein Ruhepuls erhöht. Woher das kommt, kann ich nicht sagen. Ich würde im Moment nichts erzwingen.',
    'HRV runter, Ruhepuls rauf, und das seit drei Tagen. Dafür kommen Schlaf, Stress, Training, Alkohol, Wärme oder ein Infekt infrage, mehr verraten die Werte nicht.',
    'Seit drei Tagen ist deine HRV niedriger und dein Ruhepuls höher als sonst. Den Grund kenne ich nicht, aber harte Einheiten können ein paar Tage warten.',
  ],
  signs1: (f) => [
    `Heute sind HRV und Ruhepuls beide schlechter als bei dir üblich.${f.v.night ? ' Ein Nachtdienst kann beide verschieben.' : ' Ein einzelner Tag sagt noch wenig, morgen wissen wir mehr.'}`,
    `HRV und Ruhepuls liegen heute beide außerhalb deines normalen Bereichs.${f.v.night ? ' Nach einem Nachtdienst lässt sich das kaum deuten.' : ' Das kann ein Ausreißer sein, ich würde es trotzdem ruhig angehen.'}`,
  ],
  hrvlow: () => ['Deine HRV ist heute niedriger als sonst, der Ruhepuls dagegen im üblichen Bereich. Ein einzelner Wert sagt wenig, deshalb ändere ich daran nichts.', 'Die HRV liegt heute unter deinem normalen Bereich. Der Ruhepuls zieht nicht mit, deshalb beobachte ich das nur.'],
  rhrhigh: (f) => [`Dein Ruhepuls ist heute mit ${f.v.rhr} höher als üblich, die HRV aber im üblichen Bereich. Das kann zum Beispiel an Wärme, Alkohol oder wenig Schlaf liegen.`, `Der Ruhepuls liegt mit ${f.v.rhr} etwas über deinem normalen Bereich, die HRV passt. An einem einzelnen Tag beobachte ich das nur.`],
  body: (f) => {
    if ((f.v.avg as number) < 0) return ['Dein Erholungswert liegt heute im mittleren Bereich. Ob das für dich üblich ist, weiß ich erst mit mehr Vergleichstagen.']
    const low = (f.v.rec as number) < (f.v.avg as number) - 4, high = (f.v.rec as number) > (f.v.avg as number) + 4
    return low
      ? ['Dein Erholungswert liegt heute etwas unter deinem Durchschnitt, aber noch im mittleren Bereich.', 'Beim Erholungswert ist heute etwas weniger drin als bei dir üblich. Auffällig niedrig ist er nicht.']
      : high
        ? ['Dein Erholungswert ist heute etwas besser als in den letzten Wochen.', 'Für deine Verhältnisse ist der Erholungswert heute ganz gut, ganz oben liegt er nicht.']
        : ['Dein Erholungswert ist heute ungefähr so wie meistens.', 'Beim Erholungswert sehe ich heute nichts Besonderes, weder nach oben noch nach unten.']
  },
  recovered: () => ['Dein Erholungswert ist heute gut.', 'Nach deinen Messwerten bist du heute gut erholt. Entscheidend ist, ob es sich auch so anfühlt.', 'Dein Erholungswert ist heute hoch. Fühlst du dich trotzdem müde, zählt das mehr.'],
  lowrec: (f) => [`Dein Erholungswert ist heute niedrig.${f.v.night ? ' Nach einem Nachtdienst ist das nicht ungewöhnlich.' : ''}`, `Nach deinen Messwerten bist du heute nicht gut erholt.${f.v.night ? ' Der Nachtdienst kann dazu beitragen.' : ''}`, 'Ich würde heute Tempo rausnehmen, denn dein Erholungswert ist niedrig.'],
  night1: (f) => [
    `Die letzte Nacht war mit ${d1(f.v.h as number)} Stunden kurz${f.v.prevShort ? ', und die davor auch schon' : f.v.week ? ', insgesamt schläfst du diese Woche aber genug' : ''}.${f.v.prevShort ? ' Wird die nächste wieder so kurz, würde ich das Training anpassen.' : ''}`,
    `Du hast nur ${d1(f.v.h as number)} Stunden geschlafen.${f.v.week ? ' Der Rest der Woche war in Ordnung, deshalb ändere ich erst einmal nichts.' : f.v.prevShort ? ' Das ist die zweite kurze Nacht hintereinander.' : ''}`,
  ],
  nights: (f) => [
    `Was mir auffällt, ist dein Schlaf. Die letzten ${word(f.v.n as number)} Nächte waren alle kurz, im Schnitt ${d1(f.v.avg as number)} Stunden.`,
    `Du hast jetzt ${word(f.v.n as number)} kurze Nächte hintereinander. Mehr Schlaf wäre gerade mein erster Vorschlag.`,
  ],
  sleepdebt: (f) => [`In den letzten sieben Nächten fehlen nach meiner Schätzung rund ${d1(f.v.h as number)} Stunden Schlaf.`, `Dein Schlaf hinkt etwas hinterher, über die Woche fehlen geschätzt rund ${d1(f.v.h as number)} Stunden.`],
  sleepok: () => ['Beim Schlaf erreichst du gerade dein Ziel, dabei würde ich bleiben.', 'Du kommst im Moment auf genug Stunden Schlaf für dein Ziel.'],
  sleepperf: (f) => [`Du schläfst zuletzt etwa ${f.v.less} Minuten weniger als in den Wochen davor. In deiner Leistung bei gleichem Puls sehe ich bisher keinen Rückgang. Ob sich das später noch zeigt, kann ich nicht sagen.`, `Dein Schlaf ist etwas kürzer geworden, rund ${f.v.less} Minuten pro Nacht. Deine Leistung bei gleichem Puls ist bisher nicht gesunken, im Auge behalten würde ich es trotzdem.`],
  irregular: (f) => [`Deine Nächte sind sehr unterschiedlich lang.${f.v.duty ? ' Mit Schichtdienst ist das kaum zu vermeiden.' : ''}`],
  afternight: () => ['Du kommst aus dem Nachtdienst. Die Werte von heute lassen sich dann schlecht mit normalen Tagen vergleichen.', 'Nach dem Nachtdienst würde ich heute zuerst Schlaf nachholen.'],
  nightahead: () => ['Heute Nacht hast du Dienst, also spar dir etwas Kraft.', 'Vor dem Nachtdienst würde ich heute nichts Hartes machen.'],
  rising: () => ['Dein Erholungswert sieht noch gut aus. Die errechnete Belastung steigt allerdings schnell, deshalb würde ich die nächste harte Einheit lieber etwas schieben.', 'Der Erholungswert ist noch gut, die errechnete Last der letzten Tage aber deutlich höher als gewohnt. Ob die Müdigkeit noch nachkommt, zeigt sich erst in ein paar Tagen.'],
  loadhigh: (f) => [
    `${(f.v.more as number) >= 10 ? `Deine Trainingslast war in der letzten Woche rund ${f.v.more} % höher, als du gewohnt bist.` : 'Die errechnete Trainingslast der letzten Tage ist hoch im Vergleich zu den Wochen davor.'} ${f.v.danger ? 'Ich würde jetzt ein paar ruhigere Tage einlegen.' : 'Ich würde das Niveau erst einmal halten, statt noch etwas draufzulegen.'}`,
    `Die Trainingslast ist zuletzt schnell gestiegen. ${f.v.danger ? 'Vorsichtshalber würde ich ein paar lockere Tage einschieben.' : 'Noch mehr würde ich in den nächsten Tagen nicht draufpacken.'}`,
  ],
  loaddrop: (f) => [`Deine Trainingslast war zuletzt etwa ${f.v.less} % niedriger als sonst. Wenn das so gewollt war, ist es völlig in Ordnung.`, 'Die letzte Woche war beim Training ruhiger als üblich. Das darf sein. Dauert es länger, geht meist etwas Ausdauer verloren.'],
  streak: (f) => [`Du hast ${word(f.v.n as number)} Tage am Stück trainiert. ${(f.v.n as number) >= 6 ? 'Ich würde jetzt eine Pause einlegen.' : 'Ich würde bald einen freien Tag einplanen.'}`],
  mono: () => ['Die Trainingslast ist jeden Tag ähnlich. Mehr Unterschied zwischen locker und hart wäre einen Versuch wert.'],
  gap: (f) => [`Die letzte Einheit in deinen Daten ist ${inDays(f.v.n as number)} her. Steig kurz und locker wieder ein.`, `Seit ${inDays(f.v.n as number)} sehe ich kein Training in deinen Daten. Schlimm ist das nicht, nur den Einstieg würde ich kleiner halten als das, was du davor gewohnt warst.`],
  regen: () => ['Du hast mehrere volle Wochen hinter dir, deshalb plane ich jetzt eine leichtere. Das ist eine Faustregel.', 'Nach den letzten Wochen würde ich eine leichtere Woche einschieben.'],
  chance: (f) => [`Nach deinen Werten passt heute etwas Hartes${(f.v.ago as number) < 99 ? ', und die letzte harte Einheit liegt weit genug zurück' : ''}. Entscheide beim Aufwärmen, ob es sich auch so anfühlt.`, 'Wenn du diese Woche einmal richtig Gas geben willst, würde ich heute nehmen, sofern du dich frisch fühlst.'],
  up: (f) => [`${at(f)}, das sind ${pct(f.v.pct as number)} mehr. Das spricht für Fortschritt.`, `Deine Ausdauer entwickelt sich wahrscheinlich gut. ${at(f)}.`, `Gute Nachricht ${SPORT_IN[f.v.g as string]}: ${at(f)}.`],
  updespite: (f) => [`${at(f)}. Gleichzeitig liegt dein Erholungswert niedriger als zuvor. Ob beides zusammenhängt, kann ich nicht sagen, im Auge behalten würde ich es.`, `Deine Leistung bei gleichem Puls steigt, dein Erholungswert ist zuletzt gesunken. ${at(f)}. Ein Warnsignal ist das nicht automatisch.`],
  flat: (f) => [`${cap(SPORT_IN[f.v.g as string])} hat sich deine Leistung bei gleichem Puls seit einigen Wochen kaum verändert.${f.v.brake ? ` ${BRAKE[f.v.brake as Brake][0]}, das könnte ein Grund sein.` : ''}`, `Bei gleichem Puls leistest du ${SPORT_IN[f.v.g as string]} ungefähr so viel wie in den Monaten davor.${f.v.brake ? ` ${BRAKE[f.v.brake as Brake][0]}. Dort würde ich zuerst ansetzen.` : ''}`],
  down: (f) => [`${cap(SPORT_IN[f.v.g as string])} leistest du bei gleichem Puls gerade ${pct(f.v.pct as number)} weniger als zuvor. ${f.v.tired ? 'Die errechnete Ermüdung ist gerade hoch, das kann dazu beitragen.' : f.v.less ? 'Deine Trainingslast ist auch gesunken, das kann dazu beitragen.' : 'Woran es liegt, kann ich aus den Daten nicht sagen.'}`],
  goal: (f) => {
    const w = f.v.weeks as number, t = `${f.v.name}`, l = `${w === 1 ? 'eine Woche' : `${word(w)} Wochen`}`
    return f.v.status === 'taper' ? [`Dein Ziel „${t}“ steht direkt bevor. Jetzt hilft weniger Umfang meist mehr als zusätzliches Training.`]
      : f.v.status === 'ok' ? [`Für „${t}“ bist du nach meinem Richtwert auf Kurs, es ${w === 1 ? 'ist' : 'sind'} noch ${l}.`]
        : f.v.status === 'steep' ? [`Bis „${t}“ ${w === 1 ? 'ist' : 'sind'} es noch ${l}. Meinen Richtwert an Fitnesspunkten erreichst du in dieser Zeit wahrscheinlich nicht. Ein späterer Termin oder ein kleineres Ziel wäre realistischer.`]
          : [`Bis „${t}“ ${w === 1 ? 'ist' : 'sind'} es noch ${l}, und deine Fitnesspunkte steigen langsamer als mein Richtwert dafür.`]
  },
}

const because = (c: Claim) => { const i = c.issues.filter((x) => x !== 'model' && x !== 'single'); return i.length ? `, weil ${ISSUE_TEXT[i[0]]}` : '' }
/** Fassung für die Stufe „nur beobachtet“: Wert nennen, nichts daraus folgern */
const CALM: Partial<Record<FindingId, Line>> = {
  signs3: (f) => [`An den letzten drei Morgen war die HRV niedriger und der Ruhepuls höher als sonst. Deuten lässt sich das gerade nicht gut${because(f.claim)}.`],
  nights: (f) => [`In den letzten ${word(f.v.n as number)} Nächten hat deine Uhr im Schnitt ${d1(f.v.avg as number)} Stunden gemessen. Rund um den Nachtdienst kann Tagschlaf darin fehlen.`],
  sleepdebt: (f) => [`Nach den vorhandenen Nächten fehlen geschätzt rund ${d1(f.v.h as number)} Stunden Schlaf. Das ist ungenau${because(f.claim)}.`],
  sleepok: () => ['Die gemessenen Nächte erreichen im Schnitt dein Schlafziel. Ganz vollständig sind die Werte nicht.'],
  loadhigh: () => ['Die errechnete Trainingslast ist etwas höher als zuletzt. Ein klarer Anstieg ist das nicht.'],
  rising: () => ['Die errechnete Trainingslast steigt etwas, dein Erholungswert ist noch gut.'],
  loaddrop: () => ['Die errechnete Trainingslast ist niedriger als sonst. Bei einigen Einheiten fehlt allerdings der Lastwert.'],
  up: (f) => [`${at(f)}. Ob das ein echter Fortschritt ist, lässt sich noch nicht sagen${because(f.claim)}.`],
  updespite: (f) => [`${at(f)}. Ob das ein echter Fortschritt ist, lässt sich noch nicht sagen${because(f.claim)}.`],
  down: (f) => [`${cap(SPORT_IN[f.v.g as string])} leistest du bei gleichem Puls zuletzt ${pct(f.v.pct as number)} weniger. Der Vergleich ist unsicher${because(f.claim)}.`],
  flat: (f) => [`${cap(SPORT_IN[f.v.g as string])} sehe ich bei gleichem Puls bisher keinen klaren Unterschied. Von Stillstand würde ich noch nicht sprechen${because(f.claim)}.`],
}

/** Was es bedeutet und warum ich das sage: Antwort auf „Warum?“ */
const WHY: Partial<Record<FindingId, (p: Picture, f: Finding) => string>> = {
  signs3: () => 'Ändern sich HRV und Ruhepuls zusammen und über mehrere Tage, sagt das mehr als ein einzelner Wert. Sicher ist es trotzdem nicht, denn solche Änderungen sind oft klein und haben viele mögliche Auslöser, zum Beispiel Training, Schlaf, Stress, Alkohol, Wärme oder einen Infekt. Welcher es bei dir ist, sehe ich in den Zahlen nicht.',
  signs1: () => 'Beide Werte schwanken von Tag zu Tag. Erst wenn sich das über mehrere Tage hält, steckt wahrscheinlich mehr dahinter. Deshalb rate ich heute nur zu Vorsicht und nicht zu einer Pause.',
  hrvlow: () => 'Die HRV schwankt stark von Tag zu Tag und reagiert zum Beispiel auf Schlaf, Alkohol, Stress oder Training. Aussagekräftig wird sie erst im Mittel mehrerer Tage.',
  rhrhigh: () => 'Der Ruhepuls kann durch Wärme, Alkohol, wenig Schlaf oder einen Infekt steigen. Bleibt er mehrere Tage oben und sinkt auch die HRV, wäre das ein stärkeres Zeichen.',
  feels: () => 'In Studien spiegelt das eigene Befinden die Trainingsbelastung oft besser als Messwerte. Deshalb hat deine Angabe Vorrang.',
  lowrec: (p) => factors(p),
  body: (p) => factors(p),
  recovered: (p) => `${factors(p)} Direkt messen lässt sich Erholung nicht. Nach viel Training kann die HRV auch steigen, ein hoher Wert ist deshalb kein Freibrief.`,
  nights: () => 'Eine einzelne kurze Nacht sagt wenig. Mehrere hintereinander verschlechtern in Studien die Aufmerksamkeit, oft ohne dass man es merkt. Auch die körperliche Leistung sinkt bei Schlafmangel im Mittel etwas. Wie stark das bei dir ist, weiß ich nicht.',
  sleepdebt: () => 'Ich vergleiche deine Nächte mit deinem geschätzten Schlafbedarf. Wie viel Schlaf du genau brauchst, kann ich nicht messen. Ein paar frühere Abende wären ein guter Anfang.',
  sleepperf: () => 'Ich stelle hier nur zwei Beobachtungen nebeneinander. Der Schlaf gilt für die letzte Woche, die Leistung für sechs Wochen, deshalb sagt das nichts über Ursache und Wirkung.',
  rising: () => 'Last und Erholung sind zwei verschiedene Dinge. Die Last errechne ich aus deinen Einheiten, der Erholungswert kommt aus Puls, HRV und Schlaf. Ein guter Erholungswert schließt Müdigkeit nicht aus, deshalb schaue ich auf beides.',
  loadhigh: () => 'Ich vergleiche deine letzten sieben Tage mit den Wochen davor. Dass so ein Anstieg Verletzungen verursacht, ist nicht belegt. Langsam zu steigern ist eine vorsichtige Faustregel.',
  afternight: () => 'Nachtdienst kann Schlaf und Herzschlag verändern. Ein schlechterer Wert heißt dann nicht, dass du zu viel trainiert hast, deshalb bewerte ich diese Tage nicht wie normale.',
  flat: (p, f) => `${p.brakes.length ? `${p.brakes.slice(0, 2).map((b) => `${BRAKE[b][0]}. ${BRAKE[b][1]}.`).join(' ')} Das sind mögliche Gründe, beweisen kann ich sie aus deinen Daten nicht.` : `In deinem Trainingsaufbau ${SPORT_IN[f.v.g as string]} fällt mir nichts Ungewöhnliches auf. Du könntest einen neuen Reiz ausprobieren, also eine andere Intervallform oder eine längere Einheit.`}`,
  up: () => 'Verglichen habe ich nur ähnliche Einheiten mit fast gleichem Puls. Der Puls schwankt auch bei gleicher Belastung von Tag zu Tag um einige Schläge, deshalb nehme ich den mittleren Wert vieler Einheiten. Wetter, Strecke und Tagesform können trotzdem mitspielen.',
  updespite: () => 'Leistung und Erholungswert messen Verschiedenes und müssen nicht gleich laufen. Steigt der Erholungswert wieder, würde ich mir darüber keine Gedanken machen.',
  down: () => 'Dahinter können weniger Training, Müdigkeit, Wetter, andere Strecken oder ein anderer Pulsmesser stecken. Aus den Daten lässt sich das nicht sauber trennen.',
  regen: () => 'Nach mindestens vier vollen Wochen ohne leichtere dazwischen, mit sinkendem Erholungswert oder hoher errechneter Ermüdung, plane ich weniger Umfang. Für Ausdauersport habe ich keinen Beleg für einen festen Rhythmus gefunden, das ist eine Faustregel.',
  chance: () => 'Der errechnete Bereitschaftswert ist heute hoch, und zur letzten harten Einheit liegt genug Abstand. Training nach der HRV brachte in Studien im Schnitt nur wenig Vorteil, dein Gefühl beim Aufwärmen ist deshalb mindestens genauso wichtig.',
  gap: () => 'Ohne Training gehen Anpassungen nach und nach zurück. Wie schnell das bei dir geht, weiß ich nicht, deshalb beginne ich unter dem, was du vorher geschafft hast.',
  goal: () => 'Ich vergleiche deine Fitnesspunkte mit einem Richtwert dieser App. Fitnesspunkte sind ein Rechenwert aus deiner Trainingslast und keine gemessene Leistung. Der Vergleich ist grob.',
}

const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`)
/** Erholung in ihre Teile zerlegt */
export function factors(p: Picture): string {
  const l = p.m?.factors ?? []
  if (!l.length) return 'Für die Erholung fehlen mir heute HRV oder Ruhepuls, deshalb kann ich sie nicht erklären.'
  const NAME: Record<string, [string, string]> = { hrv: ['die hohe HRV', 'die niedrigere HRV'], rhr: ['der niedrige Ruhepuls', 'der höhere Ruhepuls'], sleep: ['der ausreichende Schlaf', 'der zu kurze Schlaf'] }
  const s = [...l].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
  const neg = s.filter((f) => f.contribution < -0.15).map((f) => NAME[f.key][1]), pos = s.filter((f) => f.contribution > 0.15).map((f) => NAME[f.key][0])
  if (!neg.length && !pos.length) { const W: Record<string, string> = { hrv: 'HRV', rhr: 'Ruhepuls', sleep: 'Schlaf' }, n = ['hrv', 'rhr', 'sleep'].filter((k) => l.some((f) => f.key === k)).map((k) => W[k]); return `${list(n)} ${n.length > 1 ? 'liegen' : 'liegt'} nah an deinem Üblichen, deshalb gibt es beim Erholungswert keinen Ausschlag.` }
  if (!neg.length) return `Dafür ${pos.length > 1 ? 'sprechen' : 'spricht'} vor allem ${list(pos)}.`
  return `Den Erholungswert ${neg.length > 1 ? 'ziehen' : 'zieht'} vor allem ${list(neg)} nach unten.${pos.length ? ` ${cap(list(pos))} ${pos.length > 1 ? 'halten' : 'hält'} dagegen.` : ''}`
}

/** `said`: schon Gesagtes; im Gespräch kommt dann eine andere Fassung, solange es eine gibt */
export const say = (f: Finding, day: string, said?: (t: string) => boolean) => {
  const l = allSay(f), t = pick(l, day, f.id)
  return said?.(t) ? (l.find((x) => !said(x)) ?? t) : t
}
/** alle Fassungen, passend zur Evidenzstufe */
export const allSay = (f: Finding): string[] => ((f.claim.level === 'observed' && CALM[f.id]) || SAY[f.id])(f)
export const explain = (f: Finding, p: Picture) => WHY[f.id]?.(p, f) ?? say(f, p.day)
export const brakeText = (b: Brake) => `${BRAKE[b][0]}. ${BRAKE[b][1]}.`

const NATURE: Record<Claim['nature'], string> = { measured: 'Das ist aus gemessenen Werten abgeleitet.', model: 'Das ist ein errechneter Wert, kein direkt gemessener.', self: 'Das hast du selbst angegeben.', record: 'Das steht so in deinen Daten.' }
const SURE: Record<Claim['level'], string> = { insufficient: 'Für eine Aussage reicht es nicht.', observed: 'Ich sehe den Wert, deuten lässt er sich noch nicht sicher.', emerging: 'Das ist ein erster Hinweis und kein Beweis.', supported: 'Das Muster ist gut gestützt, der Grund dafür ist es nicht.' }
const plain = (c: Claim) => c.nature === 'record' || c.nature === 'self'
export const certainty = (f: Finding) => `${NATURE[f.claim.nature]}${plain(f.claim) ? '' : ` ${SURE[f.claim.level]}`}`
/** der ganze Beleg in Sätzen: hinter dem Aufklappen und bei „Woher weißt du das?“ */
export function proof(f: Finding): string[] {
  const c = f.claim, day = (d: string) => `${+d.slice(8)}.${+d.slice(5, 7)}.`
  const weak = c.issues.filter((x) => x !== 'model').map((x) => ISSUE_TEXT[x])
  return [
    f.data.length ? `${f.data.join(', ')}.` : '',
    plain(c) ? '' : `Zeitraum ${c.from === c.to ? day(c.to) : `${day(c.from)} bis ${day(c.to)}`}, ${c.n} ${c.n === 1 ? 'gültiger Wert' : 'gültige Werte'}${c.base ? `, Vergleich: ${c.base}` : ''}.`,
    plain(c) ? '' : `Einordnung: ${LEVEL_TEXT[c.level]}${weak.length ? `, weil ${list(weak)}` : ''}.`,
    c.allowed,
    c.alternatives.length ? `Infrage kommen auch: ${c.alternatives.join(', ')}.` : '',
  ].filter(Boolean)
}

/* ------------------------------ Einheiten und Woche ------------------------------ */

/** „45 min locker laufen“ */
export function sessionWord(d: PlanDay): string {
  if (d.kind === 'rest') return 'Pause'
  if (d.sport === 'strength') return `${d.minutes} min Kraft`
  return `${d.minutes} min ${d.kind === 'intervals' ? 'hart' : d.kind === 'tempo' ? 'zügig' : d.kind === 'long' ? 'ruhig und lang' : 'locker'} ${d.sport === 'run' ? 'laufen' : 'Rad fahren'}`
}

/** Ehrlicher Hinweis, wenn die eigene Wahl ungünstig liegt */
export const riskText = (d: PlanDay): string | null =>
  d.risk === 'gap' ? 'Das liegt zu nah an einer anderen harten Einheit. Ich rate zu locker, damit genug Abstand bleibt.'
  : d.risk === 'form' ? 'Dein Erholungswert oder dein Gefühl spricht heute dagegen. Ich rate zu locker.'
  : d.risk === 'day' ? 'Dienst oder Termin lassen an diesem Tag wenig Luft. Ich rate zu locker.'
  : null

/** Warum dieser Tag so geplant ist */
export function whyDay(d: PlanDay, w: WeekPlan): string {
  const duty = d.shift ? KIND_LABEL[d.shift.kind] : ''
  switch (d.why) {
    case 'done': return 'Das ist schon geschafft.'
    case 'night': return 'Vor dem Nachtdienst halte ich den Tag frei, damit du ausgeruht in die Nacht gehst.'
    case 'afternight': return 'Nach dem Nachtdienst holst du besser Schlaf nach.'
    case 'noroom': return `Neben dem ${duty} bleibt kein sinnvolles Fenster fürs Training.`
    case 'restrule': return d.note ?? 'Dein Körper braucht heute Erholung.'
    case 'stop': return d.note ?? 'Für heute ist es genug.'
    case 'rest': return 'Heute steht nichts mehr an, schlaf dich gut aus.'
    case 'sick': return 'Du bist krank. Ich plane wieder, sobald du dich gesund meldest.'
    case 'vacation': return 'Du hast Urlaub, da gibt es kein Soll. Wenn du Lust hast, beweg dich nach Gefühl.'
    case 'limit': return d.kind !== 'rest' ? 'Etwas Hartes hätte hier gepasst, aber dein Limit lässt gerade nur eine kurze lockere Einheit zu.' : d.note ?? 'Dein Tageslimit lässt hier nicht mehr zu.'
    case 'event': return 'Das ist dein Tag.'
    case 'pre': return 'Am Tag vor deinem Termin machst du nichts Anstrengendes mehr.'
    case 'wish': return d.kind === 'rest' ? 'Diesen Tag hast du frei genommen.' : 'So hast du es dir gewünscht.'
    case 'alt': return 'Statt Ausdauer machst du hier etwas für Rumpf und Gelenke.'
    case 'hardwish': return isHardKind(d.kind) ? 'Diese Einheit hast du dir auf diesen Tag gelegt.' : 'Diese Einheit steht so, wie du sie übernommen hast.'
    case 'hardfree': return `Hier hast du ${d.known ? 'dienstfrei und ' : ''}genug Abstand zur letzten harten Einheit, deshalb liegt der harte Reiz an diesem Tag.`
    case 'hardfit': return d.shift ? `Der ${duty} lässt genug Zeit, und der Abstand zur letzten harten Einheit passt.` : 'Der Abstand zu den anderen harten Einheiten passt hier am besten.'
    case 'long': return `Die längste Einheit der Woche liegt an einem Tag${d.known && !d.shift ? ' ohne Dienst' : ''} mit genug Zeit. Sie ist gut für die Ausdauer und darf ruhig bleiben.`
    case 'easyafter': return 'Am Tag nach viel Last bleibt es locker, damit der Reiz wirken kann.'
    case 'easybefore': return 'Locker, damit du für die harte Einheit am nächsten Tag frisch bist.'
    case 'easyform': return 'Hier war etwas Hartes möglich, aber die Ermüdung wäre bis dahin rechnerisch zu hoch. Deshalb bleibt es locker.'
    case 'ill': return 'Du hast Fieber angegeben. Danach bleiben mindestens 48 Stunden frei, erst dann geht es locker weiter.'
    case 'restart': return w.reason === 'sick' ? 'Nach der Krankheit bleibt es erst einmal locker.' : 'Nach der Pause zählt erst einmal, wieder regelmäßig loszulegen.'
    case 'regen': return 'Diese Woche ist bewusst leichter, du bewegst dich nur zum Erholen.'
    case 'strength': return 'Kraft machst du auch sonst, hier stört sie keine harte Einheit.'
    case 'easy': return 'Lockere Zeit ist die Grundlage für alles andere.'
    default: return w.period === 'pause' ? 'Du hast eine Pause eingestellt.' : 'Dieser Tag bleibt frei, damit du dich erholst.'
  }
}

const REASON: Record<WeekPlan['reason'], string> = {
  phase: 'So hast du es eingestellt.',
  sick: 'Du warst krank, deshalb geht es einige Tage nur locker los.',
  gap: 'Zuletzt war wenig Training dabei, deshalb fange ich klein an.',
  weeks: 'Nach mehreren vollen Wochen ist jetzt weniger mehr.',
  event: 'Das richtet sich nach deinem nächsten Ziel.',
  steady: 'Du trainierst seit Wochen regelmäßig, darauf lässt sich aufbauen.',
  unsteady: 'Die letzten Wochen waren unregelmäßig, deshalb kommt zuerst wieder eine verlässliche Grundlage.',
}
export const periodText = (w: WeekPlan) => `${PERIOD_LABEL[w.period]}. ${REASON[w.reason]}`

/** ohne jede bekannte Einheit gibt es nichts, worauf ein Plan aufbauen könnte */
export const START = 'Ich kenne noch keine Einheiten von dir. Fang mit zwei oder drei lockeren Einheiten von 20 bis 30 Minuten an, danach kann ich richtig planen.'

export function weekText(w: WeekPlan): string {
  const on = w.days.filter((d) => d.kind !== 'rest' && !d.done), did = w.days[0].done ? w.days[0] : null
  if (w.period === 'pause') return 'Im Moment plane ich nichts, denn du machst Pause. Sobald du die Phase beendest, geht es mit einem kleinen Einstieg weiter.'
  if (!on.length && w.usual === 0) return START
  if (!on.length && w.days.some((d) => d.why === 'vacation')) return 'Du hast Urlaub eingetragen, deshalb plane ich kein Training. Wenn du Lust hast, beweg dich nach Gefühl.'
  if (!on.length) return 'In den nächsten sieben Tagen finde ich keinen guten Platz für Training. Das ist in Ordnung, Erholung zählt auch.'
  const hard = w.days.filter((d) => isHardKind(d.kind) && !d.done)
  const long = w.days.find((d) => d.kind === 'long')
  const hs = d1(w.minutes / 60), h = w.minutes >= 60 ? (hs === '1' ? 'eine Stunde' : `${hs} Stunden`) : `${w.minutes} Minuten`
  const more = w.usual >= 45 ? (w.minutes > w.usual * 1.12 ? ', etwas mehr als zuletzt' : w.minutes < w.usual * 0.85 ? (['regen', 'taper', 'restart'].includes(w.period) ? ', bewusst weniger als zuletzt' : ', weniger als zuletzt') : ', ungefähr so viel wie zuletzt') : ''
  const hardDone = !!did && isHardKind(did.kind)
  return `${did ? 'Nach dem Training von heute plane ich noch' : 'Ich plane'} ${word(on.length)} ${on.length === 1 ? 'Tag' : 'Tage'} mit Training, ${did ? 'mit heute ' : ''}zusammen rund ${h} Ausdauer${more}. ${hard.length ? `Richtig hart wird es ${hard.length === 1 ? `nur ${rel(hard[0].date, w.from)}` : hard.map((d) => rel(d.date, w.from)).join(' und ')}` : hardDone ? 'Der harte Teil ist schon geschafft' : 'Etwas Hartes ist diesmal nicht dabei'}${long ? `, die längste Einheit liegt ${rel(long.date, w.from)}` : ''}.${w.eased ? ' Eine harte Einheit habe ich gestrichen, weil die Ermüdung bis dahin rechnerisch zu hoch wäre.' : ''}`
}

/** Ausgefallen, getauscht, härter als geplant: Was heißt das für die Woche? */
export function reviewText(w: WeekPlan): string | null {
  const r = [...w.review].reverse().find((x) => x.state !== 'done')
  if (!r) return null
  const t = rel(r.date, w.from), next = w.days.find((d) => isHardKind(d.kind) && !d.done)
  const was = (x: Review) => (isHardKind(x.plan.kind) ? `„${x.plan.title}“` : x.plan.kind === 'strength' ? 'das Krafttraining' : 'die lockere Einheit')
  if (r.state === 'missed') {
    if (!isHardKind(r.plan.kind)) return `${cap(was(r))} ${t} ist ausgefallen. Nachholen musst du ${r.plan.kind === 'strength' ? 'es' : 'sie'} nicht, der Plan läuft einfach weiter.`
    return next ? `${was(r)} hat ${t} nicht geklappt. ${cap(rel(next.date, w.from))} passt der harte Reiz besser in deine Woche, deshalb steht er jetzt dort.` : `${was(r)} hat ${t} nicht geklappt. Ich hole das nicht nach, weil in den nächsten Tagen kein Platz mit genug Abstand ist.`
  }
  if (r.state === 'harder') return `${cap(t)} war etwas Lockeres geplant, nach den Zonenzeiten war die Einheit aber härter. ${next ? `Das ist eingerechnet, die nächste harte Einheit kommt mit Abstand ${rel(next.date, w.from)}.` : 'Das ist eingerechnet, etwas Hartes kommt in den nächsten sieben Tagen nicht dazu.'}`
  if (r.state === 'more') return `${cap(t)} war deutlich mehr, als geplant war. Das ist in den nächsten Tagen schon eingerechnet.`
  if (r.state === 'extra') return `${cap(t)} war eigentlich Pause, du hast aber kräftig trainiert. Das ist in den nächsten Tagen schon eingerechnet.`
  if (r.state === 'swapped' && !isHardKind(r.plan.kind)) return r.plan.sport === 'strength' ? `${cap(t)} war Kraft geplant, geworden ist es Ausdauer. Nachholen musst du das nicht.` : `${cap(t)} war Ausdauer geplant, geworden ist es Kraft. Das ist in Ordnung, der Plan läuft weiter.`
  if (r.state === 'swapped') return `${cap(t)} war etwas Hartes geplant, geworden ist es eine lockere Einheit. ${next ? `Der harte Reiz kommt ${rel(next.date, w.from)}.` : 'Das ist in Ordnung, einen Ersatz braucht es nicht.'}`
  return `${cap(t)} ist die Einheit kürzer ausgefallen als geplant. Das gleiche ich nicht aus, der Plan bleibt.`
}

/* ------------------------------ Einschätzung des Tages ------------------------------ */

export interface Brief {
  /** ein Satz, der allein stehen kann */
  head: string
  text: string[]
  /** Beobachtungen, um die es ging */
  used: FindingId[]
}
const HEAD: Record<string, string[]> = {
  rest: ['Heute ist Pause dran', 'Gönn dir heute Ruhe', 'Heute zählt Erholung'],
  easy: ['Heute locker bleiben', 'Ruhig angehen lassen', 'Locker ist heute genug'],
  hard: ['Heute darf es hart werden', 'Ein guter Tag für Tempo', 'Heute kannst du Gas geben'],
  done: ['Für heute reicht es', 'Training erledigt'],
  late: ['Jetzt zählt der Schlaf', 'Feierabend für heute'],
  free: ['Heute ist frei', 'Ein freier Tag'],
  strength: ['Heute ist Kraft dran', 'Zeit für etwas Kraft'],
}

/** Empfehlung für heute in einem Satz */
export function todayLine(d: PlanDay, day: string): string {
  const win = windowOf(d)
  const when = win ? ` Zeit dafür ist zwischen ${toClock(win[0])} und ${toClock(win[1])} Uhr.` : ''
  if (d.done) return ''
  if (d.kind === 'rest') return d.why === 'filler' ? pick(['Training steht heute keins an. Ein Spaziergang ist immer erlaubt.', 'Heute lasse ich dir frei, damit die letzten Einheiten wirken können.'], day, 'r') : ''
  const s = sessionWord(d)
  return `${pick([`Mein Vorschlag: ${s}.`, `Ich würde heute ${isHardKind(d.kind) ? 'das hier machen' : 'das hier empfehlen'}: ${s}.`, `Für heute passt: ${s}.`], day, 'v')}${when}`
}

/** am Abend: Blick auf morgen */
export const lateLine = (w: WeekPlan) => `Für heute steht nichts mehr an. Morgen ${w.days[1].kind === 'rest' ? 'ist frei' : `plane ich: ${sessionWord(w.days[1])}`}.`

const LEAD: FindingId[] = ['recovered', 'body', 'lowrec']
/** Persönliche Einschätzung: Lage, das Wichtigste dazu, was ich daraus mache */
export function brief(p: Picture, w: WeekPlan): Brief {
  const b = draft(p, w), g = groundOf(p)
  return { ...b, text: b.text.map((t) => guard(t, g)) }
}
function draft(p: Picture, w: WeekPlan): Brief {
  const t = w.days[0], f = (id: FindingId) => p.findings.find((x) => x.id === id)
  const used: FindingId[] = []
  const note = (x: Finding) => (used.push(x.id), say(x, p.day))
  const key = t.done ? 'done' : t.kind === 'rest' ? (t.why === 'filler' ? 'free' : t.why === 'rest' ? 'late' : 'rest') : isHardKind(t.kind) ? 'hard' : t.sport === 'strength' ? 'strength' : 'easy'
  const head = pick(HEAD[key], p.day, key)
  const none = f('nodata')
  if (none) return { head: 'Wir fangen gerade erst an', text: [note(none)], used }
  const text: string[] = []
  const top = p.findings.filter((x) => !LEAD.includes(x.id))
  const warn = top.find((x) => x.w >= 80)
  const lead = LEAD.map(f).find(Boolean)
  // Nach dem Training geht es um das Training, sonst zuerst um den Zustand
  if (t.done) {
    const hard = isHardKind(t.kind)
    text.push(pick(hard ? ['Du hast heute hart trainiert, jetzt zählt die Erholung.', 'Das war heute ein ordentlicher Reiz.'] : ['Deine Einheit für heute ist drin.', 'Schön, das Training für heute steht.'], p.day, 'd'))
    const n = w.days[1]
    if (n) text.push(n.kind === 'rest' ? 'Morgen ist Pause eingeplant, damit es wirken kann.' : `Morgen geht es ${isHardKind(n.kind) ? 'wieder zur Sache' : 'ruhig weiter'}: ${sessionWord(n)}.`)
    if (warn) text.splice(1, 0, note(warn))
    return { head, text, used }
  }
  if (warn) text.push(note(warn))
  else if (lead) text.push(note(lead))
  // ein zweiter Gedanke, der etwas Neues sagt; zwei Warnungen zum selben Thema wären doppelt
  const rest = top.filter((x) => x !== warn && !used.includes(x.id) && x.w >= (warn ? 62 : 48) && (!warn || x.area !== warn.area) && !(x.id === 'chance' && !isHardKind(t.kind)) && !(t.why === 'night' && x.id === 'nightahead')
    // Stillstand ist keine Nachricht für jeden Tag
    && !(x.id === 'flat' && dayNo(p.day) % 4))
  const second = rest.length ? (rest[0].w >= 70 ? rest[0] : rest[dayNo(p.day) % Math.min(2, rest.length)]) : null
  if (second) text.push(note(second))
  const r = reviewText(w)
  if (r && text.length < 3) text.push(r)
  if (used.includes('streak') && t.why === 'restrule') return { head, text, used }
  if (t.why === 'rest') return { head, text: [...text.slice(0, 2), lateLine(w)], used }
  const line = t.kind === 'rest' && t.why !== 'filler' ? (['restrule', 'stop', 'sick', 'vacation', 'event', 'pre', 'wish', 'noroom', 'limit'].includes(t.why) ? whyDay(t, w) : '') : todayLine(t, p.day)
  if (line && !text.some((x) => x.includes(line))) text.push(line)
  return { head, text, used }
}

/** Begrüßung nur beim ersten Öffnen am Tag */
export function greeting(hour: number, name: string | null): string {
  const t = hour < 5 ? 'Noch wach' : hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend'
  return `${t}${name ? `, ${name}` : ''}${t === 'Noch wach' ? '?' : '.'}`
}
