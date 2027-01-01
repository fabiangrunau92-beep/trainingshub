# KI-Ideenrunde

Dieser Branch enthält nicht die App, sondern eine Ideenrunde mit mehreren kostenlosen KI-Modellen über OpenRouter.
Ein Push auf diesen Branch startet sie. Vorgaben stehen in `auftrag.md`, die Aufgaben in `aufgaben/`.

1. Jedes Modell liest Teile des öffentlichen App-Codes (Branch `fitness-hub-v3`) und schlägt Ideen vor.
2. Jedes Modell bewertet die Ideen aller anderen.

Das Ergebnis liegt als Artefakt `ideen` am Lauf. Kein Modell kann hier etwas ändern (nur Leserechte).
Nötig ist das Secret `OPENROUTER_API_KEY`. Verwendet werden nur Modelle mit der Endung `:free`.
