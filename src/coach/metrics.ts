import type { MetricDef } from './judge'

/** Alle bewerteten Kennzahlen mit den Sätzen des Datentrainers (eigene Texte) */
const M = (key: string, label: string, unit: string, better: MetricDef['better'], dec: number, hi: string, mid: string, lo: string): MetricDef => ({ key, label, unit, better, dec, say: { hi, mid, lo } })

export const METRICS: Record<string, MetricDef> = Object.fromEntries(
  [
    M('recovery', 'Erholung', '%', 'up', 0, 'Damit bist du gut erholt und verträgst auch eine harte Einheit.', 'Das reicht gut für ein normales Training.', 'Dein Körper ist also noch nicht ganz erholt, lockeres oder kürzeres Training passt besser.'),
    M('hrv', 'HRV', 'ms', 'up', 0, 'Das spricht für ein entspanntes Nervensystem und gute Erholung.', 'Dein Nervensystem ist also im Gleichgewicht.', 'Oft stecken Stress, wenig Schlaf, Alkohol oder ein Infekt dahinter, ein ruhiger Tag hilft dann am meisten.'),
    M('rhr', 'Ruhepuls', 'bpm', 'down', 0, 'Herz und Kreislauf sind also gut erholt.', 'Das ist für dich normal.', 'Dahinter können Ermüdung, Hitze oder ein beginnender Infekt stecken.'),
    M('sleepH', 'Schlafdauer', 'h', 'up', 1, 'Das war länger als deine meisten Nächte und hilft der Erholung.', 'So lang schläfst du meistens, empfohlen werden mindestens 7 Stunden.', 'Für dich war das eine kurze Nacht, geh am nächsten Abend 30 bis 60 Minuten früher ins Bett.'),
    M('sleepScore', 'Schlafwert', '', 'up', 0, 'Deine Uhr hat also ruhigen, erholsamen Schlaf gemessen.', 'Die Schlafqualität war damit normal für dich.', 'Die Nacht war unruhig, was an spätem Essen, Alkohol oder Koffein am Nachmittag liegen kann.'),
    M('sleepPct', 'Schlaf', '%', 'up', 0, 'Deinen Schlafbedarf hast du damit gut gedeckt.', 'Deinen Bedarf hast du damit zum großen Teil gedeckt.', 'Dein Bedarf ist damit nicht gedeckt, und die Schlafschuld wächst.'),
    M('avgSleepingHR', 'Puls im Schlaf', 'bpm', 'down', 0, 'Dein Körper konnte nachts also gut abschalten.', 'Das ist für deine Nächte üblich.', 'Das kommt oft nach harten Einheiten, spätem Essen oder Alkohol vor, geh den Tag deshalb eher ruhig an.'),
    M('respiration', 'Atemfrequenz', '/min', 'mid', 1, 'Das kann ein frühes Zeichen für einen Infekt sein, behalte den Verlauf also im Blick.', 'Du atmest nachts so ruhig wie sonst.', 'So ruhige Atmung in der Nacht ist unauffällig.'),
    M('spO2', 'Sauerstoff', '%', 'up', 0, 'Die Sättigung ist damit gut.', 'Das ist für dich normal.', 'Einzelne Werte schwanken, wichtig wird es erst, wenn sie dauerhaft niedrig bleiben.'),
    M('steps', 'Schritte', '', 'up', 0, 'So viel Alltagsbewegung stärkt deine Grundlage, ohne zu belasten.', 'Das war ein normaler Bewegungstag.', 'Schon ein kurzer Spaziergang würde Erholung und Kopf guttun.'),
    M('floors', 'Etagen', '', 'up', 0, 'Das kräftigt Beine und Kreislauf ganz nebenbei.', 'Das ist für dich ein normaler Tag auf der Treppe.', 'Schon ein paar Etagen zu Fuß statt mit dem Aufzug zählen.'),
    M('weight', 'Gewicht', 'kg', 'mid', 1, 'Von Tag zu Tag liegt das oft an Wasser und Salz, deshalb zählt der Trend über Wochen.', 'Dein Gewicht ist also stabil.', 'Achte bei hartem Training darauf, genug zu essen.'),
    M('bodyFat', 'Körperfett', '%', 'down', 1, 'Für deinen Verlauf ist das ein niedriger Anteil.', 'Das ist für dich üblich.', 'Waagen messen Körperfett ungenau, deshalb zählt der Trend über Wochen.'),
    M('ctl', 'Fitness', '', 'up', 0, 'Die Arbeit der letzten Wochen zahlt sich aus.', 'Du hältst damit dein gewohntes Niveau.', 'Regelmäßiges Training bringt sie schneller zurück als einzelne harte Tage.'),
    M('atl', 'Ermüdung', '', 'mid', 0, 'Die letzten Tage waren anstrengend, plane also bald einen lockeren Tag ein.', 'Die Ermüdung bleibt damit im Rahmen.', 'Du bist also frisch und belastbar.'),
    M('tsb', 'Form', '', 'mid', 0, 'Du bist sehr frisch, das ist ideal vor einem Wettkampf, sonst darfst du wieder mehr trainieren.', 'Du liegst damit zwischen Aufbau und Frische.', 'Du bist müder als sonst, achte deshalb auf Schlaf und plane Erholung ein.'),
    M('strain', 'Tageslast', '', 'mid', 1, 'Für dich war das ein harter Tag, plane danach also Erholung ein.', 'Das ist für dich eine normale Belastung.', 'Ein so ruhiger Tag hilft der Erholung.'),
    M('load', 'Trainingslast', '', 'mid', 0, 'Das baut Form auf, solange die Erholung mitkommt.', 'Das ist für dich eine normale Last.', 'An diesem Tag war also wenig Training dabei.'),
    M('eftp', 'eFTP', 'W', 'up', 0, 'An der Schwelle bist du gerade besonders stark.', 'Du hältst damit dein gewohntes Niveau.', 'Nach Pausen ist das normal und kommt schnell wieder.'),
    M('vo2max', 'VO2max', '', 'up', 1, 'Deine Ausdauer ist gerade besonders gut.', 'Deine Ausdauer ist damit wie gewohnt.', 'Lange lockere Einheiten und Intervalle heben sie wieder.'),
    M('rampRate', 'Anstieg Fitness', '/Woche', 'mid', 1, 'Ab etwa 5 bis 8 pro Woche ist das ein schneller Aufbau, steigere lieber gleichmäßig.', 'Du baust also gleichmäßig auf.', 'In einer Erholungswoche ist das gewollt, sonst darf der Umfang wieder wachsen.'),
  ].map((m) => [m.key, m]),
)

