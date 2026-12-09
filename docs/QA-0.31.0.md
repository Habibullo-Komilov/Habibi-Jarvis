# Sprachkette Stufen 1–4 – Version 0.31.0 (26.11.2026)
Freigabe des Inhabers nach `docs/DIAGNOSE-2026-11-26.md`. Zwischenstand davor: Git `8a980dd`.
Nichts installiert (außer Jarvis selbst), nichts heruntergeladen, keine Installer gelöscht (Release-Skript zeigt sie nur noch an).
Tests mit einer **Kopie** der Einstellungen, ohne Ton, ohne Mikrofon; Sprache = Testsätze, die Piper gesprochen hat (16 kHz), teils mit künstlichem Rauschen.

## Stufe 1 – Zuverlässiges Zuhören
| Änderung | Datei |
|---|---|
| Klatschen nur aus der Ruhe (≥ 250 ms), beide Klatscher ähnlich laut, kein Lärm dazwischen, danach 0,5 s Ruhe, kein Rhythmus (weitere Schläge davor) | `renderer/lib/clap.ts` |
| Geräusch-Zeilen allgemein entfernt: `[…]`, `(…)`, `*…*`, ♪; Zeichensalat und „Ja. Ja. Ja. …“ = Geräusch | `shared/sttcheck.ts`, `main/whisper.ts` |
| whisper `-sns` (Musik → leer) und `-nf` (Rauschen 22 s → 4,5 s), Zeitgrenze im Gespräch 25 s | `main/whisper.ts`, `main/engines/voice.ts` |
| Gesprächsmodus: Geräusch → still weiter zuhören; **2× hintereinander** Geräusch/Hintergrund/Unverständliches → „Ich höre gerade nur Hintergrundgeräusche, deshalb bin ich still …“ und Ende; > 45 Wörter = Gespräch anderer Personen; unsicher (< 50 %) → kurze Rückfrage **ohne KI** | `renderer/lib/conversation.ts`, `App.tsx` |
| Per Knopf: unsichere Erkennung kommt ins Eingabefeld zum Prüfen (wird nicht gesendet) | `App.tsx` |

**Gemessen (echte App, Weg Aufnahme → Erkennung → Bewertung):** Musik → leer ✅ · Rauschen → Geräusch ✅ · Hintergrundgespräch 56 Wörter → Hintergrund ✅ ·
9 echte Sätze (de/en/ru/tg) → durchgelassen ✅. Klatsch-Erkennung: 14 Tests (5 neu: Nachhall, Rhythmus, Klatschen im Gespräch, ungleiche Schläge, Lärm dazwischen) ✅.
Die 12 echten Geräusch-Zeilen aus dem Protokoll vom 26.11. werden alle verworfen ✅.

## Stufe 2 – Spracherkennung
| Änderung | Wirkung |
|---|---|
| Sprache wird **automatisch erkannt** (Deutsch/Englisch/Russisch), statt fest Deutsch | whisper übersetzt nicht mehr ins Deutsche |
| `-ac` (kleiner Audio-Ausschnitt für kurze Aufnahmen) | gleicht die Zusatzzeit der Spracherkennung fast aus |
| `--prompt Jarvis` | Name öfter richtig („Hallo Jarvis“ statt „Hallo Anvis“) |
| erkannte Sprache geht an die KI („Der Benutzer hat gerade auf Russisch gesprochen – antworte auf Russisch“) | Antwort in derselben Sprache |
| Tadschikisch/Persisch eingestellt → online zuerst Gemini-Spracherkennung | whisper small kann Tadschikisch kaum |
| Fremde Sprache erkannt (z. B. Niederländisch) → Wiederholung mit der App-Sprache | – |

