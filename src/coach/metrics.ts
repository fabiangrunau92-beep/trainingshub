import type { MetricDef } from './judge'

/** Alle bewerteten Kennzahlen mit den Sätzen des Datentrainers (eigene Texte) */
const M = (key: string, label: string, unit: string, better: MetricDef['better'], dec: number, hi: string, mid: string, lo: string): MetricDef => ({ key, label, unit, better, dec, say: { hi, mid, lo } })

export const METRICS: Record<string, MetricDef> = Object.fromEntries(
  [
    { ...M('recovery', 'Erholung', '%', 'up', 0, 'Fühlst du dich auch so, passt eine harte Einheit.', 'Das reicht gut für ein normales Training.', 'Lockeres oder kürzeres Training passt dann meist besser.'), abs: [34, 67] as [number, number] },
    { ...M('hrv', 'HRV', 'ms', 'up', 0, 'Das ist meist ein gutes Zeichen. Nach sehr viel Training kann die HRV aber auch steigen.', 'Das ist deine normale Schwankung.', 'Dahinter können Stress, wenig Schlaf oder Alkohol stecken. Ein einzelner Tag sagt noch wenig.'), minRel: 0.05 },
    { ...M('rhr', 'Ruhepuls', 'bpm', 'down', 0, 'Das ist meist ein gutes Zeichen, ein einzelner Tag sagt aber wenig.', 'Das ist für dich normal.', 'Dahinter können Ermüdung, wenig Schlaf oder Hitze stecken. Ein einzelner Tag sagt noch wenig.'), min: 1.5 },
    M('sleepH', 'Schlafdauer', 'h', 'up', 1, 'Das war länger als deine meisten Nächte.', 'So lang schläfst du meistens, empfohlen werden mindestens 7 Stunden.', 'Für dich war das eine kurze Nacht, geh am nächsten Abend 30 bis 60 Minuten früher ins Bett.'),
    M('sleepScore', 'Schlafwert', '', 'up', 0, 'Deine Uhr bewertet die Nacht besser als deine meisten. Solche Gesamtwerte sind nur grob.', 'Für deine Uhr war das eine normale Nacht.', 'Deine Uhr bewertet die Nacht schlechter als sonst. Alkohol oder Koffein am Nachmittag können dazu beitragen.'),
    { ...M('sleepPct', 'Schlaf', '%', 'up', 0, 'Deinen Schlafbedarf hast du damit gut gedeckt.', 'Deinen Bedarf hast du damit zum großen Teil gedeckt.', 'Dein Bedarf ist damit nicht gedeckt, und die Schlafschuld wächst.'), abs: [80, 95] as [number, number] },
    M('avgSleepingHR', 'Puls im Schlaf', 'bpm', 'down', 0, 'Dein Puls war nachts niedriger als in den meisten Nächten.', 'Das ist für deine Nächte üblich.', 'Das kann nach harten Einheiten, Alkohol oder in einem warmen Zimmer vorkommen.'),
    M('respiration', 'Atemfrequenz', '/min', 'mid', 1, 'Das kann viele Gründe haben, auch einen Messfehler. Behalte den Verlauf im Blick.', 'Du atmest nachts so ruhig wie sonst.', 'So ruhige Atmung in der Nacht ist unauffällig.'),
    M('spO2', 'Sauerstoff', '%', 'up', 0, 'Die Sättigung ist damit gut.', 'Das ist für dich normal.', 'Einzelne Werte schwanken, wichtig wird es erst, wenn sie dauerhaft niedrig bleiben.'),
    M('steps', 'Schritte', '', 'up', 0, 'So viel Bewegung im Alltag ist gut für die Gesundheit.', 'Das war ein normaler Bewegungstag.', 'Schon ein kurzer Spaziergang zählt.'),
    M('floors', 'Etagen', '', 'up', 0, 'Auch das ist Bewegung, die zählt.', 'Das ist für dich ein normaler Tag auf der Treppe.', 'Schon ein paar Etagen zu Fuß statt mit dem Aufzug zählen.'),
    M('weight', 'Gewicht', 'kg', 'mid', 1, 'Von Tag zu Tag liegt das oft an Wasser und Salz, deshalb zählt der Trend über Wochen.', 'Dein Gewicht ist also stabil.', 'Achte bei hartem Training darauf, genug zu essen.'),
    M('bodyFat', 'Körperfett', '%', 'down', 1, 'Für deinen Verlauf ist das ein niedriger Anteil.', 'Das ist für dich üblich.', 'Waagen messen Körperfett ungenau, deshalb zählt der Trend über Wochen.'),
    M('ctl', 'Fitness', '', 'up', 0, 'Du hast zuletzt mehr trainiert als meistens.', 'Du hältst damit dein gewohntes Niveau.', 'Mit regelmäßigem Training steigt sie wieder.'),
    M('atl', 'Ermüdung', '', 'mid', 0, 'Die Trainingslast der letzten Tage war hoch, ein lockerer Tag wäre bald sinnvoll.', 'Die Ermüdung bleibt damit im Rahmen.', 'Du hast in den letzten Tagen wenig trainiert.'),
    M('tsb', 'Form', '', 'mid', 0, 'Rechnerisch bist du ausgeruht. Vor einem Wettkampf passt das, sonst darfst du wieder mehr trainieren.', 'Rechnerisch halten sich Training und Ruhe die Waage.', 'Rechnerisch ist die Ermüdung höher als sonst. Achte darauf, ob du dich auch so fühlst.'),
    M('strain', 'Tageslast', '', 'mid', 1, 'Für dich war das ein harter Tag, danach darf es lockerer werden.', 'Das ist für dich eine normale Belastung.', 'Das war für dich ein ruhiger Tag.'),
    M('load', 'Trainingslast', '', 'mid', 0, 'Das war mehr Training als an den meisten Tagen.', 'Das ist für dich eine normale Last.', 'An diesem Tag war also wenig Training dabei.'),
    M('eftp', 'eFTP', 'W', 'up', 0, 'Die geschätzte Schwelle ist gerade hoch für dich.', 'Du hältst damit dein gewohntes Niveau.', 'Die Schätzung sinkt auch, wenn länger keine harte Fahrt dabei war.'),
    M('vo2max', 'VO2max', '', 'up', 1, 'Das spricht für eine gute Ausdauer. Die Zahl ist eine Schätzung, kleine Änderungen sagen wenig.', 'Die Schätzung liegt damit wie gewohnt.', 'Regelmäßige lockere Einheiten und Intervalle können sie wieder heben.'),
    M('rampRate', 'Anstieg Fitness', '/Woche', 'mid', 1, 'Ab etwa 5 bis 8 pro Woche ist das ein schneller Aufbau, steigere lieber gleichmäßig.', 'Du baust also gleichmäßig auf.', 'In einer Erholungswoche ist das gewollt, sonst darf der Umfang wieder wachsen.'),
  ].map((m) => [m.key, m]),
)

