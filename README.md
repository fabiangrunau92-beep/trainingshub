# Fitness Hub

> Umbau v3 (Branch `fitness-hub-v3`): Vite + React + TypeScript + Tailwind + Capacitor (Android).
> Die bisherige App liegt unverändert in `legacy/`.
>
> ```
> npm ci && npm run dev        # lokal
> npm run build && npx cap sync android   # Android-Projekt aktualisieren
> ```
> Nach dem Merge: GitHub → Settings → Pages → Source auf „GitHub Actions“ stellen.

## Vorgänger: Trainings Hub (v2)

Persönliche Trainings- und Erholungs-App. Alle Daten kommen direkt von
[Intervals.icu](https://intervals.icu) über einen persönlichen API-Schlüssel,
der nur im Browser des jeweiligen Geräts gespeichert wird. Kein Server, kein Konto, keine KI.

Installierbar als App (PWA): Seite im Browser öffnen, dann „Zum Startbildschirm hinzufügen".

## Was berechnet wird

| Kennzahl | Grundlage |
|---|---|
| Erholung 0–100 | HRV (lnRMSSD) 50 %, Ruhepuls 25 %, Schlaf 25 %, jeweils als z-Wert gegen die eigene 60-Tage-Basislinie |
| Tagesbelastung 0–21 | logarithmische Skala aus Tageslast ÷ Fitness, angelehnt an Borg/Whoop |
| Tagesziel | aus der Erholung abgeleitete erlaubte Tageslast |
| HRV-Status | 60-Tage-Basislinie ± SWC (0,5 × Streuung), Methode HRV4Training |
| Fitness / Ermüdung / Form | CTL 42 Tage, ATL 7 Tage, Form = CTL − ATL (Intervals.icu) |
| Belastungsverhältnis | ACWR = ATL ÷ CTL, Zielkorridor 0,8–1,3 |
| Monotonie | nach Foster: Mittel ÷ Streuung der Tageslast über 7 Tage |
| VO2max | bis zu vier Verfahren: Radleistung (FTP), Uth-Formel, Jurca-Gleichung (BMI), HUNT-Gleichung (nur mit Taille) |
| Fitness-Alter | geschätzte VO2max gegen die HUNT3-Referenzwerte nach Nes u. a.; eine Taillenmessung ist nicht nötig |

| Trainingsstand 0–100 | Mittel aus Grundlage, Aufbau, Konstanz und Balance |

Jede Zahl lässt sich in der App antippen; dort stehen Teilwerte, Einordnung und Empfehlung.
Die App lädt beim ersten Start 400 Tage und holt danach im Hintergrund bis zu rund fünf Jahre Historie nach.
