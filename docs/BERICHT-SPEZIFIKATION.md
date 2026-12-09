# Bericht: HABIBI JARVIS im Vergleich zur „Master Project Specification“

Stand 25.11.2026 · App-Version **0.23.1** · 326 automatische Tests bestanden · **Nur geprüft, nichts verändert.**
Legende: ✅ funktioniert (in der echten App getestet) · 🟡 teilweise / nur mit Tests geprüft · ⬜ fehlt

---

## 1. Projektstruktur (tatsächlich)

```
HABIBI JARVIS\                 ← Projektwurzel = Kopie von „OpenJarvis“ (fremdes Projekt, wird NICHT verändert)
├─ habibi-desktop\             ← DEINE Windows-App (hier wird gearbeitet)
│  ├─ src\main\                ← Hintergrund-Teil: KI, Sprache, Dateien, Erinnerungen … (25 Dateien)
│  │   └─ providers\           ← KI-Anbieter: Groq, Gemini, Ollama, OpenAI-kompatibel
│  ├─ src\renderer\            ← Oberfläche: App.tsx, Hud, Globus, Einstellungen, Kamera
│  ├─ src\shared\              ← gemeinsame Regeln (Befehle erkennen, Listen, Pakete …)
│  ├─ tests\                   ← 28 Testdateien
│  ├─ scripts\release.ps1      ← Prüfen → Bauen → Installieren
│  └─ docs\, PHASES.md, MASTERPLAN.md, PROJECT_STATUS.md
├─ habibi-mobile\              ← Handy-App (Expo/React Native), Version 0.1.0, nie gebaut
└─ src\, frontend\, rust\ …    ← OpenJarvis bzw. alter Code 0.1.0 (nicht anfassen)
```
Größte Dateien: `main.ts` 1532 Zeilen (zu groß), `App.tsx` 1015, `SettingsPanel.tsx` 906, `Hud.tsx` 620.

## 2. Programmiersprachen
TypeScript (fast alles) · etwas PowerShell (Windows-Suche, Bauskript) · Python nur für die Piper-Stimme (fertiges Programm).

## 3. Frameworks und Bausteine
Electron 45 (Desktop-App, ARM64) · React 19 (Oberfläche) · Vite (Bauen) · Vitest (Tests) · Three.js (3D-Globus) ·
electron-builder (Installer) · KI: Groq, Gemini, Ollama (qwen3.5:4b) · Sprache: whisper.cpp (Erkennung), Piper (Stimme),
openWakeWord („Hey Jarvis“) · Windows-Tresor DPAPI für Schlüssel · Handy: Expo/React Native.

## 4.–6. Vergleich mit der Spezifikation

### Abschnitt 3 – Oberfläche
| Wunsch | Stand |
|---|---|
| Dunkel, futuristisch, 3D-Globus, Animationen | ✅ HUD mit Globus, 3 Farbthemen |
| Sprachvisualisierung | 🟡 einfache Anzeige (Zuhören/Spricht), keine Wellenform |
| Zentrale Gesprächsoberfläche, nicht überladen | 🟡 Gespräch in der Mitte, **aber links bis zu 10 Kacheln** (Wetter, Termine, Listen, Pakete, Nachrichten, Wort, Erinnerungen, Fristen, Suche, System) |
| Keine Einkaufsliste auf der Startseite | ⬜ **Liste wird heute auf der Startseite gezeigt** |
| Panels ein-/ausblendbar | ⬜ |

### Abschnitt 4 – KI-System
| Wunsch | Stand |
|---|---|
| Online-KI (Groq Hauptgehirn, Gemini Ersatz) | ✅ Groq ~0,2 s |
| Offline-KI (Ollama) | ✅ – langsam (30–100 s) bei wenig freiem RAM |
| Umschalten AUTO/ONLINE/OFFLINE, Ausweichen bei Ausfall | ✅ seit 0.23.1 startet Jarvis Ollama selbst |
| Sichere Schlüssel-Verwaltung | ✅ verschlüsselt (DPAPI), nie im Code |
| Streaming-Antworten | ✅ |
| Internet-Recherche | ✅ über Groq |
| Gesprächsgedächtnis (Verlauf) | ✅ letzte Nachrichten als Kontext |
| Langzeit-Gedächtnis (Präferenzen, „merk dir …“) | ⬜ |
| Mehrsprachigkeit | 🟡 Deutsch gut; Russisch/Persisch/Tadschikisch nur teilweise |
| Absturzsicher bei Verbindungsfehlern | ✅ seit 0.23.0 (Absturzschutz, Protokoll) |

