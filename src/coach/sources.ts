/**
 * Studien, auf die sich die Aussagen des Coaches stützen. Jede DOI wurde am 01.01.2027 bei Crossref aufgelöst und die
 * Zusammenfassung bei PubMed gelesen (nur die Zusammenfassung, nicht der Volltext). `says` gibt wieder, was dort steht.
 * Keine dieser Arbeiten nennt die Schwellen in coach/claim.ts; die sind eigene technische Regeln.
 */
export interface Source { by: string; doi: string; says: string }
const s = <T extends Record<string, Source>>(x: T) => x
export const SOURCES = s({
  buchheit: { by: 'Buchheit 2014', doi: '10.3389/fphys.2014.00073', says: 'Pulswerte nur mit Messfehler, kleinster wichtiger Änderung und Trainingskontext deuten; sie zeigen nicht alles über Müdigkeit und Leistung.' },
  plews: { by: 'Plews 2014', doi: '10.1123/ijspp.2013-0455', says: 'Für die Beobachtung von Training mindestens drei gültige HRV-Messungen pro Woche verwenden.' },
  bosquet: { by: 'Bosquet 2008', doi: '10.1136/bjsm.2007.042200', says: 'Änderungen von Puls und HRV bei Überlastung sind klein bis mittel und können in der Tagesschwankung liegen; nur mit anderen Zeichen deutbar.' },
  lemeur: { by: 'Le Meur 2013', doi: '10.1249/MSS.0b013e3182980125', says: 'Bei überlasteten Ausdauersportlern stieg die HRV im Wochenmittel; einzelne Messungen zeigten das nicht.' },
  bellenger: { by: 'Bellenger 2016', doi: '10.1007/s40279-016-0484-2', says: 'HRV nach Belastung steigt bei guter Anpassung und auch bei Überlastung; Ruhe-HRV reagiert auf Überlastung kaum.' },
  duking: { by: 'Düking 2021', doi: '10.1016/j.jsams.2021.04.012', says: 'Training nach HRV: kleiner, nicht gesicherter Vorteil bei Leistung und VO2max.' },
  dial: { by: 'Dial 2025', doi: '10.14814/phy2.70527', says: 'Uhren und Ringe messen nächtlichen Puls und HRV unterschiedlich genau. Amazfit war nicht dabei.' },
  quer: { by: 'Quer 2020', doi: '10.1371/journal.pone.0227709', says: 'Der Ruhepuls ist bei jedem Menschen recht stabil, hat eine Jahresschwankung und einzelne Abweichungen.' },
  alcohol: { by: 'Pietilä 2018', doi: '10.2196/mental.9519', says: 'Alkohol stört die Erholung des Herzens im Schlaf, je mehr, desto stärker.' },
  stress: { by: 'Kim 2018', doi: '10.30773/pi.2017.08.17', says: 'Stress verändert die HRV.' },
  flu: { by: 'Radin 2020', doi: '10.1016/S2589-7500(19)30222-5', says: 'Auffälliger Ruhepuls und Schlaf vieler Nutzer gehen mit Grippewellen einher (Gruppe, keine Einzeldiagnose).' },
  warm: { by: 'O’Connor 2025', doi: '10.1186/s12916-025-04513-0', says: 'Schlafzimmer über 24 °C: niedrigere HRV und höherer Puls, untersucht bei älteren Erwachsenen.' },
  shift: { by: 'Chung 2009', doi: '10.5271/sjweh.1324', says: 'Nachtschicht verändert die Steuerung des Herzens im Schlaf (Pflegekräfte).' },
  composite: { by: 'Doherty 2025', doi: '10.1515/teb-2025-0001', says: '14 Gesamtwerte wie Erholung oder Bereitschaft von 10 Herstellern: kaum geprüft, Gültigkeit unsicher.' },
  saw: { by: 'Saw 2016', doi: '10.1136/bjsports-2015-094758', says: 'Eigene Angaben zum Befinden spiegeln Trainingslast besser als gemessene Werte; beide stimmen oft nicht überein.' },
  chinoy: { by: 'Chinoy 2021', doi: '10.1093/sleep/zsaa291', says: 'Uhren erkennen Schlaf gut, Wachphasen schlechter; Schlafphasen uneinheitlich.' },
  stages: { by: 'Schyvens 2025', doi: '10.1093/sleepadvances/zpaf021', says: 'Schlafphasen von sechs Uhren stimmen nur gering bis mittel mit dem Schlaflabor überein.' },
  craven: { by: 'Craven 2022', doi: '10.1007/s40279-022-01706-y', says: 'Akuter Schlafmangel senkt die körperliche Leistung im Mittel, morgens kaum, nachmittags eher.' },
  chronic: { by: 'Van Dongen 2003', doi: '10.1093/sleep/26.2.117', says: 'Mehrere kurze Nächte verschlechtern die Aufmerksamkeit immer weiter, oft unbemerkt.' },
  extend: { by: 'Cunha 2023', doi: '10.1186/s40798-023-00599-z', says: 'Länger schlafen half Sportlern am ehesten, die Qualität der Studien ist begrenzt.' },
  banister: { by: 'Hellard 2006', doi: '10.1080/02640410500244697', says: 'Die Zeitkonstanten von Fitness- und Ermüdungsmodellen sind beim Einzelnen sehr unsicher.' },
  acwr: { by: 'Impellizzeri 2020', doi: '10.1123/ijspp.2019-0864', says: 'Das Verhältnis aus kurzer und langer Last ist als Grundlage für Trainingsratschläge gegen Verletzungen nicht belegt.' },
  runspike: { by: 'Schuster Brandt Frandsen 2025', doi: '10.1136/bjsports-2024-109380', says: 'Läufe über 10 % länger als der längste der letzten 30 Tage gingen mit mehr Überlastungsverletzungen einher (Beobachtung).' },
  ots: { by: 'Meeusen 2013', doi: '10.1249/MSS.0b013e318279a10a', says: 'Kein einzelner Messwert weist Übertraining nach; es ist eine Ausschlussdiagnose.' },
  hrday: { by: 'Lamberts 2009', doi: '10.1519/JSC.0b013e3181a2dcdc', says: 'Der Puls bei gleicher Belastung schwankt von Tag zu Tag um etwa drei Schläge oder mehr.' },
  heat: { by: 'Ely 2007', doi: '10.1249/mss.0b013e31802d3aba', says: 'Mit Wärme wird Ausdauerleistung im Mittel schlechter.' },
  ftp: { by: 'Borszcz 2020', doi: '10.1055/a-1018-1965', says: 'Der 20-Minuten-Test schwankt bei trainierten Radfahrern um rund 3 % (Variationskoeffizient 2,9 %).' },
  ftp20: { by: 'Mackey 2021', doi: '10.1080/02640414.2021.1955515', says: 'FTP ist gut wiederholbar, aber nicht mit anderen Schwellen gleichzusetzen; die Studienlage ist begrenzt.' },
  vo2: { by: 'Molina-Garcia 2022', doi: '10.1007/s40279-021-01639-y', says: 'VO2max-Schätzungen von Uhren passen im Mittel, beim Einzelnen ist der Fehler groß.' },
  response: { by: 'Atkinson 2015', doi: '10.1113/EP085070', says: 'Persönliche Reaktionen auf Training lassen sich ohne Vergleichsmessung kaum von Zufall trennen.' },
  tid: { by: 'Silva Oliveira 2024', doi: '10.1007/s40279-024-02034-z', says: 'Polarisiertes Training verbessert die VO2max etwas mehr, andere Leistungswerte ähnlich wie andere Aufteilungen.' },
  strength: { by: 'Llanos-Lagos 2024', doi: '10.1007/s40279-023-01978-y', says: 'Schweres und explosives Krafttraining kann die Laufökonomie verbessern, leichteres wohl weniger.' },
  strengthride: { by: 'Rønnestad 2014', doi: '10.1111/sms.12104', says: 'Schweres Krafttraining zusätzlich zur Ausdauer kann die Leistung auf dem Rad und beim Laufen verbessern.' },
  taper: { by: 'Bosquet 2007', doi: '10.1249/mss.0b013e31806010e0', says: 'Zwei Wochen mit 41 bis 60 % weniger Umfang vor dem Wettkampf brachten im Mittel den größten Gewinn.' },
  detrain: { by: 'Mujika 2000', doi: '10.2165/00007256-200030020-00002', says: 'Schon kurze Trainingspausen senken Anpassungen des Ausdauertrainings.' },
  food: { by: 'Thomas 2016', doi: '10.1249/MSS.0000000000000852', says: 'Gemeinsames Positionspapier zur Ernährung im Sport.' },
  sleep7: { by: 'Hirshkowitz 2015', doi: '10.1016/j.sleh.2014.12.010', says: 'Empfehlung eines Expertengremiums: 7 bis 9 Stunden Schlaf für Erwachsene, 7 bis 8 für Ältere.' },
  gastin: { by: 'Gastin 2001', doi: '10.2165/00007256-200131100-00003', says: 'Alle Wege der Energiegewinnung arbeiten bei fast jeder Belastung zusammen; bei maximaler Anstrengung liefern aerob und anaerob nach 1 bis 2 Minuten gleich viel.' },
  seiler: { by: 'Seiler 2010', doi: '10.1123/ijspp.5.3.276', says: 'Ausdauersportler auf nationalem oder internationalem Niveau trainieren etwa 80 % der Einheiten locker und 20 % hart (beschreibende Studien).' },
  molmen: { by: 'Mølmen 2019', doi: '10.2147/OAJSM.S180408', says: 'Blocktraining brachte im Mittel etwas mehr VO2max und Leistung als die übliche Mischung; kleine Studien mit meist geringer Qualität.' },
  kiely: { by: 'Kiely 2018', doi: '10.1007/s40279-017-0823-y', says: 'Übersicht und Meinung: Die alten Annahmen hinter der Periodisierung sind nicht mehr gut begründet.' },
  weight: { by: 'Swift 2014', doi: '10.1016/j.pcad.2013.09.012', says: 'Ausdauertraining allein führt im üblichen Umfang meist nur zu kleiner Gewichtsabnahme.' },
})
export type SourceKey = keyof typeof SOURCES
