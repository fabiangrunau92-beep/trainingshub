# Fitness Hub – Metriken

Herkunft: **I** = direkt aus Intervals.icu · **B** = aus Messwerten berechnet · **S** = eigenes Modell (Schätzung) · **NA** = nicht verfügbar.
Datenqualität: Hoch · Mittel · Eingeschränkt · Zu wenig Daten (`src/utils/quality.ts`). Jede Anzeige im Info-Blatt nennt Quelle, Qualität und Gründe.

Grundregeln: Intervals-Werte werden übernommen, nicht neu berechnet (CTL, ATL, Load, Zonen, eFTP, Ramp Rate). Fehlende Werte bleiben `null` und werden nie als Normalwert behandelt. Keine Schlafphasen, kein SpO₂ und keine Atemfrequenz, wenn die Uhr sie nicht liefert.

## Intervals.icu-Felder (src/api/intervals.ts)

| Bereich | Felder |
|---|---|
| Wellness `athlete/0/wellness` | hrv (rMSSD), hrvSDNN, restingHR, sleepSecs, sleepScore, sleepQuality (1–4), avgSleepingHR, respiration, spO2, ctl, atl, rampRate, weight, vo2max, steps, bodyFat, readiness, sportInfo[].eftp |
| Aktivitäten `athlete/0/activities` | type, moving_time, distance, icu_training_load, icu_hr_zone_times, icu_hr_zones, icu_zone_times, icu_power_zones, icu_ftp, average_heartrate, max_heartrate, calories, icu_weighted_avg_watts (NP), icu_average_watts, icu_intensity (IF %), icu_efficiency_factor, total_elevation_gain, average_speed |
| Profil `athlete/0`, `sport-settings` | Geburtsdatum, Geschlecht, Gewicht, Größe, FTP, LTHR, HFmax, hr_zones/names, power_zones/names |

Abfrage: einmal 365 Tage, Cache 7 Tage im Gerät (react-query Persister). Keine weiteren Abfragen für neue Metriken.

## Metriken