/** Wochenwerte je Sportart (Vergleich mit den eigenen Wochen des letzten Jahres) */
export const WEEKLY: Record<string, MetricDef> = Object.fromEntries(
  [
    M('wkN', 'Einheiten pro Woche', '', 'up', 1, 'Regelmäßig zu trainieren ist eine gute Grundlage.', 'Du trainierst also so oft wie gewohnt.', 'Lieber öfter kurz trainieren als selten lang.'),
    M('wkH', 'Stunden pro Woche', 'h', 'up', 1, 'Achte bei so viel Umfang auf genug Schlaf und ruhige Tage.', 'Dein Umfang ist also wie gewohnt.', 'In einer Erholungswoche ist das gewollt, sonst kannst du langsam steigern.'),
    M('wkKm', 'Kilometer pro Woche', 'km', 'up', 0, 'Steigere jetzt langsam und vermeide einzelne Einheiten, die viel länger sind als zuletzt.', 'Deine Strecke ist also wie gewohnt.', 'Du bist zuletzt also weniger unterwegs gewesen als sonst.'),
    M('ef', 'Effizienz', '', 'up', 2, 'Du leistest mehr pro Herzschlag, das spricht für eine bessere Ausdauer. Auch Wetter und Strecke spielen mit.', 'Du leistest pro Herzschlag so viel wie gewohnt.', 'Du leistest weniger pro Herzschlag. Dahinter können Hitze, Müdigkeit oder andere Strecken stecken.'),
    M('decoupling', 'Entkopplung', '%', 'down', 1, 'Dein Puls bleibt in langen Einheiten stabil, das spricht für eine gute Ausdauer.', 'Dein Puls verhält sich in langen Einheiten wie gewohnt.', 'Dein Puls steigt in langen Einheiten stärker als sonst. Das kann an Wärme, wenig Trinken oder Müdigkeit liegen.'),
  ].map((m) => [m.key, m]),
)