### Abschnitt 5 – Sprachsystem
| Wunsch | Stand |
|---|---|
| Piper Thorsten ruhig / normal | ✅ über „Sprechtempo“ (1,0 normal / 1,15 ruhig) – nicht als zwei getrennte Stimmen in der Liste |
| Piper Alan (Englisch) | ✅ |
| Windows-Stimmen als Alternative | ✅ |
| Stimme in den Einstellungen wählbar | ✅ |
| Lautstärke-Regler | ⬜ |
| Streaming-Sprachausgabe (spricht Satz für Satz, während die Antwort noch kommt) | ✅ |
| Unterbrechbar (Esc, Dazwischenreden) | ✅ / 🟡 Dazwischenreden mit echtem Lautsprecher-Echo nicht geprüft |
| Automatische Spracherkennung | ✅ whisper offline + Gemini; seit 0.23.1 mit automatischem Ersatz |
| Push-to-Talk | 🟡 Knopf und Strg+M (an/aus) – **kein echtes „Taste halten = sprechen“** |
| Aktivierungswort „JARVIS“ | ✅ „Hey Jarvis“ |
| Aktivierungswort „HABIBI“ | ⬜ braucht ein eigenes Erkennungsmodell (Training) |
| Fehlerbehandlung fehlende Stimme | ✅ fällt auf Windows-Stimme zurück |
| Mikrofon auswählen | ⬜ nimmt immer das Windows-Standardmikrofon |

### Abschnitt 6 – Action Engine
| Wunsch | Stand |
|---|---|
| Erinnerungen, Termine, E-Mails als Aktionskarten (erst nach Klick ausgeführt) | ✅ / 🟡 Termine & E-Mail brauchen das Google-Konto (nie verbunden) |
| Dateien suchen/öffnen | ✅ |
| Recherchieren, Nachrichten zusammenfassen | ✅ |
| **Programme öffnen, Computer steuern** | ⬜ |
| Infos aufs Handy senden | ⬜ |
| Zentrale Engine mit Planung → Berechtigung → Ausführung → **Ergebnisprüfung** → Protokoll | ⬜ – heute einzelne Funktionen ohne gemeinsame Engine; Ergebnisse werden nicht überall geprüft |
| Nachfragen bei sensiblen Aktionen | ✅ für E-Mail/Termin (Klick nötig) |

### Abschnitt 7 – Smartphone
Handy-App 0.1.0 (Expo) vorhanden, **nie gebaut oder installiert**, keine Verbindung PC ↔ Handy, keine Synchronisierung. ⬜

### Abschnitt 8 – Nachrichten
| Wunsch | Stand |
|---|---|
| Deutschland-Nachrichten (Tagesschau), vorlesen | ✅ |
| Themen KI, IT, Wissenschaft, Wirtschaft, International, Gesundheit/Pflege | 🟡 nur über freie Recherche, keine festen Themen-Quellen |
| Quellen angeben/prüfen, tägliche Zusammenfassung | 🟡 Morgen-Briefing ja; Quellen-Anzeige uneinheitlich |
| Aufs Handy senden | ⬜ |

