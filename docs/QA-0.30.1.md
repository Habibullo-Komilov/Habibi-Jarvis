# Abschließender Qualitätstest – Version 0.30.1 (26.11.2026)
Installierte App, Kopien der Benutzerdaten, keine Bildschirmfotos. Nichts geändert, nichts installiert, nichts gelöscht.

| # | Prüfung | Ergebnis | Messwerte |
|---|---|---|---|
| 1 | 3D-Kern nach Neustart Standard | ✅ | Start A (Daten wie aus 0.30.0, Globus eingestellt) → **Kern**, Protokoll „3D-Kern als Standard eingestellt (einmalig)“ |
| 2 | Auswahl dauerhaft gespeichert | ✅ | A: Knopf → Globus → **Neustart B: Globus** · B: Knopf → Kern → **Neustart C: Kern**; Umstellung nur einmal (`coreViewMigrated=true`) |
| 3 | Bildrate Ruhe 30 / Aktivität 60 | 🟡 | gezählt über die Grafikschnittstelle (5 s): Kern Ruhe **31,6** · Kern aktiv **71,8** · Globus Ruhe **35,8** · Globus beim Sprechen **71,7** Bilder/s |
| 4 | CPU-Senkung reproduzierbar | ✅ (relativ) / 🟡 (absolut) | **Direktvergleich gleiche Bedingungen, Globus:** alte Effekte **57,6 / 65,5 %** eines Kerns · neu **27,2 / 26,1 %** → ca. **55–60 % weniger**. Einzelmessungen heute schwanken (Kern 27–38 %, Globus 20–28 %); Laptop hatte nur **0,6 GB RAM frei** |
| 5 | Seitenpanele bei Fenstergrößen | ✅ Panele · 🟡 Kopfzeile | 1586×964 und 1266×764: 8 Panele, 0 Überlappungen, kein Querscrollen, kein Weichzeichner, Knöpfe/Panele klickbar, Linien hinter dem Inhalt. **1010×664 / 986×614:** Panele ok, aber **Querscrollen 100 px** |
| 6 | Alle Tests | ✅ | **490 bestanden**, 1 übersprungen (40 Dateien) |
| 7 | Build und Installation | ✅ | installiert **0.30.1.0**; Installer 125 226 658 Bytes, SHA-256 7847B2A6…; Paket enthält index.html, hand.html, MediaPipe (Modell + wasm); Git-Stand `38ea562`, Tag `habibi-desktop-v0.30.1` |

## Gefundene Abweichungen – Ursache (noch NICHT repariert, wartet auf Entscheidung)
**A) Bildrate 36/72 statt 30/60.** Der Bildschirm läuft mit 144 Hz (ein Bild alle 6,94 ms). Jarvis meldet das nächste Bild per Zeitgeber kurz vor dem Ziel an;
das Bild kommt dann am nächsten Bildschirm-Takt. Auf diesem Raster gibt es nur 72 (jeder 2. Takt), 48 oder 36 (jeder 4. Takt) – genau 60/30 nicht.
*Lösungsidee:* Soll-Zeitpunkte aufsummieren (abwechselnd 2 und 3 Takte → im Mittel 60; 4 und 5 → 30). Betrifft HoloCore.tsx **und Globe.tsx** → Globus nur mit Ihrer Zustimmung.
Auswirkung heute: etwas mehr Rechenzeit als geplant, aber weit unter den früheren 144 Bildern/s.

**B) Querscrollen bei Fensterbreite unter ca. 1 110 Pixeln.** Nicht die Panele, sondern die **Kopfzeile**: Knöpfe „✋ Hand“ (64 px), „🌍/✦“ (59 px, seit 0.29.1),
Online/Offline-Schalter (296 px), „⚙ Einstellungen“ (128 px) + Name + Uhr passen nicht mehr → 100 px zu breit.
*Lösungsidee:* bei schmalem Fenster Kopfzeile umbrechen lassen oder Knöpfe nur als Symbol zeigen (nur CSS, Globus unberührt).

## Nicht prüfbar ohne Sie
Wie die Panele ohne Weichzeichner und die Linien hinter dem Inhalt **aussehen** (visueller Test des Inhabers).
