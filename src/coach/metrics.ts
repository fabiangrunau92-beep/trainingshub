import type { MetricDef } from './judge'

/** Alle bewerteten Kennzahlen mit den Sätzen des Datentrainers (eigene Texte) */
const M = (key: string, label: string, unit: string, better: MetricDef['better'], dec: number, hi: string, mid: string, lo: string): MetricDef => ({ key, label, unit, better, dec, say: { hi, mid, lo } })

export const METRICS: Record<string, MetricDef> = Object.fromEntries(
  [
    M('recovery', 'Erholung', '%', 'up', 0, 'Dein Körper ist gut erholt und verträgt heute auch Intensität.', 'Solide Basis für ein normales Training.', 'Dein Körper ist noch nicht vollständig erholt. Heute locker oder kürzer trainieren.'),
    M('hrv', 'HRV', 'ms', 'up', 0, 'Dein Nervensystem ist entspannt, ein gutes Zeichen für Erholung.', 'Dein Nervensystem ist im Gleichgewicht.', 'Stress, Schlafmangel, Alkohol oder ein Infekt drücken oft die HRV. Heute eher ruhig bleiben.'),
    M('rhr', 'Ruhepuls', 'bpm', 'down', 0, 'Niedriger Ruhepuls: Herz und Kreislauf sind gut erholt.', 'Dein Ruhepuls liegt im gewohnten Bereich.', 'Ein erhöhter Ruhepuls kann von Ermüdung, Hitze oder einem beginnenden Infekt kommen.'),
    M('sleepH', 'Schlafdauer', 'h', 'up', 1, 'Viel Schlaf, das unterstützt die Anpassung an dein Training.', 'Ausreichend, aber etwas mehr Schlaf würde der Erholung helfen.', 'Zu kurz. Heute Abend 30 bis 60 Minuten früher ins Bett, das hilft der Erholung.'),
    M('sleepScore', 'Schlafwert', '', 'up', 0, 'Erholsamer Schlaf, die Uhr misst ruhige Phasen.', 'Normale Schlafqualität.', 'Unruhige Nacht. Spätes Essen, Alkohol oder Koffein am Nachmittag können Gründe sein.'),
    M('sleepPct', 'Schlaf', '%', 'up', 0, 'Du hast deinen Schlafbedarf gut gedeckt.', 'Bedarf zum großen Teil gedeckt.', 'Dein Schlafbedarf ist nicht gedeckt, die Schlafschuld wächst.'),
    M('avgSleepingHR', 'Puls im Schlaf', 'bpm', 'down', 0, 'Ruhiger Puls in der Nacht, dein Körper konnte abschalten.', 'Gewohnter Nachtpuls.', 'Erhöhter Nachtpuls nach harter Einheit, spätem Essen oder Alkohol. Morgen eher ruhig angehen.'),
    M('respiration', 'Atemfrequenz', '/min', 'mid', 1, 'Eine erhöhte Atemfrequenz kann ein frühes Zeichen für einen Infekt sein. Beobachte den Verlauf.', 'Ruhige, gewohnte Atmung.', 'Sehr ruhige Atmung in der Nacht, unauffällig.'),
    M('spO2', 'Sauerstoff', '%', 'up', 0, 'Gute Sauerstoffsättigung.', 'Gewohnte Sättigung.', 'Niedriger als sonst. Einzelwerte schwanken, nur dauerhaft niedrige Werte zählen.'),
    M('steps', 'Schritte', '', 'up', 0, 'Viel Bewegung im Alltag, das stärkt die Grundlage ohne Belastung.', 'Ein normaler Bewegungstag.', 'Wenig Alltagsbewegung. Ein kurzer Spaziergang hilft Erholung und Kopf.'),
    M('floors', 'Etagen', '', 'up', 0, 'Viele Treppen. Das kräftigt Beine und Kreislauf nebenbei.', 'Ein normaler Tag auf der Treppe.', 'Wenig Treppen. Schon ein paar Etagen zu Fuß statt mit dem Aufzug zählen.'),
    M('weight', 'Gewicht', 'kg', 'mid', 1, 'Höher als sonst. Tagesschwankungen kommen oft von Wasser und Salz, zählen tut der Wochentrend.', 'Stabil im gewohnten Bereich.', 'Niedriger als sonst. Bei hartem Training auf genug Energie achten.'),
    M('bodyFat', 'Körperfett', '%', 'down', 1, 'Niedriger Körperfettanteil im Vergleich zu deinem Verlauf.', 'Gewohnter Bereich.', 'Höher als sonst. Waagen messen Körperfett ungenau, der Trend über Wochen zählt.'),
    M('ctl', 'Fitness', '', 'up', 0, 'Deine Fitness ist hoch wie selten, die Arbeit der letzten Wochen trägt.', 'Fitness auf deinem gewohnten Niveau.', 'Weniger Fitness als sonst. Regelmäßigkeit bringt sie schneller zurück als einzelne harte Tage.'),
    M('atl', 'Ermüdung', '', 'mid', 0, 'Hohe Ermüdung aus den letzten Tagen. Plane bald einen lockeren Tag.', 'Ermüdung im gewohnten Rahmen.', 'Wenig Ermüdung, du bist frisch und belastbar.'),
    M('tsb', 'Form', '', 'mid', 0, 'Du bist sehr frisch. Ideal vor einem Wettkampf, sonst ruhig wieder mehr trainieren.', 'Form im gewohnten Bereich zwischen Aufbau und Frische.', 'Sehr müde im Vergleich zu sonst. Achte auf Schlaf und plane Erholung ein.'),
    M('strain', 'Tageslast', '', 'mid', 1, 'Ein harter Tag für deine Verhältnisse. Morgen Erholung einplanen.', 'Gewohnte Tagesbelastung.', 'Ein ruhiger Tag, gut für die Erholung.'),
    M('load', 'Trainingslast', '', 'mid', 0, 'Mehr Last als üblich. Das baut Form auf, wenn die Erholung mitkommt.', 'Übliche Last.', 'Wenig Last heute.'),
    M('eftp', 'eFTP', 'W', 'up', 0, 'Deine geschätzte Schwellenleistung ist stark wie selten.', 'Schwellenleistung auf gewohntem Niveau.', 'Schwellenleistung unter deinem Schnitt. Nach Pausen ist das normal und kommt schnell wieder.'),
    M('vo2max', 'VO2max', '', 'up', 1, 'Starke Ausdauerleistung im Vergleich zu deinem Verlauf.', 'Gewohnte Ausdauerleistung.', 'Etwas weniger als sonst. Lange lockere Einheiten und Intervalle heben sie wieder.'),
    M('rampRate', 'Anstieg Fitness', '/Woche', 'mid', 1, 'Schneller Aufbau. Mehr als etwa 5 bis 8 pro Woche ist ein schneller Aufbau – lieber gleichmäßig steigern.', 'Gesunder, gleichmäßiger Aufbau.', 'Die Fitness sinkt gerade. Gewollt in der Erholungswoche, sonst wieder Umfang aufbauen.'),
  ].map((m) => [m.key, m]),
)