### Abschnitt 9 – Kamera und Handgesten
| Wunsch | Stand |
|---|---|
| Laptop-Webcam in Jarvis, nur nach Aktivierung | ✅ (Foto → KI erklärt) |
| Webcam auswählen | ⬜ (die fehlerhafte „EShare Virtual Camera“ ist mit im System) |
| Hand-/Fingererkennung, Mauszeiger, Pinch = Klick, Scrollen, Pause | ⬜ – Analyse fertig (`docs/ANALYSE-Handgesten.md`) |
| **Referenz jarvis-cv.vercel.app** | geprüft: nutzt MediaPipe im Browser, steuert **nur die eigene Webseite, nicht die echte Windows-Maus**. Quellcode auf GitHub hat **keine Lizenz** → Code darf **nicht übernommen** werden, nur die Idee. Laut Beschreibung mit KI erzeugt. |
| Empfehlung | Google MediaPipe `tasks-vision` (Lizenz Apache-2.0, läuft lokal und offline). Für die **echte Windows-Maus** braucht es zusätzlich einen kleinen Windows-Baustein – das ist eine Architektur-Entscheidung (Zustimmung nötig) |

### Abschnitt 10 – Einstellungen (A–H)
| Bereich | Stand |
|---|---|
| A KI (Anbieter, Modell, Schlüssel, Online/Offline) | ✅ |
| B Sprache (Stimme, Sprache, Tempo) | ✅ – Lautstärke ⬜ |
| C Mikrofon (Auswahl, Push-to-Talk, Aktivierungswort) | 🟡 nur Aktivierungswort + Empfindlichkeit |
| D Kamera (Auswahl, Gesten) | 🟡 nur Ein/Aus |
| E Smartphone | ⬜ |
| F Gedächtnis | ⬜ (nur „Anzahl Nachrichten im Kontext“) |
| G Design | 🟡 Farbthema; Hintergrund/Animationen ⬜ |
| H Datenschutz & Sicherheit | 🟡 Systemcheck, Datensicherung; Berechtigungsübersicht ⬜ |
| Dauerhaft gespeichert | ✅ (settings.json, tägliche Sicherung) |
| Übersicht | 🟡 alles in **einem** langen Fenster, nicht in klaren Bereichen |

### Abschnitt 11 – Gedächtnis
Unterscheidung Gespräch / wichtige Info / Erinnerung / Aufgabe / Termin / Aktion: **teilweise** – Erinnerungen, Aufgaben, Termine werden erkannt ✅;
„wichtige Infos dauerhaft merken“ und „Nutzer kontrolliert, was gespeichert wird“ ⬜.

## 7. Erkannte Fehler (aktuell)
1. **Spracherkennung stand auf Gemini** → bei leerem Kontingent ging Sprache nicht. *Behoben in 0.23.1 (automatischer Ersatz).*
2. **Ollama lief nach Neustart nicht** → „Offline-Gehirn nicht erreichbar“. *Behoben in 0.23.1 (startet selbst, getestet).*
3. Nach dem Aufwachen sofort „Keine Internetverbindung“. *Verbessert in 0.23.1 – noch nicht nach echtem Aufwachen geprüft.*
4. Google-Konto nie verbunden → Gmail, Kalender, E-Mail-Aktionen ungetestet.
5. Das OpenAI-Feld enthält den Gemini-Schlüssel; der Groq-Schlüssel wurde im Chat gezeigt (neu anlegen).
6. GitHub-Sicherung schlägt fehl („Repository not found“) – richtige Adresse fehlt.
7. Gesprächsmodus mit echtem Lautsprecher-Echo nicht geprüft.

## 8. Performance – warum Jarvis „nach einem Neustart langsam“ wird
| Ursache | Wirkung | Belegt durch |
|---|---|---|
| **Wenig freier Arbeitsspeicher** (heute 1,3 GB frei von 15,6 GB; das Offline-Modell braucht ~3,6 GB) | Windows lagert aus → Offline-Antwort 30–100 s | Protokoll, Test heute: 31 s |
| **whisper wird bei jeder Spracheingabe neu geladen** | ein kurzer Satz braucht ~10 s, bis er erkannt ist | Test heute: 9,8 s für 37 Zeichen |
| Ollama nach dem Hochfahren nicht gestartet | erste Anfragen scheitern | Protokoll 06:22 (behoben) |
| Gemini-Tageskontingent | Wartezeiten, Ausweichen | behoben (wird übersprungen) |
| `main.ts` sehr groß | kein Tempo-Problem, aber Fehler schwer zu finden | Code |
| Doppelte Aufnahmen / doppelte KI-Anfragen | **nicht beobachtet** – gibt es Sperren; mit echten Geräten weiter beobachten | Code |

