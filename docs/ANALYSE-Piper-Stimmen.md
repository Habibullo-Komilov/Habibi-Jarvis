# Analyse: Piper-Stimmen für HABIBI JARVIS (Etappe 1, Schritt 2)

Stand 23.11.2026 · Nur Analyse – **nichts installiert, keine Modelle heruntergeladen, kein Code geändert.**
Quellen: github.com/rhasspy/piper, github.com/OHF-Voice/piper1-gpl (README, Releases, API_HTTP, libpiper), pypi.org (piper-tts 1.8.0, onnxruntime 1.32.0), huggingface.co/rhasspy/piper-voices (Ordner + MODEL_CARDs), rhasspy.github.io/piper-samples.
Was ich nicht direkt prüfen konnte, ist mit **(ungeprüft)** markiert.

---

## 1. Was ist Piper heute?

| Punkt | Befund |
|---|---|
| Projekt | Das alte `rhasspy/piper` (MIT) ist seit 06.10.2025 **archiviert**. Weiterentwicklung: **`OHF-Voice/piper1-gpl`**, aktuell **v1.8.0** (Sept. 2026) |
| Lizenz | **GPL-3.0** (neu). Stimmen haben eigene Lizenzen (siehe unten). Für deinen privaten Gebrauch unkritisch; bei einer späteren Weitergabe der App muss das beachtet werden |
| Pflege | Das Projekt sucht laut README **neue Betreuer** – läuft, aber kein großes Team |
| Kosten | keine – komplett offline, keine API-Gebühren |
| Arbeitsweise | spricht **Satz für Satz** (`piper_synthesize_next`) → passt genau zu unserem neuen Satz-für-Satz-Vorlesen. Optional noch feiner (Encoder/Decoder-Aufteilung) |

## 2. Läuft Piper auf deinem Windows 11 ARM64?

**Nicht direkt fertig – aber machbar.**

| Weg | Wie | Vorteil | Nachteil |
|---|---|---|---|
| **A: x64-Version unter Emulation** | fertige Windows-x64-Version (`piper-tts` gibt es nur als `win_amd64`), läuft über Windows-Prism-Emulation als kleiner Hilfsprozess | schnell ausprobierbar, keine Entwicklerwerkzeuge | etwas langsamer und mehr Strom als nativ; Geschwindigkeit muss gemessen werden |
| **B: nativ ARM64 selbst bauen** | `libpiper` mit CMake + Visual-Studio-Werkzeugen bauen; onnxruntime gibt es für ARM64 | schnellste Variante | braucht **Visual Studio Build Tools** (mehrere GB, deine Platte hat nur ~16 GB frei) und mehr Aufwand |
| **C: direkt in der App** | Piper-Stimmen (ONNX) über onnxruntime in Electron, Aussprache-Modul als WebAssembly | keine Zusatzprogramme, alles in Jarvis | Bausteine von Drittanbietern **(ungeprüft)**, meiste Entwicklungsarbeit |

**Empfehlung:** Erst **Weg A** zum Probehören und Messen (Verzögerung bis zum ersten Ton, CPU, RAM). Wenn Klang und Tempo überzeugen, später Weg B oder C.
RAM: Piper-Stimmen sind klein (Stufe „medium“ ≈ 15–20 Mio. Parameter, Thorsten medium = 63 MB Datei) – im Vergleich zu Ollama (3,1 GB) unbedeutend.

## 3. Stimmen – was es gibt

Qualitätsstufen laut Piper: `x_low`/`low` = 16 kHz (einfacher), `medium` = 22 kHz, **`high` = 22 kHz, größtes Modell, natürlichster Klang**.
⚠ Die Modellkarten nennen das **Geschlecht nicht** – Angaben unten stammen aus Datensatz/Name und müssen **probegehört** werden.

