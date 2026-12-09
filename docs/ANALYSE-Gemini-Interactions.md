# Analyse: Gemini Interactions API für HABIBI JARVIS 0.2.0

Stand 23.11.2026 · Nur Analyse – **kein Jarvis-Code verändert**.
Grundlage: offizielles Google-Skill-Paket `gemini-skills` 2.8.0 (jetzt in Claude Code installiert) und die offiziellen Seiten auf aistudio.google.com/docs (interactions-overview, streaming, text-generation, api-key, api-versions, latest-model, whats-new-gemini-4-hydrogen, whats-new-gemini-3.8, transcribe, migrate-to-interactions, deprecations, API-Referenz).

---

## 1. Ist-Zustand in 0.2.0 (`src/main/providers/gemini.ts`)

| Funktion | Heute | Problem |
|---|---|---|
| Chat | `POST v1beta/models/{model}:streamGenerateContent?alt=sse` mit `contents`/`systemInstruction`/`generationConfig` | ältere API; Google empfiehlt die **Interactions API** (seit Juni 2026 allgemein verfügbar) |
| Parameter | `temperature: 0.7` | wird ab Gemini 3.6+ ignoriert (Warnung), bei Gemini 4 sogar **Fehler 400** → muss raus |
| Standardmodell | `gemini-3.6-flash` | noch „Stable“, aber Vorgänger-Generation |
| Spracheingabe | Chat-Modell bekommt WAV + „Transkribiere …“-Prompt über `:generateContent` | Google hat dafür ein eigenes Modell `gemini-3.5-transcribe` |
| Modellliste | `GET v1beta/models`, Filter auf `generateContent` | Filter passt nicht mehr zuverlässig |
| Schlüssel | Header `x-goog-api-key`, Schlüssel aus DPAPI-Tresor | ✅ bleibt genau so |

## 2. Was die offizielle Doku sagt (REST, ohne SDK)

- **Endpunkt:** `POST https://generativelanguage.googleapis.com/v1beta/interactions`
  Header: `x-goog-api-key` (unverändert), `Content-Type: application/json`, `Api-Revision: 2026-05-20` (in allen Beispielen).
- **Anfrage:**
  ```json
  { "model": "gemini-3.8-flash", "store": false, "stream": true,
    "system_instruction": "Du bist HABIBI JARVIS …",
    "input": [ {"type":"user_input","content":[{"type":"text","text":"Hallo"}]},
               {"type":"model_output","content":[{"type":"text","text":"Hallo Alex!"}]},
               {"type":"user_input","content":[{"type":"text","text":"Wie spät ist es?"}]} ],
    "generation_config": { "thinking_level": "low" } }
  ```
  → Der **lokale gemeinsame Verlauf** (derselbe wie für Ollama) wird bei jeder Anfrage mitgeschickt. Mit `store: false` speichert Google nichts für spätere Abrufe.
- **Streaming (SSE):** Ereignisse `interaction.created` → `step.start` → `step.delta` → `step.stop` → `interaction.completed` → `[DONE]`.
  Text kommt nur aus `step.delta` mit `delta.type == "text"` in einem `model_output`-Schritt; „Gedanken“ (`thought`) werden übersprungen.
  Fehler kommen als `event: error` mit `{"error":{"code":"gateway_timeout","message":…}}`.
- **Spracheingabe:** Modell `gemini-3.5-transcribe` über denselben Endpunkt, Audio als `{"type":"audio","data":"<base64>","mime_type":"audio/wav"}`, Sprachen über `generation_config.transcription_config.language_codes`.
  ⚠ Die Doku zeigt das Inline-Audio-Format nur in der API-Referenz – deshalb mit Rückfall auf die bisherige Methode.

## 3. Modellwahl – ist `gemini-3.8-flash` geeignet?