| Metrik | Herkunft | Formel / Definition | Eingaben | Einheit | Literatur / Grundlage | Grenzen | Tests |
|---|---|---|---|---|---|---|---|
| CTL (Fitness, Fitnesspunkte) | I | Intervals: exp. Mittel der Load, τ = 42 T. | ctl | Punkte | Banister 1975; Coggan PMC | Load-Modell der Quelle | fitness.test |
| ATL (Ermüdung) | I | τ = 7 T. | atl | Punkte | wie oben | – | – |
| TSB (Form) | I | round(CTL) − round(ATL), wie Intervals | ctl, atl | Punkte | wie oben | – | – |
| Ramp Rate | I | CTL-Änderung pro Woche | rampRate | /Woche | Intervals | – | Hinweis-Test |
| eFTP | I | Intervals-Schätzung aus Leistungskurve | sportInfo.eftp | W | Intervals | nur Rad | – |
| Load je Einheit | I | icu_training_load (Power-, HR- oder Pace-TSS je nach Daten) | – | – | Coggan; Intervals | Sportart-abhängig | – |
| NP, Ø W, IF, EF | I | Intervals | – | W, –, – | Coggan | nur mit Leistungsmesser | – |
| Zeit in Zonen | I | Intervals, Grenzen aus Sport-Einstellungen | – | s | – | – | – |
| Tageslast (0–21) | B | 6,2 · ln(1 + Load/22), max 21; dazu Alltagsschritte: 2 Load je 1.000 Schritte (48 eigene Spaziergänge, Median 2,4 je km), Schritte aufgezeichneter Läufe (1 m) und Spaziergänge (0,75 m) vorher abgezogen; Schlafbedarf, Energie-Akku, ACWR und Limits rechnen nur mit Einheiten; ohne Load aus HF-Zonen auf TSS-Skala (je Stunde 30/55/70/80/100/120/140, bei 5 Zonen Z5 = 120; Friel). Tagesziel = Vielfaches der CTL vom Vortag (mind. 20): grün 1,5–2,5, gelb 0,75–1,5, rot 0–0,75 | Load, Zonen | – | eigene logarithmische Skala | keine physiol. Validierung | biometricsEngine.test |
| HRV-Tageswert | I | rMSSD; SDNN nur, wenn im Fenster nie rMSSD vorkommt; nie gemischt | hrv, hrvSDNN | ms | Task Force 1996; Plews 2013 | Messzeit/Gerät | metrics.test |
| HRV-Baseline | B | 30 Vortage in ln(rMSSD), Ausreißer > 3·MAD·1,4826 entfernt, μ ± σ (σ mind. 0,05), ab 7 Tagen, stabil ab 14 | hrv | ms | Plews 2012 | wenig Tage | metrics.test |
| HRV-Trend | B | Mittel ln(rMSSD) 7 Tage (≥ 4 Werte) vs. 30 Tage davor (≥ 7); Normalbereich μ ± 0,5 σ | hrv | ms | Plews 2012/2013, Buchheit 2014 (SWC) | – | metrics.test |
| Ruhepuls-Baseline | B | wie HRV, aber in bpm (σ mind. 1,5, ab 3 Tagen), z umgekehrt (niedriger = besser) | restingHR | bpm | Buchheit 2014 | – | biometricsEngine.test |
| Recovery (1–99 %) | S | z = Σ wᵢ·zᵢ / Σ w; HRV 0,5, Ruhepuls 0,35, Schlaf 0,15 (ohne Schlaf 0,6/0,4); z je ±3 begrenzt; Sigmoid: z 0 → 65 %, +1,5 → 90 %, −1,5 → 30 % | HRV-, RHR-z, Schlafleistung | % | HRV als stärkster Einzelmarker (Plews 2013), RHR ergänzend (Buchheit 2014), Schlaf als Modulator (Fullagar 2015) | Gewichte Expertenschätzung, nicht validiert | biometricsEngine.test, metrics.test |
| Recovery-Faktoren | B | Beitrag = wᵢ·zᵢ/Σw, Summe = Gesamt-z | – | σ | – | – | metrics.test |
| Schlafbedarf | S | 8 h + 0,05 h je Punkt Tageslast vom Vortag, max. 10 h; Schlafschuld nur im Schlafkonto (Summe der letzten 7 Nächte) | Strain, Schlaf | h | Hirshkowitz 2015 (7–9 h) | individuelle Unterschiede | biometricsEngine.test |
| Schlafschuld | B | Σ max(0, Bedarf − Schlaf) der letzten 3 Nächte | sleepSecs | h | Van Dongen 2003 | nur 3 Nächte | biometricsEngine.test |
| Schlafleistung | B | Schlaf / Bedarf, max 100 % | sleepSecs | % | – | – | biometricsEngine.test |
| Schlafeffizienz, Schlafphasen | NA | braucht Bettzeit bzw. Phasen; Intervals liefert sie nicht | – | – | – | – | – |
| Schlafkonsistenz (Fitness-Alter) | S | Näherung: Abweichung der Dauer zu 4 Vornächten | sleepSecs | % | Phillips 2017 (SRI, hier nur Näherung) | ohne Uhrzeiten | healthspan.test |
| Schlafregelmäßigkeit | S | SRI = 200 · Anteil gleicher Minuten (Schlaf/wach) im Abstand von 24 h − 100, letzte 28 Tage, ab 5 Tagespaaren; Tag läuft 18–18 Uhr, Nickerchen zählen mit | Schlafzeiten aus Health Connect | 0–100 | Phillips 2017; Windred 2024 (Median 81, unteres Fünftel < 71,6) | Wachphasen in der Nacht zählen als Schlaf | sleepRhythm.test |
| Schlafzeiten je Dienst | B | Median von Bettzeit, Aufwachen, Dauer je Dienst am Tag des Aufwachens, ab 3 Nächten; Verschiebung = Schlafmitte frei minus früheste Dienstart | Health Connect, Kalender | Uhrzeit | Wittmann 2006 (sozialer Jetlag) | nur 28 Tage | sleepRhythm.test |
| Schlafkonto 30 Nächte | B | Summe wie beim 7-Nächte-Konto, nur gemessene Nächte; Verlauf = 7-Nächte-Konto je Tag ab 5 Messungen | sleepSecs, Tageslast | h | wie Schlafkonto | Lücken werden nicht hochgerechnet | sleepRhythm.test |
| Schlaf und Leistung | B | Effizienz gegen eigenen 42-Tage-Median (je Sport, Rad drinnen/draußen getrennt); kurz = ≥ 30 min unter dem Median der 28 Nächte davor (gleiche Uhr), auch als Schnitt über 3 Nächte; ab 6 Tagen je Seite, klar erst ab 2 Standardfehlern | EF, sleepSecs | % | – | Zusammenhang, keine Ursache | sleepRhythm.test |
| Trainingsbereitschaft (0–100) | S | 0,65·Erholung + 0,35·Form; Form = 60 + 2·(TSB / max(CTL, 15) · 100); Stufen ≥ 75 / 55 / 35; rote Erholung oder HRV-Trend unter Normal ohne grüne Erholung → höchstens „reduziert“ | s. links | – | Kombination nach Kiviniemi 2007 (HRV-gesteuertes Training), Gabbett 2016 (akute Last) | Gewichte nicht validiert | metrics.test |
| Energie-Akku (5–100 %) | S | Erholung − 2,5 · Strain − 1,2 · Wachstunden (max 18) | Recovery, Strain, Uhrzeit | % | eigenes Modell | keine Messung | fitness.test, metrics.test |
| VO₂max | I/S | Uhr, sonst 10,8 · (eFTP/0,78)/kg + 7 (ACSM) bzw. 15,3 · HFmax/HFruhe (Uth 2004) | vo2max, eFTP/FTP, Gewicht, HF | ml/kg/min | ACSM; Uth 2004 | grobe Schätzung, beide Wege können über 10 Punkte auseinanderliegen; ohne Uhrwert zählt der Median. Verlauf (Startseite) nur aus Tagen mit demselben Rechenweg | fitness.test |
| Fitness-Alter | S | Gompertz-Modell, 9 Marker, κ = 0,71 (Referenz 30 J. = 28,4); Spanne ± (1 + 4·(1 − Sicherheit) + 1,5 bei geschätzter VO₂max) | s. healthspan.ts | Jahre | Gompertz; Kodama 2009; Mandsager 2018 | Kalibrierung eigen | healthspan.test, metrics.test |
| Hinweise | S | Regeln: HRV-Trend unter Normal (+ ATL ↑ ≥ 3 in 3 T.), 3 Nächte < 85 %, Ruhepuls-z ≤ −1 an 3 Tagen, Ramp Rate > 7, CTL ↑ bei normaler HRV | – | – | Plews 2013; Gabbett 2016 | keine Diagnose | metrics.test |
| Etagen | I | Tagessumme aus Health Connect (Uhr → Zepp → Health Connect), je Tag nur eine Quelle; Wert aus Intervals (floorsClimbed) hat Vorrang, kommt bisher nur von Garmin | Health Connect | – | Messung der Uhr | Zepp gibt bisher keine Etagen weiter (geprüft 26.12.2026), Anzeige nur mit Werten; Vergleich nur mit eigenen Tagen | healthMerge.test |
| Sperre gegen Doppelte | B | Einheiten: gleiche Kennung, zeitliche Überlappung > 50 % der kürzeren (auch über Mitternacht) oder Kopie um ganze Stunden versetzt (andere Quelle, Dauer/Distanz ±1 %, Puls ±1) → nur die Aufnahme mit den meisten Daten zählt. Tage: eine Zeile je Datum. Health Connect: eine Quelle je Nacht bzw. Tageswert | Aktivitäten, Wellness, Health Connect | – | eigene Regel | in Intervals wird nichts gelöscht | unique.test, healthMerge.test |
| Fitness/Ermüdung ohne Doppelte | B | CTL/ATL aus Intervals minus exp. Mittel (42/7 T.) der Last entfernter Doppelter; Typ „Workout“ zählt nur bei ATL | ctl, atl, Load | Punkte | CTL-Formel (linear) | – | unique.test |
| Uhrenwechsel | B | neue Messreihe bei ≥ 14 Tagen ohne Körperwert oder wenn sich an 3 Messtagen in Folge ändert, welche Werte kommen. Alte Werte bleiben sichtbar (grau); Normalbereich nur aus der jetzigen Reihe, Zusammenhänge nach Angleich der Mittelwerte | Wellness | – | eigene Regel | Wechsel ohne geänderte Werte und Lücke bleibt unerkannt | eras.test |
| ACWR | B | exp. Mittel 7 T. / exp. Mittel 28 T. (λ = 2/(N+1), 60 Tage Verlauf); der laufende Tag zählt erst mit eigener Last; < 0,8 weniger als sonst, 0,8–1,3 wie gewohnt, 1,3–1,5 erhöht, > 1,5 stark gestiegen. Unter 150 Last in 7 Tagen „Wiedereinstieg“ statt Warnung. Ruhetag nie allein wegen ACWR, nur zusammen mit reduzierter Bereitschaft | Load | – | Williams 2017; Gabbett 2016; Kritik: Impellizzeri 2020 | umstritten als Verletzungsprädiktor; Grenze 150 ist eine eigene Regel | science.test |
| Tageslimit (Laufen km, Rad min) | S | längste Einheit 30 T. × 1,1; ohne Einheit in 30 T.: ½ der längsten in 90 T., sonst 2 km / 30 min; 7-Tage-Summe ≤ max(1,3 × Ø Woche, 3 × Tageslimit); × 0,7 bei reduzierter Bereitschaft oder ACWR 1,3–1,5, × 0,5 bei ACWR > 1,5; Pause bei Ruhetag/krank | Distanz, Dauer, Bereitschaft, Load | km, min | Schuster Brandt Frandsen 2025 (nur 10-%-Regel, nur Laufen) | übrige Faktoren Faustregeln; Einheiten erst nach dem Abruf sichtbar | limits.test |
| Weg des Jahres | B | Rad = Σ Distanz aller Radeinheiten seit 1. Januar (Rolle zählt mit). Zu Fuß = Schritte × 0,75 m; an Tagen ohne Schrittwert die Distanz aufgezeichneter Läufe und Spaziergänge. Ort = letzte Station auf dem Weg vom Heimatort nach Peking, Weglänge = Luftlinie zwischen den Stationen × 1,2. Heimatort = häufigster Ort im Namen der ersten Einheit eines Tages | Distanz, steps | km | – | Straßenkilometer und Schrittlänge geschätzt | journey.test |
| Landkarte, entdeckte km² | B | Zahl der Felder 0,009° × 0,009° (≈ 1 km²), durch die eine GPS-Strecke führt; Linien auf ≈ 12 m vereinfacht, getrennt ab 500 m Sprung | latlng-Stream | km² | – | nur Einheiten mit GPS, ohne Zwift | tracks.test |
| Dienst und Belastung | S | Abschlag auf das Tageslimit: × 0,7 vor Nachtdienst, × 0,8 bei < 11 h zwischen zwei Diensten oder ab dem 6. Dienst in Folge; nicht zusätzlich zum Abschlag der Bereitschaft, der stärkere gilt. Zeitfenster: Aufstehen + 30 min bis Dienst − 60 min bzw. Dienstende + 45 min bis Bettzeit − 2 h (hart − 4 h). | Handy-Kalender | – | Vedaa 2016 (< 11 h), Leota 2025 (4 h) | Höhe der Abschläge Faustregel; Erholungswert bleibt unverändert, er enthält vergangene Dienste schon | duty.test, limits.test |
| Dienste im Vergleich | B | Mittel von Erholung, Schlaf, HRV, Ruhepuls am Morgen nach jeder Dienstart minus Mittel nach freien Tagen, 180 Tage, ab 5 Nächten je Gruppe; klar ab 2,6 Standardfehlern der Differenz | Handy-Kalender, Wellness | wie Wert | Welch-Vergleich | Training am Diensttag und Dienst am Folgetag wirken mit; frühere Uhren angeglichen | dutyCompare.test |
| Monotonie, Wochen-Strain | B | Ø/SD der 7 Tageslasten; Strain = Σ Last × Monotonie; > 2 = gleichförmig | Load | – | Foster 1998 | – | round3.test |
| Intensitätsverteilung, PI | B | HF-Zonen (sonst Watt) → locker Z1–2 / mittel Z3–4 / hart Z5+; PI = log10(f1/f2 · f3 · 100), nur bei f1 > f3 > f2 (f2 = 0 → 0,01); > 2 polarisiert | Zonenzeiten | % | Seiler 2010, Treff 2019 | Zonen = Näherung an LT1/LT2 | round3.test |
| Effizienz (EF) | I/B | Rad NP/HF (Intervals), Lauf immer m/min / HF | – | – | Coggan | Hitze, Drift | round3.test |
| Sport-Empfehlungen | S | 80/20, 4×4 min, ≤ 10 %/Woche, Kraft 2×/Woche, Schritte 8–10 Tsd. (< 60 J.) | s. links | – | Seiler 2010, Helgerud 2007, WHO 2020, Paluch 2022 | Regeln, keine Trainingsplanung | round3.test |
| Kalorien | S | Passiv = Grundumsatz 10·kg + 6,25·cm − 5·Jahre + 5 (Frau −161). Training = Kalorien der Einheit minus Grundumsatz in dieser Zeit; ohne Kalorienwert aus Ø-Watt (1 kJ ≈ 1 kcal), Strecke zu Fuß (Laufen 1, Gehen 0,5 kcal/kg/km) oder MET. Alltag = Schritte ohne aufgezeichnete Einheiten × 0,75 m × 0,5 kcal/kg/km. Liefert die Uhr mehr aktive Kalorien, gilt ihr Wert. Durchschnitte nur aus abgeschlossenen Tagen mit Schritten oder Uhrwert | Gewicht, Größe, Alter, Schritte, Einheiten, Health Connect | – | Mifflin-St Jeor 1990, ACSM-Gleichungen, Compendium 2011 | Bewegung ohne Schritte und Verdauung fehlen, wenn die Uhr nichts liefert | kcal.test |
| Tage am Stück | B | Trainingstag ab Load 15 (kurze Fußwege zählen nicht); nach 6 Tagen Ruhetag | Load | Tage | eigene Regel | – | formeln.test |
| Marathon nach Umfang | S | Tanda 2011, erst ab 30 km/Woche und Ergebnis 2:30–4:00 h | km/Woche, Pace | h | Tanda 2011 | Studie: 2:45–3:36 h | – |
| Fitnesspunkte gesammelt | B | Σ Load 7 T. / 42 (Zuwachs ohne Abbau) | Load | Punkte | CTL-Formel | – | – |
| Atemfrequenz, SpO₂ | I/NA | nur Anzeige, wenn geliefert | respiration, spO2 | /min, % | – | – | – |
| Trainingsanalyse: Intensität | B | NP / eFTP des Tages, wenn die FTP in Intervals ≥ 5 % abweicht; Last grob ∝ IF² (nur als Hinweis, Wert aus Intervals bleibt stehen) | NP, FTP, icu_rolling_ftp | % | Coggan | eFTP ist geschätzt | workoutInsights.test |
| Puls-Aussetzer | B | 0 oder < 40, oder < 65 % des oberen Drittels bei laufender Belastung, ab 5 s am Stück, ± 15 s; ab 60 s und 3 % der Zeit gelten Entkopplung, Zonen, Effizienz als unzuverlässig | Streams | s | eigene Regel | – | streamAnalysis.test |
| Einteilung, Pulsdrift aus Streams | B | 2. gegen 1. Hälfte ohne die ersten 5 min; Pausen > 10 s fallen weg | Streams | % | Friel (Entkopplung < 5 %) | – | streamAnalysis.test |
| Bestwerte der Einheit | B | höchstes gleitendes Mittel 5 s/1/5/20 min; schnellste 400 m/1/5/10 km | Streams | W, min | – | – | streamAnalysis.test |
| Auswertung 4 Wochen | B | 4 Wochen gegen die Zeit davor bzw. letzte Woche gegen die drei davor (utils/metricInsights.ts) | Tageswerte | – | – | beschreibend, keine Ursachen | metricInsights.test |
| Bericht 30 Tage | B | letzte 30 Tage gegen die 30 davor (utils/report.ts); Einheiten ab 10 min; Schritte und Kalorien über 30 abgeschlossene Tage; Training ab 15 %, Fitness ab 2 Punkten verändert; deutlich erst ab 2 Standardfehlern und 6 Tagen je Zeitraum, Gewicht ab 0,5 kg; bei Uhrenwechsel ohne Wertung; Trainer-Text aus festen Regeln (utils/reportCoach.ts), Trend der Uhrwerte = letzte 7 Tage gegen die Tage davor | Tageswerte, Einheiten | – | – | beschreibend, keine Ursachen | report.test |
| Zahlen hinter den Aussagen | B | Viertel der Einheit, Zeit je 10-W-Stufe, Bestwerte gegen 90 Tage; Verteilung, Monatsmittel, Mittel 1–3 Tage nach Last ≥ 15 ohne weiteres Training dazwischen (utils/details.ts). Unterschiede gelten erst ab 2 Standardfehlern, Zusammenhänge ab |r| ≥ 2/√n | Streams, Tageswerte | – | – | beschreibend | details.test |

## Validierung

`npm test`: feste Testdatensätze mit erwarteten Ergebnissen für jede Formel, Grenzfälle (keine Daten, nur SDNN, Ausreißer, wenig Tage, rote Erholung bei guter Form). Tage werden als lokales Datum (YYYY-MM-DD) verarbeitet; Berechnungen sind reine Funktionen und für jedes historische Datum reproduzierbar. Ändert Intervals nachträglich Daten, rechnet die App beim nächsten Abruf alles neu.

Schreiben: Gewicht und Befinden (fatigue, soreness, stress, mood, motivation, 1–4) per `PUT athlete/0/wellness/{datum}`. Strecke: `GET activity/{id}/streams.json?types=latlng,altitude`.
