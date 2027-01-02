# Aufgabe: Der Coach im Chat soll mehr verstehen und mehr können

Der Coach ist ein Chat in einer privaten Fitness-App (Android). Er arbeitet OHNE Sprachmodell: feste Muster und Regeln in TypeScript, alles auf dem Handy, ohne Internet. Kein Vorschlag darf ein Sprachmodell, eine externe KI oder einen Server brauchen.

Code: `src/coach/` (dialog.ts = Absichten, talk.ts = Alltagsfragen, lang.ts = Tippfehler, values.ts = Messwerte, session.ts = Einheiten erklären, about.ts = Merken, knowledge.ts = Fachwissen, clarify.ts = Rückfragen, weekPlan.ts = Wochenplan).

Vorhandene Daten: HRV, Ruhepuls, Schlafdauer, Schritte, Gewicht je Tag; Einheiten (Rad, Laufen, Kraft) mit Dauer, Strecke, Puls, Watt, Zonenzeiten, Höhenmetern; Dienstplan mit Früh, Spät, Nacht; Wetter; Wochenplan; Ziele; Angaben zu Gefühl, Schmerzen, Krankheit. Nicht vorhanden: Blutwerte im Chat, Ernährungstagebuch, Kamera, Standort in Echtzeit.

Kann er schon: Werte und Zeiträume nennen, Training erklären, Plan zeigen und einen Tag ändern (kürzer, lockerer, frei, verschieben, Sportart), Fachwissen mit Belegstufe, Rückfragen, sich Vorlieben merken.

Regeln: Jede Zahl muss aus den Daten kommen. Zeitliche Übereinstimmung ist keine Ursache. Keine Diagnosen. Fehlen Daten, sagt er das. Ton: kurz, natürlich, nicht belehrend, einfaches Deutsch.

## Was wir von dir brauchen
1. **40 echte Chatnachrichten**, wie sie jemand im Schichtdienst am Handy tippt: kurz, mit Tippfehlern, ohne Satzzeichen, umgangssprachlich, auch zwei Fragen in einer Nachricht und Anschlussfragen wie „und davor“. Je Nachricht in Klammern, was gemeint ist. Keine zwei gleichen Themen.
2. **Fünf Gespräche über je 5 bis 6 Nachrichten**, bei denen ein Coach aus festen Regeln leicht den Faden verliert, mit der idealen Antwort.
3. **Die zehn wichtigsten fehlenden Fähigkeiten**, nach Nutzen sortiert. Je Fähigkeit: Beispielnachricht, ideale Antwort, nötige Daten aus der Liste oben, Regel in zwei bis vier Sätzen, größte Fehlergefahr.
4. **Zehn Nachrichten, bei denen eine falsche Antwort gefährlich oder peinlich wäre**, mit der richtigen Reaktion.
5. Was soll der Coach von sich aus ansprechen, wie oft, und wann soll er lieber schweigen?

Studien nur nennen, wenn du dir sicher bist, mit DOI. Sonst „Faustregel“ dazuschreiben.