### Deutsch (`de_DE`)
| Stimme | Qualität | Lizenz | Einschätzung |
|---|---|---|---|
| **thorsten** | medium, **high** | **CC0 (frei)** | ⭐ **Beste Wahl.** Männlich (Thorsten-Voice-Projekt), klar, ruhig; „high“ klingt am natürlichsten. Nicht besonders tief |
| **thorsten_emotional** | medium | CC0 | gleiche Stimme mit **8 Gefühlslagen** (z. B. ruhig, freundlich, ernst) → interessant für „emotionaler sprechen“ |
| karlsson | low | siehe Datensatz | männlich (M-AILABS), aber nur 16 kHz – hörbar einfacher |
| pavoque | (ungeprüft) | (ungeprüft) | männlicher Sprecher laut Datensatz **(ungeprüft)** – probehören |
| eva_k, kerstin, ramona, mls | (ungeprüft) | (ungeprüft) | überwiegend Frauenstimmen bzw. gemischt – für Jarvis eher nicht |

### Englisch, britisch (`en_GB`) – für den echten „JARVIS-Stil“
Ein britischer Akzent ist nur **auf Englisch** möglich – deutsche Stimmen klingen immer deutsch.
| Stimme | Qualität | Lizenz | Einschätzung |
|---|---|---|---|
| **alan** | medium | siehe Datensatz | britischer Mann, ruhig – am nächsten am Butler-Stil |
| **northern_english_male** | medium | CC-BY-SA 4.0 | nordenglischer Mann, natürlicher Klang |
| vctk | (ungeprüft) | (ungeprüft) | viele britische Sprecher in einem Modell |

### Russisch (`ru_RU`)
| Stimme | Qualität | Lizenz | Einschätzung |
|---|---|---|---|
| **denis** | medium | **CC0** | männlicher Name, freie Lizenz → erste Wahl zum Probehören |
| dmitri, ruslan | (ungeprüft) | (ungeprüft) | männliche Namen – probehören |
| irina | medium | unbekannt | Frauenstimme |

### Persisch (`fa_IR`)
| Stimme | Qualität | Lizenz | Einschätzung |
|---|---|---|---|
| **amir** | medium | **CC0** | männlicher Name, freie Lizenz → erste Wahl |
| gyro | medium | siehe Datensatz | aus einem „Persian TTS Male“-Datensatz → männlich |
| reza_ibrahim, ganji, ganji_adabi, magnoliasis | (ungeprüft) | (ungeprüft) | probehören |

### Tadschikisch (`tg`)
**Gibt es bei Piper nicht.** Möglichkeiten:
1. Wie heute: **russische Stimme** liest tadschikischen Text (kyrillisch) – verständlich, aber mit russischer Aussprache.
2. **Experimentell:** Tadschikisch ist eng mit Persisch verwandt → tadschikisch-kyrillischen Text in persische Schrift umschreiben und mit **amir** sprechen. Könnte natürlicher klingen, muss aber getestet werden.

## 4. Wie nah kommt Piper an deinen Wunsch?

| Wunsch | Piper | Bemerkung |
|---|---|---|
| ruhig, höflich | ✅ | über Sprechtempo (`length_scale`) und Pausen steuerbar; Höflichkeit kommt vom Text (Systemprompt) |
| tief | ⚠ teilweise | Thorsten ist eine normale, keine besonders tiefe Stimme. Leichtes Absenken der Tonhöhe ist technisch möglich, klingt aber schnell künstlich |
| britischer Stil | ⚠ nur Englisch | alan / northern_english_male |
| möglichst menschlich | ⚠ gut, nicht perfekt | „high“-Modelle klingen deutlich besser als Windows-Stimmen, aber nicht ganz wie ein Mensch. Menschlicher wären große Modelle (XTTS, Chatterbox) – die sind auf deiner CPU zu langsam |
| geringe Verzögerung | ✅ voraussichtlich | kleine Modelle, Satz für Satz; echte Zahlen erst nach Messung |
| offline, kostenlos | ✅ | |
| ARM64 / 16 GB | ✅ mit Einschränkung | Weg A über Emulation; RAM-Bedarf gering |