| gesagt | vorher (fest Deutsch) | **jetzt** | Dauer jetzt |
|---|---|---|---|
| Hey Jarvis, how are you today? | „Hey Jarvis, wie geht's dir heute?“ (übersetzt) | „Hey, Jarvis, how are you today?“ · **en** | 3,1–5,6 s |
| Привет, Джарвис, как у тебя дела? | „Hallo, Jarvis, wie geht's dir?“ (übersetzt) | „Привет, Джарвис, как у тебя дела?“ · **ru** | 3,3–5,1 s |
| Салом, Ҷарвис, аҳволат чӣ хел аст? | „Salam, Arvis, Avalachihilayste“ | „Салам, Арвис, овол от чехи Лайстэ“ · als **ru** erkannt ❌ | 3,4–3,8 s |
| Deutsche Sätze | 2,5 s | gleich gut erkannt | 3,0–3,6 s |

**Ehrlich:** Erkennen dauert jetzt etwa 0,5–1 s länger (die Spracherkennung muss zuerst die Sprache bestimmen).
**Tadschikisch** bleibt offline unbrauchbar: Das kleine whisper-Modell erkennt es als Russisch mit falschen Wörtern. Besser geht es nur mit einem größeren Modell (Download nötig, siehe unten) oder online mit Gemini.

## Stufe 3 – Natürliches Gespräch
- Neue Anweisung an die KI (online und offline):
  - immer „du“,
  - direkt antworten, nichts wiederholen,
  - bei unklarem oder falsch erkanntem Text **ein** kurzer Rückfrage-Satz, ohne Aufgaben-Liste,
  - keine erfundenen Fähigkeiten oder Befehle,
  - Englisch in der Sprachliste, Tadschikisch ≠ Usbekisch,
  - vorlesbar schreiben („minus 6 Grad“), Nachrichten als einzelne kurze Sätze,
  - offline: Datum nur, wenn gefragt.
- **Verlauf:** Alte Geräusch-Runden werden nicht mehr mitgeschickt (`dropNoiseTurns`).
- **„Was habe ich dich gerade gefragt?“** hängt keine Kalenderdaten mehr an (vorher wurde „was habe ich“ als Kalenderfrage erkannt).

## Stufe 4 – Zuverlässigkeit
- **Offline-KI mit Zeitgrenze:** erstes Wort spätestens nach 90 s, ganze Antwort spätestens nach 4 min. Danach kommt eine klare Meldung mit dem freien Speicher.
  **Echte App, Grenze zum Test auf 3 s gesetzt:** Abbruch nach 3,5 s mit „Die Offline-KI antwortet nicht … Bitte schließe ein paar Programme …“ ✅.
- **Automatisches Ausweichen auf die Offline-KI nur, wenn genug Speicher frei ist** (mindestens 35 % des Bedarfs, z. B. 1,3 GB bei 3,6 GB). Sonst ehrlich: „Die Online-KI ist gerade überlastet … bitte in einer Minute noch einmal.“ (Tests: 0,3 GB → nicht ausweichen, 1,7 GB → ausweichen.)
- **Groq „zu viele Anfragen“:** bis zu 2× warten, je bis 20 s (vorher 1× bis 8 s), bevor Jarvis ausweicht.
- **Im Gespräch wird der Fehlergrund kurz gesagt** (erster Satz) – vorher kam nur Stille.
- **Sicherheitsnetz in der Oberfläche:** „Ich denke nach“ höchstens 5 Minuten.

