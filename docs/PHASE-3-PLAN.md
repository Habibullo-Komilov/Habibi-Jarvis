# Phase 3 – Stabilisierung: Plan (zur Freigabe)

Stand 25.11.2026 · Grundlage: Messungen und Fehler aus Phase 2 (`PHASES.md`), echter Code, Protokoll `jarvis.log`.
Ziel: Jarvis reagiert **schnell und zuverlässig**, auch nach Neustart und Aufwachen. **Keine neuen Funktionen**, nur Bestehendes stabil machen.

## Befunde, auf denen der Plan beruht
| Befund | Beleg |
|---|---|
| Spracherkennung offline dauert **3–10 s** pro Satz, weil whisper das Modell jedes Mal neu lädt | Messung 25.11.: 3,2 / 4,8 / 9,8 s |
| Offline-Antwort ~**31 s**: In Ihren Einstellungen steht „Modell im Speicher halten: **0 Minuten**“ → das 3,6-GB-Modell wird nach **jeder** Antwort entladen und beim nächsten Mal neu geladen | `settings.json`: `ollamaKeepAliveMin: 0` |
| Ihre Spracherkennung steht auf **Gemini** (Tageskontingent oft leer) → jedes Mal erst ein Fehlversuch | `settings.json`: `sttEngine: "gemini"` |
| „Hey Jarvis“- und Stimm-Hilfsprogramm werden **nicht neu gestartet**, wenn sie abstürzen → bis zum Neustart von Jarvis taub/stumm | Code `wakeword.ts`, `piper.ts` (bisher kein Absturz im Protokoll – Vorsorge) |
| Ollama wird erst gestartet, wenn eine Offline-Antwort gebraucht wird → erste Offline-Antwort nach dem Hochfahren wartet zusätzlich | 0.23.1 |
| Aufwachen wird jetzt erkannt; Verhalten danach noch nicht im Alltag geprüft | Protokoll „Laptop aufgewacht“ 08:16 |
| Doppelte Aufnahmen / doppelte KI-Anfragen | **nicht gefunden** – Sperren vorhanden (`sendingRef`, `activeReq`) |

## Schritte

| # | Was | Warum | Ihre Zustimmung / Mithilfe | Test |
|---|---|---|---|---|
| **1** | **Schnelle Online-Spracherkennung über Groq** (Modell `whisper-large-v3-turbo`, mit Ihrem vorhandenen Groq-Schlüssel) als zusätzliche Wahl. Reihenfolge, wenn online: **Groq → whisper offline → Gemini**. Offline bleibt whisper. | Sätze sollen in ~1 s statt 3–10 s erkannt werden (Zeit messe ich nach dem Einbau – noch nicht geprüft) | **Ja – Datenschutz:** Ihre Sprachaufnahme geht dann ins Internet zu Groq (wie heute schon bei Gemini). Kostenlos laut Groq: 2000 Aufnahmen/Tag, 20 pro Minute | automatisch + echte App mit Testsatz |
| **2** | **Ihre Spracherkennungs-Einstellung umstellen** von „Gemini zuerst“ auf die neue Reihenfolge (Schritt 1) bzw. „whisper zuerst“ | kein Fehlversuch bei leerem Gemini-Kontingent | **Ja** (Ihre Einstellung) | echte App |
| **3** | **Offline-Modell 5 Minuten im Speicher halten** (statt 0) – aber nur im AUTO-/OFFLINE-Modus; im ONLINE-Modus wird es weiter sofort entladen | zweite Offline-Antwort ohne erneutes Laden (statt ~30 s) | **Ja** (Ihre Einstellung; kostet ~3,6 GB RAM für 5 Minuten) | Messung erste/zweite Offline-Antwort |
| **4** | **Hilfsprogramme überwachen:** stürzt „Hey Jarvis“ oder die Piper-Stimme ab, startet Jarvis sie automatisch neu (höchstens 3× in 5 min, alles im Protokoll) | Jarvis bleibt hörend und sprechend | nein | automatischer Test mit absichtlich beendetem Prozess + echte App |
| **5** | **Nach dem Start/Aufwachen alles wieder „aufwärmen“:** Internet prüfen, „Hey Jarvis“ prüfen/neu starten, Piper-Stimme laden; Ollama nur starten, wenn Modus AUTO/OFFLINE und genug RAM frei ist | erste Antwort nach dem Aufwachen ohne Hänger | nein | echte App + Prüfung im Protokoll nach Ihrem nächsten Aufwachen |
| **6** | **Selbsttest beim Start** (still, im Hintergrund): Schlüssel, Internet, Ollama, whisper, Piper, „Hey Jarvis“ → Ergebnis ins Protokoll; bei Problemen ein kurzer Hinweis oben im Fenster | Fehler sehen, bevor Sie sprechen | nein | echte App |
| **7** | **Gesprächsmodus mit echtem Lautsprecher prüfen** (hört Jarvis sich selbst? Dazwischenreden?) | wurde bisher nur mit eingespielten Sätzen getestet | **Ja – Ihre Mithilfe ca. 5 Minuten**: ein paar Sätze mit Jarvis sprechen | Protokoll + Ihre Rückmeldung |
| **8** | **GitHub-Sicherung** in Ihr privates Projekt reparieren | Sicherung außerhalb des Laptops | **Ja – Sie nennen mir die genaue Adresse** aus der Browser-Adresszeile | Hochladen + Prüfen |

**Nicht in Phase 3** (spätere Phasen): neue Oberfläche, neue Einstellungs-Bereiche (Phase 4), Mikrofon-Auswahl/Lautstärke (Phase 5), Gedächtnis (Phase 6).
**Bewusst nicht vorgeschlagen:** `whisper-server.exe` herunterladen – Schritt 1 bringt online denselben Gewinn ohne Download; falls offline auch schneller werden soll, frage ich später gesondert.

## Ablauf und Sicherheit
- Reihenfolge: 4 → 5 → 6 (ohne Zustimmung nötig) · 1 → 2 → 3 (nach Ihrer Zustimmung) · 7 und 8 mit Ihnen.
- Vor dem Start: Git-Sicherungspunkt. Nach jedem Schritt: Typprüfung + alle Tests; Installation nur bei Grün; Test in der echten App mit Datenkopie.
- Ergebnis: Version **0.25.0**, Messwerte vorher/nachher in `PHASES.md`.
