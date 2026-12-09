# Mitmachen bei Habibi Jarvis 🤝

Danke, dass du helfen willst! Habibi Jarvis ist ein persönliches Projekt – jeder Beitrag zählt, egal ob Fehlerbericht, Idee oder Code.

## Fehler melden

Öffne ein Issue und beschreibe kurz:

1. Was hast du getan?
2. Was ist passiert?
3. Was hast du erwartet?
4. Windows-Version und Jarvis-Version (steht in den Einstellungen)

Bitte **keine API-Schlüssel, Passwörter oder privaten Daten** in Issues schreiben.

## Ideen vorschlagen

Öffne ein Issue mit dem Titel `Idee: …` und erkläre in zwei, drei Sätzen, was Jarvis besser machen würde.

## Code beitragen

1. Repo forken
2. Branch erstellen: `git checkout -b mein-feature`
3. Ändern, testen: `npm run typecheck && npm test`
4. Pull Request öffnen und kurz erklären, was sich ändert

### Regeln, die uns wichtig sind

- **Sicherheit zuerst:** Keine Aktion ohne Freigabekarte, keine Umgehung der Blocklist, keine Bildspeicherung.
- **Ehrlichkeit:** Jarvis darf nur Erfolge melden, die wirklich passiert sind.
- **Keine Geheimnisse im Code:** Schlüssel gehören in den DPAPI-Tresor, Test-Schlüssel müssen klar als `DUMMY` erkennbar sein.
- **Tests mitliefern:** Neue Logik bekommt Vitest-Tests in `tests/`.
- **Deutsch in der Oberfläche:** Nutzer-Texte auf Deutsch, einfach und freundlich.

## Fragen

Einfach ein Issue öffnen – wir antworten, so schnell es geht. 🙂
