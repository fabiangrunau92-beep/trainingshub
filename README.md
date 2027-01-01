# KI-Ideenrunde

Dieser Branch enthält nicht die App, sondern eine Ideenrunde mit mehreren kostenlosen KI-Modellen über OpenRouter.
Ein Push mit `[runde]` in der Commit-Nachricht startet sie (am besten eine je Tag, frei sind 50 Anfragen am Tag). Vorgaben stehen in `auftrag.md`, die Aufgaben in `aufgaben/`.

1. Jedes Modell liest Teile des öffentlichen App-Codes (Branch `fitness-hub-v3`) und schlägt Ideen vor.
2. Jedes Modell bewertet die Ideen aller anderen.

Jeder Push legt fertige Ergebnisse im Branch `ki-ergebnis` ab, auch ohne neue Runde. Kein Modell kann hier etwas ändern: Die Runde hat nur Leserechte, nur der kleine Ablage-Job darf schreiben.
Nötig ist das Secret `OPENROUTER_API_KEY`. Verwendet werden nur Modelle mit der Endung `:free`.

Ergebnisse: Branch `ki-ergebnis`, eine Datei je Lauf.
