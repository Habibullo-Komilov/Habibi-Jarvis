# Analyse (Phase A): Holografische Handgestensteuerung für HABIBI JARVIS

Stand 23.11.2026 · Nur Analyse – **keine bestehende Datei verändert, nichts installiert.**

---

## 1. Ausgangslage (geprüft)

| Punkt | Befund |
|---|---|
| Kamera | ✅ Frontkamera **Qualcomm Spectra 695** (Status OK). Zusätzlich „EShare Virtual Camera“ (Status *Fehler*) → in der Kameraauswahl ausblenden/markieren |
| App | Electron 45 (Chromium) + React 19 + Three.js, nativ **ARM64** |
| Globus | `Globe.tsx` dreht schon per Maus (Pointer-Events) → Gesten können dieselben Funktionen nutzen |
| Kamera-Sperre | `main.ts → hardenSession()` erlaubt heute **nur Mikrofon**, Kamera wird abgelehnt (gut so). Für Gesten muss diese Regel **gezielt** erweitert werden: Kamera nur, wenn du „Handsteuerung EIN“ geschaltet hast |
| Rechenlast | Snapdragon X (8 Kerne), RAM oft knapp (1–2 GB frei, mit Ollama). Handerkennung kostet ~100–200 MB RAM und CPU/GPU → mit Ollama gleichzeitig messen |

## 2. Technik: Google MediaPipe – passt das?

**Ja.** Paket `@mediapipe/tasks-vision` (Apache-2.0, Google):
- läuft **komplett lokal** im App-Fenster (WebAssembly + WebGL-Grafikbeschleunigung) – **keine Cloud, keine Kamerabilder verlassen den Laptop**
- funktioniert auf ARM64, weil es im Chromium von Electron läuft (keine nativen x64-Bausteine nötig)
- **Gesture Recognizer** liefert in einem Durchgang: bis zu **2 Hände**, **links/rechts**, **21 Landmarks** je Hand und fertige Gesten
  → der separate Hand Landmarker ist nicht nötig (spart Rechenzeit; er steckt im Gesture-Recognizer-Modell)
- Modell-Datei (~8 MB) und WASM-Dateien werden **mit der App ausgeliefert**, nicht aus dem Internet geladen → funktioniert offline

**Eingebaute Gesten von Google:** `Pointing_Up`, `Closed_Fist`, `Open_Palm`, `Victory`, `Thumb_Up`, `Thumb_Down`, `ILoveYou`, `None`.
**Nicht eingebaut** und deshalb aus den 21 Punkten berechnet: **Pinch** (Abstand Daumen- zu Zeigefingerspitze im Verhältnis zur Handgröße) und **Zwei-Hand-Zoom** (Abstand der beiden Handmitten).

## 3. Deine Gesten → Umsetzung

| Geste | Aktion | Schutz gegen Fehlauslösung |
|---|---|---|
| Pointing Up | Cursor bewegen | Glättung (One-Euro-Filter: ruhig im Stillstand, schnell bei Bewegung), Totzone gegen Zittern, Arbeitsbereich in der Bildmitte (Rand = Bildschirmrand) |
| Pinch | Klick | erst nach ~150 ms stabilem Pinch, **Hysterese** (Schließen < 0,25 / Öffnen > 0,40), Sperre 400 ms nach jedem Klick → keine Doppelklicks |
| Closed Fist | Greifen & Ziehen (z. B. Globus drehen) | Loslassen = Hand öffnen; Abbruch, wenn Hand verschwindet |
| Open Palm | Auswahl/Aktivieren | ~0,5 s halten (Fortschrittsring sichtbar) |
| Victory | Scrollmodus | Hand hoch/runter = scrollen, mit Geschwindigkeitsgrenze |
| 2 Hände auseinander / zusammen | Zoom in / out | erst ab Mindeständerung, geglättet |
| **Notaus** | beide Hände weg > 2 s **oder** Esc **oder** Kamera-Knopf | Steuerung pausiert sofort |

## 4. Maussteuerung – zwei Stufen (wichtige Entscheidung)

| | Stufe 1: **Jarvis-Cursor** (empfohlen zuerst) | Stufe 2: **Windows-Mauszeiger** |
|---|---|---|
| Wirkt in | nur im HABIBI-JARVIS-Fenster | im ganzen Windows |
| Technik | eigener holografischer Cursor, löst Klicks/Scrollen in der App aus | Windows-Funktion `SendInput`/`SetCursorPos` über das Paket **koffi** (laut Hersteller mit fertigen ARM64-Bausteinen – in Phase B zu prüfen) |
| Installation | nur `@mediapipe/tasks-vision` | zusätzlich `koffi` |
| Risiko | gering | höher: Gesten klicken in jedem Programm |
| Sicherheit | sensible Knöpfe gesperrt (siehe 6) | Windows blockiert Fremd-Klicks in Admin-/UAC-Dialogen ohnehin; zusätzlich Notaus und sichtbarer Modus-Hinweis |