## Ganze Sprachkette (echte App, Gesprächsmodus mit Verlauf, freier RAM 1,1 GB)
| # | gesagt | erkannt (Sprache, Sicherheit) | Erkennung | Gehirn / Zeit | Antwort | Stimme / erster Satz |
|---|---|---|---|---|---|---|
| 1 | Hey Jarvis, wie geht es dir? | „Hi Arvis, wie geht es dir?“ (de, 78 %) | 3,6 s | Groq gpt-oss-120b · 0,6 s | „Hallo Alex, mir geht es gut, danke der Nachfrage. Und wie geht es dir?“ | Thorsten · 1,7 s erzeugt / 3,2 s lang |
| 2 | Was ist heute passiert? | ✅ (de, 94 %) | 3,6 s | Groq + Tagesschau · 0,6 s | 3 Themen – 🟡 noch lange Sätze (1. Satz 14 s); nach Nachbesserung 2 Sätze | Thorsten · 4,6 s |
| 3 | Erkläre mir Diabetes einfach. | ✅ (de, 87 %) | 3,5 s | Groq · 0,6 s | 3 klare Sätze | Thorsten · 2,2 s |
| 4 | Ich habe dich nicht verstanden … (Rauschen) | ✅ (de, 91 %) | 3,4 s | Groq · 0,5 s | wiederholt die Diabetes-Erklärung ✅ | Thorsten · 2,3 s |
| 5 | Was habe ich dich gerade gefragt? | ✅ (de, 92 %) | 3,2 s | Groq · 0,4 s | „Du hast nach einer einfachen Erklärung für Diabetes gefragt.“ ✅ | Thorsten · 1,6 s |
| 6 | (Musik) | – leer | 3,2 s | **keine KI-Anfrage** ✅ | – | – |
| 7 | (Rauschen) | – Geräusch | 5,6 s | **keine KI-Anfrage** ✅ | – | – |
| 8 | Hey Jarvis, wie geht es dir? (starkes Rauschen) | „Ja, ja, ja …“ → Geräusch | 4,5 s | **keine KI-Anfrage**, 2. Geräusch → Gespräch endet ✅ | – | – |
| 9 | Hey Jarvis, how are you today? | ✅ (en, 86 %) | 5,6 s | Groq · 0,2 s | „Hey Alex, I'm doing great, thanks for asking! …“ ✅ | Alan (englisch) · 2,1 s |
| 10 | Привет, Джарвис, как у тебя дела? | ✅ (ru, 86 %) | 5,1 s | Groq · 0,3 s | „Привет, всё отлично, спасибо! Чем могу помочь?“ ✅ | Windows-Stimme Irina/Pavel |
| 11 | Салом, Ҷарвис, аҳволат чӣ хел аст? | ❌ „Салам, Арвис, овол от чехи Лайстэ“ (ru, 68 %) | 3,8 s | Groq · 0,3 s | „Könntest du bitte genauer erklären, was du meinst?“ (fragt nach statt zu raten ✅, aber auf Deutsch) | Thorsten |

Vorher (Diagnose): Antworten auf Geräusche („Ihre Playlist ist bereit …“), Englisch/Russisch kamen als Deutsch an, Offline-KI hing über 60 s.

## Offen / mögliche Probleme
- **Tadschikisch:** Offline nicht verlässlich. Für eine Verbesserung bräuchte ich **Ihre Zustimmung**:
  - (a) größeres whisper-Modell „medium“ (ca. 0,5–1,5 GB Download, mehr RAM, langsamer), oder
  - (b) Tadschikisch-Einstellung → Gemini-Spracherkennung (ist eingebaut, braucht Internet und Kontingent).
  Eine tadschikische Stimme gibt es weder bei Piper noch bei Windows; vorgelesen wird mit der russischen Stimme.
- **Russische Stimme:** Windows Irina/Pavel. Eine natürlichere Piper-Stimme wäre ein Download von ca. 60 MB (nur mit Ihrer Zustimmung).
- **Aussprache „‑1 °C“** (Minus fehlt): Die KI wird jetzt angewiesen, „minus“ auszuschreiben. Die Ersetzung vor dem Vorlesen ist Stufe 5 (noch nicht freigegeben).
- Nachrichten: jetzt mehrere Sätze, aber noch eher lang (die KI hält sich nicht immer an „kurz“).
- In sehr lauter Umgebung wird Gesprochenes eher verworfen als falsch verstanden (gewollt). Mit echter Stimme und echtem Mikrofon ist das noch **nicht** getestet.
- Echter Gesprächsmodus mit Ihrer Stimme, Ihrem Raum und echtem Klatschen: **Test durch den Inhaber** steht aus.
