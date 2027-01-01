# Fitness Hub – Datenschutz

Fitness Hub ist eine private App. Alle Gesundheits- und Trainingsdaten (aus Intervals.icu und, falls freigegeben, aus Health Connect) werden nur auf deinem Gerät verarbeitet und gespeichert. Ausnahme: Schaltest du „Puls an anderes Handy senden“ ein, legt die App den Puls je Stunde in deinem eigenen Intervals.icu-Konto ab.

- Kein eigener Server, keine Werbung, kein Tracking.
- Verbindungen nur zu: Intervals.icu (deine Daten, mit deinem API-Key), GitHub (App-Updates), Open-Meteo (Wetter, Koordinaten und Name deines gewählten Orts). Diese Dienste sehen dabei wie bei jedem Abruf deine IP-Adresse. Gesundheitswerte gehen nur an Intervals.icu.
- Der API-Key liegt verschlüsselt auf dem Gerät (Android Keystore). Im Browser und in älteren App-Dateien liegt er unverschlüsselt im App-Speicher.
- Das automatische Backup ist mit deinem API-Key verschlüsselt. Nach einem Wechsel des Keys öffnen sich ältere Backups nur mit dem alten Key. Der Export von Hand ist unverschlüsselt und enthält den API-Key nicht.
- Health Connect: gelesen werden nur die Datentypen, die du freigibst (z. B. Schlafzeiten, Herzfrequenz, Schritte), um Berechnungen zu verbessern. Alle gelesenen Tages-, Stunden- und Schlafwerte bleiben ohne Ablaufdatum auf dem Gerät gespeichert, ebenso die Sekundenwerte deiner Einheiten aus Intervals.icu.
- Löschen: App deinstallieren oder in den Android-Einstellungen den Speicher der App löschen. Backups im Ordner Dokumente/FitnessHub bleiben dabei erhalten und müssen von Hand gelöscht werden.
