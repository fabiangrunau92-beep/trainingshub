# Fitness Hub

Persönliche Trainings-, Schlaf- und Erholungs-App für Android (Vite, React, TypeScript, Tailwind, Capacitor).
Kein eigener Server und kein eigenes Konto. Die Vorgänger-App „Trainings Hub“ (v2) liegt unverändert in `legacy/`.

```
npm ci && npm run dev                   # lokal
npm test && npm run build               # Tests, Typprüfung und Build
npm run build && npx cap sync android   # Android-Projekt aktualisieren (Capacitor-CLI braucht Node 24)
```

Nach dem Merge auf `main`: GitHub → Settings → Pages → Source auf „GitHub Actions“ stellen.

## Datenquellen

| Quelle | Wofür |
|---|---|
| [Intervals.icu](https://intervals.icu) (eigener API-Schlüssel) | Einheiten, Last, Fitness und Ermüdung, HRV, Ruhepuls, Schlafdauer, Schritte |
| Health Connect (freiwillig) | Schlafzeiten, Puls und Schritte je Stunde, Lücken bei Tageswerten |
| Google Kalender auf dem Handy (freiwillig) | Dienstplan |
| Open-Meteo | Wetter |

Beim ersten Start lädt die App die Einheiten seit 2010.

## Kennzahlen

Alle Formeln, Grenzen und Quellen stehen in [METRIKEN.md](METRIKEN.md), das ist die verbindliche Beschreibung.
Eigene Modelle sind dort mit **S** gekennzeichnet; sie sind Schätzungen und nicht medizinisch geprüft.

Datenschutz: [PRIVACY.md](PRIVACY.md)
