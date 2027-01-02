# Aufgabe: Die App soll schlauer werden und menschlicher schreiben

Rückmeldung des Nutzers: „Ich finde die App nicht schlau genug. Sie ist nicht wirklich smart, und die Texte wirken wenig menschlich, eher starr und faktenbasiert. Die App sollte die Werte auch nach breiten allgemeinen und wissenschaftlichen Erkenntnissen vergleichen können und dadurch Tipps geben.“

Unten stehen alle Sätze, die die App heute auf ihren Seiten zeigt (erfundene Daten), die Regeln, aus denen sie entstehen, und neue allgemeine Richtwerte (norms.ts). Die App hat KEIN Sprachmodell: Sätze entstehen aus festen Regeln in TypeScript auf dem Handy, ohne Internet.

Vorhandene Daten je Tag: HRV (RMSSD), Ruhepuls, Schlafdauer, Schlafzeiten, Schritte, Gewicht, Größe, Alter, Geschlecht, teils VO2max-Schätzung. Einheiten (Rad, Laufen, Kraft) mit Dauer, Strecke, Puls, Watt, Zonenzeiten. Dienstplan mit Früh, Spät, Nacht. Wetter.

Regeln: Jede Zahl kommt aus den Daten. Zeitliches Zusammentreffen ist keine Ursache. Keine Diagnosen. Nie „du bist müde“, nur „dein Erholungswert ist niedrig“. Einfaches Deutsch, ganze Sätze, duzen, nicht belehrend, keine Emojis, keine Floskeln.

## Was wir von dir brauchen
1. **Die 15 starrsten Sätze** aus dem Text unten, jeweils mit einer besseren Fassung in zwei Varianten, die dasselbe aussagen und nichts dazuerfinden.
2. **Zehn Regeln, die mehrere Werte verbinden** und dadurch klüger wirken als jeder Wert für sich (zum Beispiel: Ruhepuls zwei Schläge höher, aber allgemein sehr niedrig, und gestern war ein harter Tag). Je Regel: Bedingung mit Zahlen, Beispielsatz, wann sie schweigen soll, größte Fehlergefahr.
3. **Vergleich mit anderen Menschen**: Für welche dieser Werte gibt es belastbare Verteilungen nach Alter und Geschlecht, und für welche nicht? Nenne Studie mit DOI nur, wenn du dir sicher bist, sonst „unsicher“.
4. **Der eine beste Tipp**: eine Reihenfolge-Regel, nach der die App aus allen Lücken (zu wenig Schlaf, zu wenig Bewegung, zu hart trainiert, zu wenig Kraft, unregelmäßige Nächte) genau einen Hebel auswählt, auch für jemanden im Schichtdienst. Mit Zahlenbeispiel.
5. Wo widersprechen sich Sätze in der App heute oder sagen zweimal dasselbe? Mit Zitat.