## 9. Technische Risiken
1. **RAM**: Offline-KI + Handerkennung + Electron gleichzeitig können den Laptop überlasten.
2. **Echte Mausteuerung** braucht einen nativen Windows-Baustein (ARM64) – mehr Risiko als die reine Web-Lösung.
3. **Handy-Verbindung** braucht einen sicheren Übertragungsweg (z. B. lokales WLAN mit Kopplungscode oder kostenloser Dienst) – Architektur-Entscheidung.
4. **„HABIBI“ als Aktivierungswort** braucht ein selbst trainiertes Modell – Aufwand und Fehlauslösungen.
5. Kostenlose Online-Kontingente können sich jederzeit ändern (Gemini schon passiert).
6. Kein Code darf aus jarvis-cv übernommen werden (keine Lizenz).
7. `main.ts`/`App.tsx` zu groß → jede Änderung kann Nebenwirkungen haben.

## 10. Empfohlene Reihenfolge und Entwicklungsplan

Die Phasen der neuen Spezifikation ersetzen die bisherigen 15 Phasen (bisherige Arbeit bleibt erhalten).

| Phase | Inhalt | Stand / konkrete Schritte |
|---|---|---|
| **1 Bestandsaufnahme** | dieser Bericht | ✅ |
| **2 Architektur & Fehleranalyse** | `main.ts` in klare Bausteine teilen: **AI Engine, Voice Engine, Settings Engine, Error Recovery** (Verhalten bleibt gleich, Tests sichern ab); Messung: Startzeit, Zeit bis zur ersten Antwort, RAM | ~1–2 Sitzungen |
| **3 Stabilisieren** | whisper **dauerhaft geladen** halten, damit die Spracherkennung deutlich schneller wird (heute ~10 s). Dafür braucht es `whisper-server.exe` aus demselben kostenlosen whisper.cpp-Paket. Bei Ihnen ist heute nur `whisper-cli.exe` installiert, also ist ein **Download nötig (Zustimmung)**. Wie viel schneller es wird, messe ich erst danach; Aufwach-Test; Gesprächsmodus mit echtem Lautsprecher prüfen; GitHub-Sicherung | |
| **4 Oberfläche** | Startseite aufräumen: nur Gespräch + Globus, Kacheln ein-/ausblendbar, **Einkaufsliste weg von der Startseite**; Sprach-Wellenform; **Einstellungen neu in Bereiche A–H** | |
| **5 KI & Sprache** | Stimmen-Liste: „Thorsten ruhig“, „Thorsten normal“, „Alan“, „Windows“; Lautstärke; **Mikrofon auswählen**; echtes Push-to-Talk (Taste halten); bessere Mehrsprachigkeit | |
| **6 Gedächtnis & Action Engine** | „Merk dir …“, Gedächtnis ansehen/löschen; **gemeinsame Action Engine** (verstehen → planen → Berechtigung → ausführen → **Ergebnis prüfen** → protokollieren); Programme öffnen | |
| **7 Smartphone** | Handy-App bauen, sichere Kopplung, „schick mir das aufs Handy“, Synchronisierung | Architektur-Entscheidung + Installation (Zustimmung) |
| **8 Nachrichten & Termine** | feste Themen-Quellen (KI, IT, Wissenschaft, Wirtschaft, International, Gesundheit/Pflege) mit Quellenangabe; Google-Konto verbinden; tägliche Zusammenfassung | |
| **9 Kamera & Gesten** | Webcam-Auswahl; MediaPipe (Download ~10 MB, Zustimmung); erst Gesten **in Jarvis**, danach echte Windows-Maus | |
| **10 Offline, Sicherheit, Endtests** | Berechtigungsübersicht, Gesamttest aller Funktionen, fertiger Installer | |

**Grundsatz:** Qualität vor Menge – jede Phase endet erst, wenn alles in der echten App getestet ist.
