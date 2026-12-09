# Reparatur Bildrate und Kopfzeile – Version 0.30.2 (26.11.2026)
Freigabe des Inhabers nach dem QA-Test 0.30.1. Zwischenstand davor: Git `3d504e9`. Nichts installiert (außer Jarvis selbst), keine Pakete.
Messungen mit Kopien der Benutzerdaten, ohne Bildschirmfotos; Bildrate von außen über die Grafikschnittstelle gezählt (5 s je Wert).

## 1. Bildrate
**Ursache vorher:** „nächstes Bild nach X ms“ landet immer am nächsten Takt des 144-Hz-Bildschirms (alle 6,94 ms) → 72 bzw. 36 statt 60/30.
**Lösung:** `src/renderer/lib/framePacer.ts` – Soll-Zeitpunkte werden aufsummiert (0 · 16,67 · 33,33 … ms); gezeichnet wird an dem Bildschirm-Takt,
der dem Soll am nächsten liegt (abwechselnd 2 und 3 Takte → im Mittel 60; 4 und 5 → 30). Zwischen zwei Bildern meldet sich die Seite nicht bei jedem
Takt an (Zeitgeber), das spart Rechenzeit. Globus: nur der Takt wurde ersetzt; jede Bewegung wird wie in 0.30.1 mit der vergangenen Zeit hochgerechnet
→ gleiche Drehgeschwindigkeit, gleiches Aussehen.

| Ansicht / Zustand | 0.30.1 | **0.30.2** (installiert) | Abstand zwischen Bildern 0.30.2 |
|---|---|---|---|
| Kern Ruhe | 31,6 | **30,0 / 30,2** | 29–40 ms (Mittel 31,6) |
| Kern aktiv (Zuhören / Verarbeiten) | 71,8 | **60,2 / 60,0** | 14–24 ms (Mittel 15,6) |
| Globus Ruhe | 35,8 | **30,0 / 30,0** | 29–40 ms |
| Globus beim Sprechen | 71,7 (bis 98 gemessen) | **54,7–56** | 15 ms, **eine** Lücke 230–300 ms |
| Kern beim Sprechen | bis 100 | **59,4** | eine Lücke 81 ms |

**Lücke beim Sprechbeginn – Ursache untersucht:** tritt ca. 0,5 s nach Sprechbeginn auf, die Oberfläche ist dabei **nicht** beschäftigt (keine „langen Aufgaben“).
Dieselbe Lücke gibt es in **0.30.1** (164 ms Globus, 88 ms Kern) → nicht durch diese Änderung entstanden; vermutlich Start der Tonausgabe. Ohne diese Lücke: 58–60 Bilder/s.

**Prozessor in Ruhe** (30 s, gleiche Bedingungen, je 2 Läufe, % eines Kerns):
alt 0.30.1 Kern 25,6 / 25,5 · Globus 23,0 / 22,3 — neu 0.30.2 Kern 26,9 / 27,1 · Globus 20,2 / 22,5 → **praktisch gleich** (keine zusätzliche Last).
In aktiven Zuständen zeichnet 0.30.2 weniger Bilder (60 statt 72–100) → weniger Grafikarbeit; Prozessor aktiv nicht gesondert gemessen.

**Automatische Tests** (`tests/framePacer.test.ts`, 7): 60/120/144/165-Hz-Bildschirme halten 30 und 60, Abstände nur 2/3 bzw. 4/5 Takte,
ungenauer Zeitgeber (bis 3 ms) noch ~60, nach langer Pause kein Nachholen.

## 2. Kopfzeile
**Ursache:** Name mit Untertitel 485 px + Uhr 213 px + Knöpfe 583 px = 1 281 px → passte schon ab ca. 1 320 px Fensterbreite nicht mehr
(darüber wurde der Name zusammengedrückt, unter ca. 1 110 px Querscrollen).
**Lösung (nur Darstellung):** Kopfzeile darf umbrechen · bis 1 320 px: Untertitel „Persönlicher KI-Assistent“ ausgeblendet, Online/Offline-Knöpfe schmaler ·
bis 1 080 px: Einstellungen nur „⚙“ (Hinweis „Einstellungen“ beim Darüberfahren bleibt). Alle Knöpfe bleiben da und funktionieren gleich.

| Fensterinhalt | Querscrollen | Kopfzeile | alle Knöpfe klickbar | mit „HEY JARVIS“-Anzeige |
|---|---|---|---|---|
| 1586×964 | nein | 1 Zeile (59 px) | ✅ | 1 Zeile |
| 1266×764 | nein | 1 Zeile (55 px) | ✅ | 2 Zeilen (95 px), kein Querscrollen |
| 1186×724 | nein | 1 Zeile | ✅ | 2 Zeilen |
| 1096×684 | nein | 1 Zeile | ✅ | 2 Zeilen |
| 1036×664 | nein | 1 Zeile | ✅ | 2 Zeilen |
| 986×624 (kleinstes Fenster) | nein | 1 Zeile | ✅ | 2 Zeilen |
Knöpfe überall mindestens 22 px hoch; Panele ohne Überlappung. Schmaler als 1 000 px lässt sich das Fenster nicht machen.

## 3. Tests, Build, Installation
Typprüfung ✅ · **497 Tests bestanden**, 1 übersprungen · installiert **0.30.2.0** · Installer 119,4 MB, SHA-256 545135F9EEE6EAD8B10B3552A73F6AC3C7B8D7E98D90729240839D48D00266DE.
Hinweis: Das Release-Skript entfernt wie bei jeder Version den ältesten Installer (diesmal `Habibi-Jarvis-Setup-0.29.1-arm64.exe`; die letzten 3 bleiben).

## Mögliche Probleme / offen
- Lücke beim Sprechbeginn (schon in 0.30.1) – eigene Untersuchung, falls sie stört.
- Mit eingeschaltetem „Hey Jarvis“ wird die Kopfzeile unter ca. 1 330 px zweizeilig (40 px weniger Platz für die Mitte).
- Wie die schmalere Kopfzeile **aussieht**: visueller Test des Inhabers. Freier RAM während der Messungen nur 0,7–2,1 GB.