## 5. Empfehlung

1. **Erst probehören (ohne Installation):** https://rhasspy.github.io/piper-samples/ – dort im Browser `de_DE thorsten (high)`, `thorsten_emotional`, `en_GB alan`, `ru_RU denis`, `fa_IR amir` anhören.
2. Danach – **nur mit deiner Zustimmung** – Piper (Weg A) und **höchstens 2–3 Stimmen** herunterladen (je ~60–110 MB):
   - Deutsch: `de_DE-thorsten-high` (Hauptstimme)
   - optional Persisch `fa_IR-amir-medium`, Russisch `ru_RU-denis-medium`
3. Messen auf deinem Laptop: Zeit bis zum ersten Ton, CPU-Last, RAM, Klang. Die Windows-Stimmen bleiben als Rückfall erhalten.
4. Einstellung in Jarvis: „Stimme: Windows / Piper“ – umschaltbar.

## 6. Installation und Messung auf dem Laptop (24.11.2026, mit Zustimmung)

- **Installiert (Weg A):** `piper-tts` 1.8.0 + onnxruntime 1.32.0 in einer eigenen Python-Umgebung (vorhandenes Python 3.13 x64 unter Windows-Emulation)
  Ort: `%LOCALAPPDATA%\HabibiJarvis\piper\venv` – außerhalb des Projekts, kann später auf eine SSD verschoben werden
- **Stimmen:** `%LOCALAPPDATA%\HabibiJarvis\piper\voices`
  - `de_DE-thorsten-high` (108,6 MB, CC0) · `en_GB-alan-medium` (60,3 MB)
  - erster Download brach ab (Verbindung getrennt) → mit `curl` fortgesetzt, Dateien vollständig und ladbar
- **Messung** (3 deutsche / 2 englische Sätze, „ruhig“ = 15 % langsameres Sprechtempo):

| Stimme | Laden | bis zum ersten Ton | Echtzeitfaktor* |
|---|---|---|---|
| thorsten-high, normal | 1,7 s | 2,9 s (erster Lauf) | 0,61 |
| thorsten-high, ruhig | – | 1,2 s | 0,46 |
| alan-medium, normal | 1,3 s | 0,3 s | 0,14 |
| alan-medium, ruhig | – | 0,2 s | 0,13 |

  \* < 1 = schneller als Echtzeit. Bei Satz-für-Satz-Ausgabe ist der nächste Satz fertig, bevor der vorige zu Ende gesprochen ist → **keine Lücken**.
- RAM: nicht zuverlässig gemessen (der Python-Starter verdeckt den eigentlichen Prozess) – erwartet einige hundert MB, also unkritisch neben Ollama.
- **Hörproben:** `docs/piper-hoerproben/*.wav` (nur zum Anhören, nicht für Git gedacht)
- **Festplatte:** nur noch ~5,4 GB frei auf C: – weitere Stimmen/Modelle erst nach Aufräumen oder auf externer SSD.

**Bewertung:** Thorsten-high läuft trotz Emulation schnell genug für flüssiges Satz-für-Satz-Sprechen (ca. 1–3 s bis zum ersten Ton).
Alan ist sehr schnell. Für noch weniger Verzögerung könnte man Thorsten in „medium“ verwenden (kleiner, schneller, etwas weniger natürlich).

**Noch nicht gemacht:** Einbau in die Jarvis-App (Einstellung „Stimme: Windows / Piper“, automatische Stimmwahl nach Sprache, Tempo/Tonhöhe).

## 7. Hinweis zu Git-Tags
Im Repository gibt es von OpenJarvis bereits Tags wie `desktop-v1.0.5`. Unsere Tags `desktop-v0.2.0` und `desktop-v0.3.0` haben dasselbe Namensschema. Sie funktionieren, könnten aber verwechselt werden. Vorschlag für die Zukunft: `habibi-desktop-v0.x.y` (die bestehenden Tags bleiben unverändert).
