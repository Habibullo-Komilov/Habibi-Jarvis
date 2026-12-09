# Phase 2 – Stabilisieren (Plan, wartet auf Freigabe)

Ziel: Jarvis soll **zuverlässig** laufen – nicht abstürzen, Fehler selbst melden, deine Daten sichern und schnell bleiben.
Es kommen **keine neuen großen Funktionen** dazu (die folgen ab Phase 3). Ausgangslage: Version 0.22.1, 313 Tests.

## Befunde (Prüfung am 24.11.2026)
- Kein Absturzschutz im Hauptprogramm (0 Stellen fangen unerwartete Fehler ab) → ein Fehler kann Jarvis lautlos beenden
- Fehler in der Oberfläche landen nirgends (nur in der unsichtbaren Entwickler-Konsole)
- Gemini-Tageskontingent (20/Tag): Jarvis versucht es trotzdem bei jeder Frage erneut → unnötige Wartezeit
- Code liegt **nur auf diesem Laptop** (Git-Verbindung zeigt auf das fremde OpenJarvis-Projekt) → keine Sicherung
- Deine Jarvis-Daten (Listen, Erinnerungen, Einstellungen) haben keine Sicherungskopie
- `main.ts` 1 507 Zeilen, `App.tsx` 1 015 Zeilen → schwer zu überblicken, Änderungen fehleranfälliger
- Tests hinterlassen leere Ordner in `%TEMP%`; Bauen hinterließ alte Installer (6 GB)
- Protokoll `jarvis.log` wächst unbegrenzt (jetzt 24 KB – noch klein)

## Schritte
### A – Absturzschutz und Fehlerprotokoll
1. Hauptprogramm: unerwartete Fehler abfangen, ins Protokoll schreiben, weiterlaufen
2. Stürzt die Oberfläche ab → automatisch neu laden (mit Hinweis „Jarvis wurde neu gestartet“)
3. Fehler der Oberfläche ins Protokoll schreiben (ohne persönliche Inhalte)
4. Protokoll begrenzen: ab 1 MB wird das alte als `jarvis.old.log` behalten
5. Systemcheck zeigt „Fehler seit dem Start“

### B – Schneller und verlässlicher antworten
6. Gemini-Tageskontingent merken: ist es aufgebraucht, wird Gemini bis zum Tageswechsel übersprungen (keine Wartesekunden)
7. Klare Meldung, wenn zu wenig Arbeitsspeicher für die Offline-KI frei ist (statt minutenlangem Warten)

### C – Deine Daten sichern
8. **Automatische Sicherung** deiner Jarvis-Daten 1× täglich nach `%APPDATA%\Habibi Jarvis\Sicherungen` (die letzten 7 Tage);
   Wiederherstellen per Knopf im Systemcheck. Schlüssel bleiben verschlüsselt
9. **Sicherung des Programmcodes** – deine Entscheidung (siehe unten)

### D – Aufräumen im Inneren (für dich unsichtbar)
10. `main.ts` in übersichtliche Teile zerlegen (Schlüssel, Google, Dateien, Chat-Steuerung …) – Verhalten bleibt gleich, alle Tests müssen grün bleiben
11. Tests räumen ihre Testordner selbst auf
12. Ein Befehl „Prüfen + Bauen + Installieren“, der nur baut, wenn alle Tests bestehen, und nur die letzten 3 Installer behält

### E – Gemeinsam prüfen (ca. 10 Minuten mit dir)
13. Gesprächsmodus mit echtem Lautsprecher: unterbricht sich Jarvis selbst? Ist Dazwischenreden zu schwer? → Empfindlichkeit einstellen
14. Alle Texte in der App auf Deutsch prüfen (keine englischen Begriffe, wo es sich vermeiden lässt)

## Deine Entscheidungen
- **Code-Sicherung (Schritt 9):**
  a) eigenes **privates** GitHub-Projekt (kostenlos, braucht dein GitHub-Konto; nur du siehst es) – empfohlen
  b) wöchentliche Sicherungsdatei in deinem OneDrive-Ordner (einfach, ohne GitHub)
  c) keine Sicherung
- **Alter doppelter Code** in der Projektwurzel (`src\main`, `src\renderer`, `src\shared` von Version 0.1.0): unverändert lassen (Vorschlag) oder später mit deiner Zustimmung entfernen

## Was NICHT in Phase 2 kommt
Datei hochladen/bearbeiten, mehrere E-Mail-Konten, Fingersteuerung, Programme öffnen, Avatar, Lernmodul → ab Phase 3 laut Masterplan.
Google verbinden geht jederzeit nebenbei (das ist Einrichtung, kein Programmieren).

## Ergebnis
Version 0.23.x · alle Tests grün (neue Tests für Absturzschutz, Kontingent, Sicherung) · in der echten App geprüft · `PHASES.md` aktualisiert.
