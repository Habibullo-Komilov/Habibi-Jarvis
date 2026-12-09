# Bestandsaufnahme HABIBI JARVIS – Phase 1 (24.11.2026)

Geprüft: Projektstruktur, Git, package.json, Quellcode (`habibi-desktop/src`, ~11 000 Zeilen in 49 Dateien), 26 Testdateien,
installierte Hilfsprogramme, Protokoll (`%APPDATA%\Habibi Jarvis\jarvis.log`), Speicherplatz.
Legende: ✅ in der echten App getestet · 🟡 nur mit automatischen Tests/Simulation geprüft oder nur teilweise · ⬜ fehlt.

> Hinweis zum Plan: Dort steht „letzter Stand 0.1.0 mit 29 Tests“ – das ist veraltet. Aktuell: **Version 0.21.1, 307 Tests bestanden**.
> Und: Der Plan nennt eine **Claude-Anbindung** – die wurde am 24.11. auf deinen Wunsch **entfernt** (kostenpflichtig). Bitte entscheiden, ob sie zurück soll.

## 1–4. Funktionen

### KI-Gehirn
| Funktion | Stand |
|---|---|
| Gemini (Interactions API, Streaming), Ausweichmodelle 3.8 → 3.7 → 3.5 | ✅ – aber kostenloses Kontingent nur **20 Anfragen/Tag** (Hauptmodell), oft „überlastet“ |
| Groq (schnell, ~1000/Tag) + Internet-Recherche (`groq/compound-mini`) | 🟡 Code fertig, **noch nie mit gültigem Schlüssel getestet** |
| Ollama offline (qwen3.5:4b, kann auch Bilder) | ✅ – langsam (30–100 s), weil wenig freier RAM |
| OpenAI-kompatibel | 🟡 vorhanden, nicht genutzt (im Feld liegt derzeit der Gemini-Schlüssel) |
| Claude | ⬜ entfernt (dein Wunsch vom 24.11.) |
| AUTO/ONLINE/OFFLINE, automatisches Ausweichen, 40-s-Zeitlimit | ✅ |
| Gedächtnis (Präferenzen, Projekte, „merk dir …“), einsehbar/löschbar | ⬜ nur Gesprächsverlauf |

### Sprache
| Funktion | Stand |
|---|---|
| Spracherkennung offline (whisper.cpp, ARM64) | ✅ |
| Stimme Piper (Thorsten DE, Alan EN) + Windows-Stimmen als Ersatz | ✅ |
| „Hey Jarvis“ (openWakeWord) + Doppelklatschen | ✅ |
| Gesprächsmodus (ohne Knopf, Pause-Erkennung, Dazwischenreden, „Danke Jarvis“) | 🟡 mit eingespielten Sätzen getestet; echtes Lautsprecher-Echo nicht |
| Erkennung „Windows-Mikrofon stummgeschaltet“ | ✅ |
| Tadschikisch/Persisch/Russisch | 🟡 Erkennung ja; Stimme nur über Windows-Stimmen, kein automatischer Sprachwechsel |

### Oberfläche
| Funktion | Stand |
|---|---|
| HUD mit 3D-Globus, Panels links (Wetter, Termine, Listen, Pakete, Nachrichten, Wort des Tages, Erinnerungen, Fristen, Suchergebnisse, System) | ✅ |
| Panels ein-/ausblendbar, rechter Bereich mit Dateimanager/Programmsteuerung | ⬜ |
| Avatar mit Gesicht und Mundbewegung | ⬜ |
| Tray, Autostart, Startmenü, Desktop-Verknüpfung, Installer ARM64 | ✅ |

### Kamera / Vision / Gesten
| Funktion | Stand |
|---|---|
| Kamera nach Klick, Foto → Gemini bzw. offline qwen3.5 | ✅ (Gemini wegen Kontingent selten erreichbar) |
| Kamera „auf Zuruf“ ohne Knopf | ⬜ |
| Hand-/Fingersteuerung (MediaPipe) | ⬜ – braucht Download (~10 MB) → Zustimmung nötig |
| Gesichtserkennung | ⬜ (nur mit Zustimmung geplant) |

### Dateien
| Funktion | Stand |
|---|---|
| Dateien per Sprache suchen (Windows-Suche), öffnen, Ordner zeigen | ✅ |
| Brief/PDF/Foto erklären („📄 Brief“, „Erklären“) | ✅ TXT; 🟡 PDF/Foto (über Gemini, Kontingent) |
| **Datei in den Chat hochladen / anhängen** (beliebige Datei, Jarvis schaut sie an) | ⬜ – nur über „📄 Brief“ für Briefe |
| **Dateien bearbeiten / Dokumente erstellen** (Word, Excel …) | ⬜ |
| Freigegebene Ordner, lokaler Index, RAG | ⬜ |

### Kalender, Aufgaben, Erinnerungen
| Funktion | Stand |
|---|---|
| Erinnerungen per Sprache, wiederkehrend (Medikamente, Wasser), Fristen | ✅ |
| Aufgaben- und Einkaufsliste | ✅ |
| Kalender lesen per iCal-Adresse | 🟡 mit öffentlichem Kalender getestet; deiner nicht verbunden |
| Google Kalender eintragen | 🟡 Code fertig, **Google-Konto nie verbunden** |
| Morgen-Briefing / Abend-Zusammenfassung | ✅ (ohne Kalender/Mail, weil nicht verbunden) |

