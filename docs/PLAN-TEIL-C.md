# Teil C – Steuerung mit dem Finger: Plan (zur Freigabe)

Stand 25.11.2026 · baut auf `docs/ANALYSE-Handgesten.md` (23.11.) und Teil B (Windows-Helfer) auf · gehört zu Phase 9 (Kamera & Handgesten)

## Geprüfte Fakten (heute)
| Punkt | Ergebnis |
|---|---|
| Kamera | Frontkamera **Qualcomm Spectra 695** funktioniert. „EShare Virtual Camera“ hat den Status **Fehler** → wird in der Auswahl ausgeblendet |
| Handerkennung | Google **MediaPipe** `@mediapipe/tasks-vision`, Version **1.2.3** (vom 11.11.2026), Lizenz **Apache-2.0** (frei nutzbar, kostenlos) |
| Größe | Paket 31 MB (gebraucht wird nur ein Teil: die Rechen-Dateien für den Browser); Gesten-Modell `gesture_recognizer.task` **8,0 MB** |
| Läuft | komplett **auf dem Laptop** (im Jarvis-Fenster, ARM64-tauglich). **Kein Kamerabild verlässt den Laptop.** Nach dem Download auch ohne Internet |
| Echte Windows-Maus | geht **ohne weiteres Paket** über den Windows-Helfer aus Teil B (Windows-Funktionen `SetCursorPos` und Mausklick aus `user32.dll`). Das früher geplante Zusatzpaket „koffi“ ist **nicht mehr nötig** |
| Referenz jarvis-cv | keine Lizenz → **kein Code übernommen**, nur Ideen |

## Was Sie danach können
| Geste (vor der Kamera) | Wirkung |
|---|---|
| ☝ **Zeigefinger** ausgestreckt bewegen | Mauszeiger folgt der Fingerspitze |
| 🤏 **Daumen + Zeigefinger** kurz zusammen (Pinch) | **Klick** (linke Maustaste) |
| 🤏 Pinch **halten** und bewegen | **Ziehen** (z. B. Fenster verschieben, Text markieren) |
| ✌ **Zwei Finger** (Victory) hoch/runter | **Scrollen** |
| ✋ **Offene Hand** 1 Sekunde still halten | **Pause** (Zeiger bleibt stehen); noch einmal = weiter |
| **Notaus** | Hand 2 s aus dem Bild · Taste **Esc** · Knopf „Handsteuerung aus“ · Sprachbefehl „Handsteuerung aus“ |

Einschalten: Knopf ✋ in Jarvis oder „**Jarvis, Handsteuerung an**“.

## Die Schritte
| # | Inhalt | Ihre Zustimmung |
|---|---|---|
| **C1** | **Download/Installation:** Paket `@mediapipe/tasks-vision@1.2.3` (npm) und Modell `gesture_recognizer.task` (8 MB, von Googles offiziellem Speicher). Beides kommt **in die Jarvis-App** (Installer wird ~20–25 MB größer). Kein anderes Programm wird installiert | **Ja – Download nötig** |
| **C2** | **Einstellungen „Handsteuerung“:** Ein/Aus (Standard **AUS**), Kamera auswählen (EShare ausgeblendet), Steuerhand links/rechts, Geschwindigkeit, Klick-Empfindlichkeit, kleines Vorschaubild an/aus | nein |
| **C3** | **Handerkennung in Jarvis:** Kamera nur bei eingeschalteter Handsteuerung; leuchtende Fingerpunkte; Anzeige **„● KAMERA AKTIV“**; erst nur **innerhalb von Jarvis** (Globus drehen, Knöpfe) – zum Üben | nein |
| **C4** | **Echte Windows-Maus:** Zeiger, Klick, Ziehen, Scrollen über den Windows-Helfer; Glättung gegen Zittern, Totzone, Sperre gegen Doppelklicks (Pinch muss ~0,15 s stabil sein, danach 0,4 s Pause) | nein |
| **C5** | **Sicherheit & Anzeige:** kleines Fenster oben rechts **„✋ Handsteuerung aktiv – Esc = aus“** (immer sichtbar, auch über anderen Programmen); **kein Klick** in Fenster mit Passwort/Anmelden/Bank/Überweisung (wie Teil B) – Zeiger bewegt sich, Klick wird verweigert; Windows-Sicherheitsabfragen (UAC) kann Jarvis ohnehin nicht klicken | nein |
| **C6** | **Leistung:** Erkennung drosselt sich automatisch (30 → 15 Bilder/s), wenn der Laptop ausgelastet ist (z. B. Ollama rechnet); Messung CPU/RAM im Systemcheck | nein |

## Datenschutz
Kamera **nur**, wenn Sie die Handsteuerung einschalten – sonst lehnt Jarvis den Kamerazugriff wie heute ab. Bilder werden **nur im Arbeitsspeicher** ausgewertet, **nie gespeichert, nie gesendet**. Die Kamera-LED leuchtet, solange sie läuft.

## Ehrliche Grenzen
- Weniger genau als eine Maus: gut für große Knöpfe, Fenster, Scrollen; mühsam für kleine Felder
- Braucht gutes Licht von vorne (Fenster hinter Ihnen stört)
- Mit laufendem Offline-Gehirn (Ollama) kann es ruckeln
- „Worauf zeige ich?“ versteht Jarvis dabei **nicht** inhaltlich – er steuert die Maus. (Erklären, was auf dem Bildschirm ist, wäre ein eigener späterer Schritt)

## Test
- Automatisch: Gesten-Logik mit aufgezeichneten Handpunkten (Pinch-Sperre, Glättung, Scroll, Pause, Notaus), Kamera-Freigabe nur bei EIN, Klicksperre für geschützte Fenster
- Echte App: Kamera startet/stoppt richtig, Erkennung läuft (Bilder/s, CPU, RAM gemessen)
- **Mit Ihnen (~10 Minuten):** Hand vor die Kamera – Zeiger bewegen, klicken, scrollen, Pause, Notaus. Das kann ich nicht allein testen (ich habe keine Hand vor Ihrer Kamera)

Ergebnis: Version **0.28.0**. Reihenfolge C1 → C2 → C3 → C4 → C5 → C6, nach jedem Schritt Tests; Installation nur bei Grün.