/** Wochenwerte je Sportart (Vergleich mit den eigenen Wochen des letzten Jahres) */
export const WEEKLY: Record<string, MetricDef> = Object.fromEntries(
  [
    M('wkN', 'Einheiten pro Woche', '', 'up', 1, 'Diese Regelmäßigkeit bringt dich am meisten voran.', 'Du trainierst also so oft wie gewohnt.', 'Lieber öfter kurz trainieren als selten lang.'),
    M('wkH', 'Stunden pro Woche', 'h', 'up', 1, 'Achte bei so viel Umfang darauf, dass Schlaf und Erholung mitkommen.', 'Dein Umfang ist also wie gewohnt.', 'In einer Erholungswoche ist das gewollt, sonst kannst du langsam steigern.'),
    M('wkKm', 'Kilometer pro Woche', 'km', 'up', 0, 'Steigere jetzt langsam und vermeide einzelne Einheiten, die viel länger sind als zuletzt.', 'Deine Strecke ist also wie gewohnt.', 'Du bist zuletzt also weniger unterwegs gewesen als sonst.'),
    M('ef', 'Effizienz', '', 'up', 2, 'Du leistest mehr pro Herzschlag, deine Grundlage wird also besser.', 'Du leistest pro Herzschlag so viel wie gewohnt.', 'Du leistest weniger pro Herzschlag, oft wegen Hitze, Müdigkeit oder zu wenig lockerem Training.'),
    M('decoupling', 'Entkopplung', '%', 'down', 1, 'Dein Puls bleibt in langen Einheiten stabil, die Grundlage ist also solide.', 'Dein Puls verhält sich in langen Einheiten wie gewohnt.', 'Dein Puls steigt in langen Einheiten stärker als sonst, mehr lange, ruhige Einheiten helfen.'),
  ].map((m) => [m.key, m]),
)
