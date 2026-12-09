# Teil B – In Programmen schreiben und bearbeiten: Plan (zur Freigabe)

Stand 25.11.2026 · baut auf Teil A (0.26.0, Programme öffnen) auf · gehört zur Action Engine (Phase 6)
**Kein Download, keine Installation** – nur Bordmittel von Windows (PowerShell, Zwischenablage, Tastenkürzel Strg+C / Strg+V).

## Was es schon gibt (geprüft)
- Jarvis schreibt Texte: Briefe-Hilfe, E-Mail-Diktat, normale Antworten. An jeder Antwort ist ein Knopf „Kopieren“.
- Aktionskarten (E-Mail, Termin, Erinnerung) werden **nur nach Klick** ausgeführt. Dasselbe Prinzip gilt für Teil B.
- Programme öffnen per Sprache (Teil A).

## Die Schritte

| # | Was Sie sagen | Was Jarvis tut | Sicherung |
|---|---|---|---|
| **B1** | „Schreib einen Brief an die Krankenkasse wegen …“ / „Schreib mir eine Einladung …“ | Jarvis schreibt den Text und zeigt ihn als **Textkarte** mit drei Knöpfen: **📋 Kopieren** · **📄 Als Word-Datei** · **✍ In Programm einfügen** | nichts passiert ohne Klick |
| **B2** | (Knopf) „📄 Als Word-Datei“ oder „Erstell ein Word-Dokument daraus“ | Speichert den Text als **.docx** in `Dokumente\Jarvis` (Name mit Datum) und öffnet ihn in Word. Die .docx-Datei baut Jarvis selbst, ohne Zusatzprogramm. | überschreibt nie eine vorhandene Datei |
| **B3** | „Schreib das in Word“ / „Füg das in den Editor ein“ (oder Knopf ✍) | Jarvis öffnet das Programm, falls nötig (Teil A). Dann holt er es nach vorne, legt den Text in die Zwischenablage und drückt **Strg+V**. Danach kommt Ihre alte Zwischenablage zurück. | **Rückfrage-Karte** „In *Word – Dokument1* einfügen?“ → erst nach Ihrem Klick. Direkt vor dem Einfügen prüft Jarvis, ob wirklich dieses Fenster vorne ist. Wenn nicht: **Abbruch**, nichts wird getippt. |
| **B4** | Text in einem Programm markieren, dann: „Jarvis, verbessere den markierten Text“ / „übersetze ihn ins Englische“ / „mach ihn kürzer“ / „schreib ihn höflicher“ | Jarvis merkt sich das Fenster, in dem Sie gerade waren, und kopiert dort die Markierung (**Strg+C**). Die KI bearbeitet den Text. Die Karte zeigt **Vorher / Nachher** mit den Knöpfen **Ersetzen** · Kopieren · Verwerfen. | ersetzt **nur nach Klick**; dieselbe Fensterprüfung wie bei B3 |
| **B5** | – | Alles wird protokolliert: Programmname, Fenstertitel gekürzt, Anzahl Zeichen, **kein Text**. Jarvis sagt nur „eingefügt“, wenn Windows den Tastendruck ausgeführt hat. Ob der Text richtig steht, sehen Sie selbst. Jarvis sagt dann „Bitte kurz prüfen“. | ehrliche Meldung |

**Grenzen, die Jarvis nie überschreitet:**
- Er drückt **nie** Enter, Senden oder Löschen. Er nutzt nur Strg+C und Strg+V.
- Er schreibt **nicht** in Fenster mit „Passwort“, „Anmelden“, „Login“, „PIN“, „Bank“ oder „Überweisung“ im Titel. Dort lehnt er ab.
- Er tippt nie von selbst, sondern immer erst nach Ihrem Klick auf der Karte.

**Datenschutz:** Bei B4 geht der markierte Text an das KI-Gehirn, also online an Groq oder offline an Ollama. Das passiert genauso wie bei jeder Frage an Jarvis.

## Technik
- Neuer Baustein **„Windows-Helfer“** (`src/main/winhelper.ts`): ein kleines PowerShell-Programm, das im Hintergrund läuft.
  - Aufgaben: Fenster finden, Fenster nach vorne holen, vorderes Fenster prüfen, Strg+C/Strg+V senden, Zwischenablage sichern und wiederherstellen.
  - Er nutzt nur die Windows-Funktionen `user32.dll`, die schon auf dem Laptop sind. ARM64-tauglich.
- Neue Aktionskarte „Text“ in `ActionCard.tsx`. Die Befehle werden in `src/shared/` erkannt, mit Tests. Eigener .docx-Schreiber `src/main/docx.ts`.

## Test
- Automatische Tests: Befehle erkennen, .docx-Datei, Sperrliste der Fenstertitel, Abbruch bei falschem Fenster.
- Echte App mit einer **Datenkopie** und dem **Windows-Editor** als ungefährlichem Ziel:
  - Text einfügen.
  - Markierung verbessern.
  - Absichtlich das Fenster wechseln, dann muss Jarvis abbrechen.
- Dann ein Word-Test mit einem neuen, leeren Dokument.
- Ergebnis: Version **0.27.0**.

## Reihenfolge
B1 + B2 → B3 → B4. Nach jedem Schritt Tests und Installation nur bei Grün.