/** Wochenwerte je Sportart (Vergleich mit den eigenen Wochen des letzten Jahres) */
export const WEEKLY: Record<string, MetricDef> = Object.fromEntries(
  [
    M('wkN', 'Einheiten pro Woche', '', 'up', 1, 'Sehr regelmäßig unterwegs. Regelmäßigkeit ist der stärkste Hebel für Fortschritt.', 'Gewohnte Häufigkeit.', 'Seltener als sonst. Lieber öfter kurz als selten lang.'),
    M('wkH', 'Stunden pro Woche', 'h', 'up', 1, 'Viel Umfang für deine Verhältnisse. Achte darauf, dass Schlaf und Erholung mitkommen.', 'Gewohnter Umfang.', 'Weniger Umfang als sonst. In Erholungswochen gewollt, sonst langsam steigern.'),
    M('wkKm', 'Kilometer pro Woche', 'km', 'up', 0, 'Viele Kilometer. Steigere lieber langsam und vermeide einzelne, viel längere Läufe als zuletzt.', 'Gewohnte Strecke.', 'Weniger Kilometer als sonst.'),
    M('ef', 'Effizienz', '', 'up', 2, 'Mehr Leistung pro Herzschlag, deine Grundlagenausdauer wird besser.', 'Effizienz auf deinem Niveau.', 'Weniger Leistung pro Herzschlag. Hitze, Müdigkeit oder fehlende lockere Einheiten sind typische Gründe.'),
    M('decoupling', 'Entkopplung', '%', 'down', 1, 'Puls bleibt bei langen Einheiten stabil, eine solide Grundlage.', 'Gewohnte Entkopplung.', 'Der Puls driftet stärker als sonst. Mehr lange, ruhige Einheiten helfen.'),
  ].map((m) => [m.key, m]),
)
