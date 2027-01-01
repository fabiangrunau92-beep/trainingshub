# Fitness Hub: Prüfpaket für eine andere KI

Du prüfst meine Android-App „Fitness Hub“, erst den Code, dann das Design. Antworte auf Deutsch, in einfachen Worten.

## Worum es geht

Die App zeigt einer einzelnen Person Training, Schlaf und Erholung. Die Daten kommen aus Intervals.icu und Health Connect. Gebaut mit React, TypeScript, Tailwind und Capacitor. Sie wird am Handy benutzt, oft kurz und nebenbei. Schichtdienste werden berücksichtigt.
Stand: 01.01.2027, Commit 59c81a7.

## Was du bekommst

- Code in drei Textdateien: Teil 1 Berechnungen, Teil 2 Oberfläche, Teil 3 Rest und Android
- Bilder aller sieben Reiter (Heute, Coach, Schlaf, Erholung, Training, Fitness, Bericht), im schwarzen und im hellen Design. Lange Seiten sind in Spalten zerlegt, Spalte 2 geht unter Spalte 1 weiter. Breite des Handys: 390 Punkte.
- Alle Werte in den Bildern sind erfunden. Gleichmäßige Wellen in den Kurven und unstimmige Werte zwischen den Karten können von den Testdaten kommen und sind allein kein Fehler.
- Nicht zu sehen sind: Einstellungen, geöffnete Detailblätter, das Gespräch mit dem Coach, Animationen.

## Bereits in arbeit, bitte nicht als fund melden

- Speichern der Gesundheitsdaten aus 10 Jahren

## Feste entscheidungen, bitte nicht infrage stellen

- Der Aufbau der Seiten und die sieben Reiter bleiben.
- Kurven haben spitze Ecken und keine Punkte.
- Erklärungen zum Rechenweg stehen hinter einem kleinen i.
- Kompakt ja, aber keine winzige Schrift.
- Rosa steht statt Rot für „schlecht“. Bibelverse gehören dazu.

## Teil a: code

Suche nach:
1. falschen Formeln und Rechenfehlern (Erholung, Schlaf, Trainingslast, VO2max, Fitness-Alter, Limits, Vorhersagen)
2. Logikfehlern, vor allem bei Datum, Zeitzone, Jahreswechsel, Nachtdienst, fehlenden Werten und Wechsel der Uhr
3. Aussagen in der App, die die Daten oder die genannten Studien nicht hergeben
4. Abstürzen, Datenverlust, Problemen mit Sicherheit oder Datenschutz
5. langsamen Stellen bei vielen Jahren an Daten

## Teil b: design

Prüfe jeden Reiter in beiden Designs:
1. Versteht man in fünf Sekunden, was heute wichtig ist?
2. Reihenfolge, Abstände, Ausrichtung, Schriftgrößen und Einheitlichkeit
3. Lesbarkeit und Kontrast, auch bei grauem Text. Aus einem Bild kannst du Kontrast nur schätzen, sag das dazu.
4. Diagramme: Achsen, Beschriftung, Farben, Aussage
5. Texte: zu lang, doppelt, unklar oder widersprüchlich
6. Bedienung mit einer Hand, Größe der Knöpfe
7. Was wirkt unfertig oder beliebig, und was würde ein sehr guter App-Designer ändern?

## So antwortest du

- Höchstens 15 Funde je Teil, die schwersten zuerst.
- Code: Datei, Funktion, die betreffende Zeile wörtlich, warum sie falsch ist, ein Beispiel mit Zahlen, ein Vorschlag.
- Design: Reiter und Karte, was stört, warum, ein konkreter Vorschlag mit Maß oder Wortlaut.
- Schreibe zu jedem Fund „sicher“ oder „Vermutung“. Erfinde nichts. Prüfe jeden Fund noch einmal am Code oder am Bild, bevor du ihn nennst.
- Sag am Anfang, welche Dateien und Bilder du ganz gelesen hast und welche nicht.
- Nenne am Ende die drei Änderungen, die am meisten bringen.

## Code

Ganzer Code als drei Textdateien (direkt lesbar):
- https://raw.githubusercontent.com/fabiangrunau92-beep/trainingshub/pruefung/code/FitnessHub-Teil1-Berechnungen.txt
- https://raw.githubusercontent.com/fabiangrunau92-beep/trainingshub/pruefung/code/FitnessHub-Teil2-Oberflaeche.txt
- https://raw.githubusercontent.com/fabiangrunau92-beep/trainingshub/pruefung/code/FitnessHub-Teil3-Rest-und-Android.txt

Einzelne Dateien: https://github.com/fabiangrunau92-beep/trainingshub/tree/fitness-hub-v3

## Design

Alle Werte sind erfunden.

### schwarz 1 Heute

![Design-schwarz-1-Heute](design/Design-schwarz-1-Heute.webp)

### schwarz 2 Coach

![Design-schwarz-2-Coach](design/Design-schwarz-2-Coach.webp)

### schwarz 3 Schlaf

![Design-schwarz-3-Schlaf](design/Design-schwarz-3-Schlaf.webp)

### schwarz 4 Erholung

![Design-schwarz-4-Erholung](design/Design-schwarz-4-Erholung.webp)

### schwarz 5 Training 1

![Design-schwarz-5-Training-1](design/Design-schwarz-5-Training-1.webp)

### schwarz 6 Training 2

![Design-schwarz-6-Training-2](design/Design-schwarz-6-Training-2.webp)

### schwarz 7 Fitness

![Design-schwarz-7-Fitness](design/Design-schwarz-7-Fitness.webp)

### schwarz 8 Bericht

![Design-schwarz-8-Bericht](design/Design-schwarz-8-Bericht.webp)

### hell 1 Heute

![Design-hell-1-Heute](design/Design-hell-1-Heute.webp)

### hell 2 Coach

![Design-hell-2-Coach](design/Design-hell-2-Coach.webp)

### hell 3 Schlaf

![Design-hell-3-Schlaf](design/Design-hell-3-Schlaf.webp)

### hell 4 Erholung

![Design-hell-4-Erholung](design/Design-hell-4-Erholung.webp)

### hell 5 Training 1

![Design-hell-5-Training-1](design/Design-hell-5-Training-1.webp)

### hell 6 Training 2

![Design-hell-6-Training-2](design/Design-hell-6-Training-2.webp)

### hell 7 Fitness

![Design-hell-7-Fitness](design/Design-hell-7-Fitness.webp)

### hell 8 Bericht

![Design-hell-8-Bericht](design/Design-hell-8-Bericht.webp)