Fremd-Pakete wie `robotjs` (muss mit Visual-Studio-Werkzeugen kompiliert werden) und `nut.js` (inzwischen kostenpflichtig) **empfehle ich nicht**.

## 5. Holografische Oberfläche

- Kamerabild **nicht** sichtbar (nur auf Wunsch klein als Vorschau); stattdessen **leuchtende Fingerpunkte + Verbindungslinien** als Overlay in Holo-Blau/Gold
- Holo-Cursor mit Ring, der sich beim Pinch schließt; Fortschrittsring beim Halten
- Globus: Faust = drehen, zwei Hände = zoomen, Open Palm = Stadt/Objekt auswählen; reagiert mit Puls/Glühen
- Anzeige oben: **„● KAMERA AKTIV“** in Rot, solange die Kamera läuft (zusätzlich leuchtet die Kamera-LED)

## 6. Datenschutz & Sicherheit

- Kamera **standardmäßig AUS**, nur du schaltest sie ein; jederzeit aus (Knopf, Esc, Tastenkürzel)
- Bilder werden **nur im Arbeitsspeicher** verarbeitet, **nie gespeichert, nie gesendet**
- Kamera aus, sobald die App minimiert wird (einstellbar)
- Kamera-Freigabe in Electron nur, solange Handsteuerung EIN ist – sonst wird sie wie heute abgelehnt
- **Sensible Aktionen** (Löschen, Schlüssel speichern/löschen, Verlauf löschen, Senden, Installieren) sind für Gesten **gesperrt** und brauchen weiterhin Maus/Tastatur + Bestätigung. Die vorhandenen Windows-Bestätigungsdialoge kann der Gesten-Cursor ohnehin nicht klicken

## 7. Einstellungen (neuer Reiter „Handsteuerung“)

Handsteuerung EIN/AUS · Steuerhand (links/rechts) · Gesten einzeln an/aus bzw. andere Aktion zuweisen · Empfindlichkeit (Erkennungs-Schwelle) · Cursor-Geschwindigkeit und Glättung · **Kalibrierung** (Hand in die 4 Ecken halten → Arbeitsbereich) · Kamera auswählen · Modus Jarvis-Cursor / Windows-Maus · Vorschaubild an/aus

## 8. Notwendige Schritte

| Phase | Inhalt | Braucht deine Zustimmung |
|---|---|---|
| **B** Kamera + Handerkennung | Kamera-Freigabe nur bei aktivierter Handsteuerung, MediaPipe einbinden (Modell lokal), Fingerpunkte-Overlay, Kamera-Anzeige, FPS-/CPU-Anzeige | **Installation `@mediapipe/tasks-vision`** (npm, kostenlos, ~20 MB inkl. Modell) |
| **C** Cursor + Gesten | Glättung, Pinch-Klick mit Sperre, Faust-Ziehen, Victory-Scroll, Zoom, Notaus; Stufe 1 Jarvis-Cursor | – (Stufe 2 Windows-Maus: Installation `koffi`) |
| **D** Holografische Oberfläche | Overlay, Holo-Cursor, Globus-Steuerung, Einstellungsreiter, Kalibrierung | – |
| **E** Test auf Windows ARM64 | automatische Tests (Gesten-Logik mit aufgezeichneten Landmark-Daten), Messung FPS/CPU/RAM mit und ohne Ollama, echter Kameratest durch dich | – |

Betroffene Dateien (erst in Phase B–D): neu `src/renderer/gestures/*` (Erkennung, Filter, Gesten-Logik), `src/renderer/components/HandOverlay.tsx`, `HandSettings`; geändert: `main.ts` (nur die Kamera-Freigabe), `Globe.tsx` (Dreh-/Zoom-Schnittstelle), `App.tsx`, `SettingsPanel.tsx`, `types.ts` (neue Einstellungen), `styles.css`.
**Nicht angefasst:** Online/Offline-Modus, Router, Ollama, OpenJarvis, MAUI.

## 9. Ehrliche Grenzen

- Handsteuerung ist weniger präzise als eine Maus – für große Knöpfe und den Globus super, für kleine Textfelder mühsam
- Gutes, gleichmäßiges Licht nötig; Gegenlicht (Fenster hinter dir) stört
- Auf CPU-Last achten: Ollama + Handerkennung gleichzeitig kann ruckeln → Erkennung drosselt sich dann automatisch (z. B. 15 statt 30 Bilder/s)
- „Iron-Man“-Hologramme in der Luft gibt es nicht – die Holografie ist auf dem Bildschirm