### E-Mail und Computersteuerung
| Funktion | Stand |
|---|---|
| Gmail lesen, vorlesen, Antworten diktieren, Entwurf/Senden nur per Klick | 🟡 Code fertig, **Google-Konto nie verbunden** |
| Fristen und Sendungsnummern aus Mails | 🟡 mit Beispiel-Mails getestet, echtes Gmail nie |
| **Mehrere E-Mail-Konten**, Outlook | ⬜ – derzeit genau ein Gmail-Konto |
| Programme öffnen, Fenster wechseln, Texte schreiben | ⬜ |
| Webseiten öffnen | 🟡 nur feste Seiten (Pakete, Nachrichten) |

### Weiteres
Wetter, Tagesschau, „Heute in der Geschichte“, Wort des Tages, Pakete (Nummer → offizielle Seite) ✅ ·
Education/Business/Wissenschaft/Developer ⬜ · Handy-App 0.1.0 (Expo, Code fertig, **nie gebaut/installiert**) 🟡 ·
Berechtigungsverwaltung/zentrales Aktionsprotokoll ⬜ (es gibt nur `jarvis.log`).

## 5. Fehler und Probleme (nach Dringlichkeit)
1. **Neuer Groq-Schlüssel kommt nicht an.** Mehrfach „gespeichert“ gemeldet, aber `secrets.json` seit 13:29 unverändert und kein Protokolleintrag.
   In der installierten App (Testordner) funktioniert Speichern – Ursache in deinem Ablauf noch unklar → braucht Diagnose.
2. **Alle drei Schlüsselfelder enthielten denselben (Gemini-)Schlüssel `…4chA`** → Groq „ungültig“; OpenAI-Feld ebenfalls falsch belegt.
3. **Gemini-Kontingent 20 Anfragen/Tag** → danach langsames Offline-Modell; heute 40+ Ausweichvorgänge.
4. **Nur 3,4 GB frei auf C:.** 6,0 GB alte Installer/ZIPs in `habibi-desktop\release` (21 + 24 Dateien), 0,7 GB alte Testinstallationen
   (`installed`, `installed-0.2.0`). Löschen nur mit deiner Zustimmung.
5. **Wenig freier Arbeitsspeicher** (oft 1–3 GB von 15,6) → Ollama lagert aus.
6. Google-Konto-Verbindung nie abgeschlossen (Zugangsdaten nicht in Jarvis gespeichert).
7. Alter Code der Version 0.1.0 liegt zusätzlich in der Projektwurzel (`src\main`, `src\renderer`, `src\shared`) → Verwechslungsgefahr (nicht löschen ohne Zustimmung).
8. Tests hinterlassen leere Testordner in `%TEMP%` (931 Stück, 0 GB) – aufräumen im Test ergänzen.
9. Git: Zweig `habibi/laptop-config` nicht in `main` übernommen; ungespeicherte Änderungen an `.gitignore`, `README.md`, Ordner `release/`.
10. `PROJECT_STATUS.md` ist sehr lang und Kopfzeile teils veraltet.

## 6. Technologien
Electron 45 · React 19 · TypeScript 7 · Vite 8 · Vitest 5 · Three.js 0.187 (+ d3-geo, world-atlas) · electron-builder 26 (NSIS, ARM64) ·
Gemini Interactions API · Groq (OpenAI-kompatibel) · Ollama (qwen3.5:4b) · whisper.cpp (ARM64) · Piper (Python-venv) ·
openWakeWord (ONNX) · Windows-DPAPI (`safeStorage`) · Windows-Suche (ADODB) · Open-Meteo · tagesschau.de-RSS · Wikipedia · Google OAuth (PKCE).
Keine Laufzeit-Abhängigkeiten im Paket (alles gebündelt).

## 7. Wichtige Dateien und Ordner
- `habibi-desktop/src/main/main.ts` – Hauptprozess (KI-Routing, IPC, Dienste) · `providers/` – KI-Anbieter
- `src/main/{whisper,piper,wakeword,weather,calendar,google,news,reminders,lists,parcels,deadlines,docsearch,secrets,store,safeWrite}.ts`
- `src/renderer/App.tsx` – Oberfläche/Gespräch · `components/{Hud,SettingsPanel,ActionCard,CameraPanel,Globe}.tsx` · `lib/{tts,recorder,clap,conversation}.ts`
- `src/shared/` – gemeinsame Logik (Erkennung von Befehlen, Typen)
- `tests/` – 26 Testdateien · `PROJECT_STATUS.md`, `PLAN.md`, `docs/` – Dokumentation
- Daten: `%APPDATA%\Habibi Jarvis` · Hilfsprogramme: `%LOCALAPPDATA%\HabibiJarvis\{piper,whisper,wakeword}` · App: `%LOCALAPPDATA%\Programs\Habibi Jarvis`

## 8. Windows ARM64
Geeignet: Electron-ARM64-Build, whisper.cpp ARM64 nativ, Piper-venv ARM64, Ollama läuft. Einschränkung: wenig RAM für lokale KI.

## 9. Tests
26 Dateien, **307 bestanden**, 1 übersprungen (echte whisper-Erkennung, nur mit Testaufnahme). Dazu wiederholbare Tests der echten App
(Testmodus `JARVIS_SMOKE`). Nicht abgedeckt: echte Google-Konten, echtes Lautsprecher-Echo, Groq mit gültigem Schlüssel.

## 10. Zuerst zu lösen
1. Schlüssel-Speichern-Problem (Groq) aufklären → schnelle Antworten + Recherche
2. Speicherplatz freigeben (alte Builds) – mit Zustimmung
3. Google-Konto verbinden (Gmail, Kalender) – sonst bleiben E-Mail-/Kalender-Funktionen ungetestet
4. Git aufräumen (Zweig sichern), Dokumentation straffen