| Modell | Status laut Google | Gratis-Stufe | Eignung für Jarvis |
|---|---|---|---|
| **gemini-3.8-flash** | **Stable**, seit 2.9.2026, keine Abschaltung angekündigt | ✅ kostenlos | ✅ **Empfehlung als Standard**: schnell, stabil, gut für Gespräche und Vorlesen. Mit `thinking_level: "low"` kurze Wartezeit |
| gemini-4-hydrogen | aktuelles Standardmodell von Google, Gratis- und Bezahlstufe | ✅ | ✅ als **wählbare „Klug“-Option** – stärker, aber langsamer (Standard-Denkstufe „high“) und auf der Bezahlstufe doppelt so teuer |
| gemini-3.6-flash (bisher) | Stable, Vorgänger | ✅ | funktioniert weiter, bleibt wählbar |

**Antwort:** Ja, `gemini-3.8-flash` ist geeignet und wird der neue Standard. Wichtig dabei:
- `temperature` entfernen (Google: wird ignoriert bzw. Fehler).
- Denkstufe `low` setzen (die Stufe `minimal` ist bei 3.8 verboten).
- Keine künstliche Begrenzung der Antwortlänge unter 32 768 Tokens.

## 4. Datenschutz (ehrlich)

- Mit `store: false` speichert Google die Anfrage nicht zum späteren Abruf (sonst 1 Tag gratis / 55 Tage bezahlt).
- **Aber:** Laut Google-Preisseite werden Inhalte auf der **Gratis-Stufe zur Produktverbesserung genutzt**, auf der Bezahlstufe nicht. Das gilt heute schon und ändert sich durch den Umbau nicht. Für vertrauliche Gespräche: OFFLINE-Modus (Ollama).
- Neue AI-Studio-Schlüssel sind seit Mai 2026 „Auth-Keys“; uneingeschränkte Standard-Schlüssel werden abgelehnt → die App zeigt dann eine klare Meldung.

## 5. Geplante Änderungen – betroffene Dateien (alle in `habibi-desktop/`)

| Datei | Änderung |
|---|---|
| `src/main/providers/gemini.ts` | Chat über Interactions API (Streaming, Schritte, Fehler-Ereignisse), Modellliste neu gefiltert, Spracheingabe mit `gemini-3.5-transcribe` + Rückfall auf altes Verfahren. `toGeminiContents` bleibt (wird zu Schritten umgewandelt) |
| `src/main/providers/errors.ts` | **nur ergänzen**: Fehlercodes als Text (`not_found`, `resource_exhausted`, `gateway_timeout`, …) auf verständliche Meldungen und HTTP-Status abbilden – damit der **automatische Wechsel zu Ollama** weiter greift |
| `src/shared/types.ts` | Standardmodell `gemini-3.8-flash`; neue Einstellung `geminiThinking` (`low`/`medium`/`high`, Standard `low`) |
| `src/main/store.ts` | einmalige Umstellung: steht noch der alte Standard `gemini-3.6-flash` drin → auf `gemini-3.8-flash` (bewusst gewählte andere Modelle bleiben) |
| `src/main/main.ts` | Spracheingabe nutzt das Transkriptionsmodell; sonst unverändert |
| `src/renderer/components/SettingsPanel.tsx` | Auswahl Denkstufe + Modell-Hinweis (3.8 Flash / 4 Hydrogen) |
| `tests/providers.test.ts` | Gemini-Tests auf neues Format; neue Tests (Streaming-Ereignisse, Gedanken überspringen, Fehler-Ereignis, Fallback-Status, Transkription + Rückfall) |
| `package.json`, `PROJECT_STATUS.md` | Version **0.3.0** – erst nach erfolgreichen Tests |

**Nicht angefasst:** `ollama.ts`, `router.ts`, `connectivity.ts`, `secrets.ts` (DPAPI), `anthropic.ts`, `openai.ts`, Online/Offline-Umschalter, OpenJarvis, MAUI.

## 6. Risiken

- Die Doku ist an zwei Stellen uneinheitlich (Inline-Audio, `stream:true` vs. `?alt=sse`) → ich setze `stream: true` + `?alt=sse` und baue für die Spracheingabe einen Rückfall ein.
- Ein echter Test gegen Google braucht deinen Gemini-Schlüssel in der App. Alles andere wird mit simulierten Server-Antworten getestet.
- Keine kostenpflichtigen Dienste: Gratis-Stufe reicht; nichts wird aktiviert.
