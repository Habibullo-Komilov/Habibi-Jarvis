# Auftrag: HABIBI JARVIS professionell machen (Fassung 2, 27.11.2026)

**Ziel:** Jarvis sieht aus wie ein fertiges Produkt und **erledigt Dinge selbst**, statt Anleitungen zu geben.
Kritik des Inhabers: „Sieht aus, als hätte ein Azubi es gebaut. Die Einstellungen sind eine Katastrophe.
Jarvis sagt mir ständig, ich soll dies und das machen – wozu habe ich dann eine KI?“

---

## 0. Arbeitsweise (unbedingt einhalten)

1. **Am Stück arbeiten.** Nicht nach jedem Teil fragen. **Nur anhalten** bei: Löschen außerhalb von `build-test\`,
   Installieren, Downloads, Senden, Kosten, Datenschutz-Entscheidungen (siehe Teil 3b).
2. **Vor dem Start:** freien Platz prüfen (≥ 20 GB, sonst stoppen). Git-Sicherung `habibi-desktop-vor-profi-umbau`.
3. **Nach jedem Teil:** Typprüfung + alle Tests → Git-Sicherung als Tag `habibi-desktop-profi-teilN`
   (Sicherung ohne Commit im Verlauf, wie bisher) → **`docs/UMBAU-STAND.md` aktualisieren**
   (was fertig ist, was offen ist, nächster Schritt). So kann eine neue Sitzung nach einem Limit sofort weitermachen,
   ohne dass der Inhaber etwas erklärt.
4. **Selbst prüfen:** Testbuild (2-Build-Regel: vorher den ältesten in `build-test\` löschen), Probelauf mit
   eigenem Testordner (`JARVIS_SMOKE`, `JARVIS_USERDATA`), Bildschirmfotos, mit den Regeln aus Teil 1 vergleichen,
   Abweichungen **selbst** beheben. Ein Bildschirmfoto „vorher“ (jetziger Stand) zuerst machen.
5. **Nichts entfernen, was funktioniert,** ohne gleichwertigen Ersatz. Alle 656 bestehenden Tests bleiben grün.
6. **Nicht tun:** keine neue App, kein neuer Ordner; keine neuen nativen npm-Module; Jarvis ändert nie seinen eigenen
   Programmcode; keine Schlüssel lesen/ausgeben; nichts installieren ohne das eine Ja am Ende.
7. **Bericht am Ende:** höchstens 10 Zeilen + Bildschirmfotos vorher/nachher, dann **einmal** fragen: „Soll ich installieren?“

**Reihenfolge:** Teil 5 (schneller Gewinn) → 1 → 2 → 3 → 3b → 3c → 4 → 3d/3e → 6.

---

## Teil 5 zuerst: Fehlkonfiguration – Ursachen sind bereits geprüft (27.11.2026)

- `settings.provider = "openrouter"`, aber nur Schlüssel für `gemini`, `openai`, `groq` sind gespeichert.
  `aiStatus()` (`src/main/engines/ai.ts`) weicht deshalb still auf **Gemini** aus.
- Gemini-Modell `gemini-4-hydrogen` liefert **kein Wort**; der Wächter `ONLINE_FIRST_WORD_MS` (`src/main/main.ts`, 40 s)
  wartet 40 s, dann antwortet Groq in < 1 s. **Daher „erstes Wort 41,7 s“ – Groq selbst ist schnell.**
- Umsetzen:
  1. Neuer Anbieter-Wert **`auto`** (Standard): Reihenfolge = Anbieter mit Schlüssel, nach gemessener Geschwindigkeit;
     Start mit Groq, wenn vorhanden. Bestehende Einstellung `openrouter` ohne Schlüssel einmalig auf `auto` umstellen
     (Migration in `src/main/store.ts`, wie bei früheren Migrationen).
  2. Wächter für das **erste Wort: 8 s** statt 40 s; danach still zum nächsten Anbieter.
  3. Modelle, die zweimal hintereinander kein erstes Wort liefern oder 429/Kontingent melden, **für den Tag merken und
     überspringen** (es gibt schon `quota`-Gedächtnis für Gemini – auf alle Anbieter erweitern).
  4. Für Groq ein schnelles Modell als Standard prüfen (im Konto per „Modelle laden“ verfügbare Liste nehmen;
     **nur Modelle, die die Liste wirklich anbietet**).
  5. Ollama nur vorladen, wenn Modus OFFLINE ist oder kein Online-Anbieter erreichbar (RAM ist knapp).
- **Abnahme:** 5 Testfragen hintereinander im Testbuild → Protokoll `Messung: … erstes Wort` jeweils **< 3 s**.

## Teil 1: Ein einheitliches Design

- **Eine Datei für alle Farben/Größen:** `src/renderer/theme.css` mit CSS-Variablen; `styles.css`, `desktop.css`,
  Handfenster (`hand.tsx`) und Einstellungen benutzen **nur** diese Variablen. Alte Werte (`--pri`, Gold-Töne, Pixel-Schrift)
  ersetzen; Suchen nach `#f5c451`, `--mono`, `letter-spacing: 0.2`… und aufräumen.
- **Schrift:** `"Segoe UI Variable Text", "Segoe UI", system-ui` für alles. Mono (`Cascadia Mono`, Fallback `Consolas`)
  **nur** für Uhrzeit und Zahlenwerte. Keine weitere Schrift, kein Download.
- **Farben:** Hintergrund `#070B12`, Fläche `#0E1621`, Rahmen `#1C2A3A`, Text `#E8EEF5`, Nebentext `#8A97A8`,
  Akzent Cyan `#22D3EE`. Gold/Orange **nur** Kern-Zustand „Denken“ und Warnungen; Rot nur Fehler/Löschen.
- **Glühen:** nur Kern und das gerade aktive Element. **Kein `text-shadow` auf Text** (alle entfernen).
- **Raster:** Abstände 8/16/24 px, Ecken 12 px (Knöpfe 8 px), Knopfhöhe 36 px, Eingabefelder 36 px.
- **Text:** pro Einstellung **eine** kurze Zeile; Erklärungen hinter ⓘ (Tooltip). Großbuchstaben nur für kleine
  Abschnitts-Überschriften. Keine Absätze mit Hinweistext in den Einstellungen.
- Gilt für: Hauptfenster, Mini-Fenster, Einstellungen, Freigabe-Karten, Handfenster, Jarvis-Desktop.
- **Abnahme:** Bildschirmfotos aller 6 Fenster; im Code kein `text-shadow` mehr außer am Kern; keine Farbwerte außerhalb
  von `theme.css` (Ausnahme: Kern-Zeichnung `CoreB.tsx`).

## Teil 2: Einstellungen neu – 6 Reiter

`src/renderer/components/SettingsPanel.tsx` (heute ~1100 Zeilen) aufteilen in `components/settings/*.tsx`
(ein Reiter = eine Datei, gemeinsame Bausteine `Row`, `Toggle`, `Select`, `Slider`, `InfoTip`). Linke Reiterliste wie Windows 11.

1. **Allgemein:** Name, Wohnort, Sprache, Tastenkürzel, Mit Windows starten, Im Hintergrund weiterlaufen.
2. **Stimme:** Stimmen als **Karten** (Name, Geschlecht, lokal/Windows) mit ▶ Hörprobe und „Auswählen“; Regler Tempo.
   **Tonhöhe nur, wo die Stimme sie unterstützt** (Windows-Stimmen; Piper hat keine Tonhöhe – Regler dort ausblenden,
   nicht vortäuschen). Schalter „Eine Stimme für alle Sprachen“ (Standard an, siehe 3c).
3. **Aussehen:** Mitte (Kern/Globus), Farbthema, Qualität (Automatisch/Schön/Sparsam); technische Regler unter „Erweitert“.
4. **Hände & Kamera:** Handsteuerung, Vorschau, Zwei Hände (Standard an), Kamera-Auswahl, Geschwindigkeit.
5. **Konten:** „Google verbinden“ (ein Knopf, Status), später Telegram.
6. **Status:** großer Satz „Alles in Ordnung“ / „1 Problem: …“, Knopf **„Automatisch reparieren“** (ruft Teil 4),
   darunter eingeklappt „Details“ (bisheriger Systemcheck, Sicherungen, Fehlerberichte).
- **Erweitert** (eingeklappter Bereich am Ende von Status oder eigener Reiter ganz unten): KI-Anbieter, API-Schlüssel,
  Modelle, Rückfall, Zusatz-Anbieter (17), Partikel/Geschwindigkeit/Helligkeit, Online-Spracherkennung.
- Im normalen Bereich **keine Modellnamen**. KI-Anbieter zeigt nur „Automatisch (schnellster verfügbarer)“.
- **Abnahme:** Bildschirmfoto jedes Reiters; keine Einstellung geht verloren (Liste alter Felder → neues Zuhause abhaken).

## Teil 3: Jarvis erledigt Dinge selbst

**Bauweise (so, damit es zuverlässig ist):**
1. **Lokale Befehle zuerst** (schnell, ohne KI): neue Datei `src/shared/selfCommands.ts` mit
   `parseSelfCommand(text) → { key, value } | null` für: Stimme wechseln/tiefer/höher/andere, schneller/langsamer,
   lauter/leiser, Farbthema, Kern/Globus, Desktop/HUD, Mini-Modus, Layout, Wohnort „ich wohne in …“, Name „nenn mich …“,
   KI-Anbieter, Tastenkürzel, Handsteuerung an/aus, Kamera an/aus. Aufruf in `send()` (`App.tsx`) **vor** der KI –
   so wie heute schon `parseHandCommand`, `parseMiniCommand`, `parseViewCommand`.
2. **Werkzeug für die KI** für alles, was die Regeln nicht erkennen: neue Fähigkeit im Fähigkeiten-Register
   (`src/shared/skills.ts` / `src/main/skills.ts`) **`einstellung_aendern`**, Stufe 🟢, nur Schlüssel aus einer
   festen **Erlaubt-Liste** (`SELF_SETTINGS` mit Wertebereich je Schlüssel). Kein freies Schreiben in settings.json.
3. **System-Anweisung** (`systemPrompt` in `src/main/providers/index.ts`) ergänzen:
   „Wenn du ein Werkzeug dafür hast, handle selbst. Gib nie eine Anleitung für etwas, das du selbst erledigen kannst.
   Danach antworte mit einem Satz, was du geändert hast.“ Den alten Satz „Sag also nicht pauschal …“ anpassen.
4. **Antwort:** ein Satz, z. B. „Erledigt, ich spreche jetzt langsamer.“ Bei Stimme: Testsatz sprechen + „So besser?“.
5. **„Andere Stimme“:** spielt nacheinander kurze Proben der installierten Stimmen; „die“/„nimm die“ speichert die
   zuletzt gespielte; „nein“/„weiter“ nächste.
6. **Nur der Inhaber kann es** (Passwort, Google-Anmeldung, Schlüssel eintippen): Jarvis öffnet die richtige Stelle
   (Einstellungen → passender Reiter, Feld fokussiert) und sagt in einem Satz, was zu tun ist.
7. **Riskantes bleibt Freigabe-Karte:** Löschen, Installieren, Senden, Herunterfahren. Nie per Geste.
- **Tests (`tests/selfCommands.test.ts`):** je Befehl mindestens 2 Formulierungen + 2 Sätze, die **kein** Befehl sind
  („Wie schnell ist ein Gepard?“). Plus Test, dass `einstellung_aendern` nur erlaubte Schlüssel/Werte annimmt.
- **Abnahme im Testbuild:** „Sprich langsamer“, „Zeig den Globus“, „Mini-Modus“, „Andere Stimme“ → Einstellung ändert
  sich (in settings.json des Testordners prüfen), Antwort ist ein Satz ohne Anleitung.

## Teil 3b: Jarvis versteht genau, was gesagt wird

- **Fantasie-Sätze verwerfen** (immer, lokal): „Danke fürs Zusehen/Zuschauen“, „Untertitel von …“, „Untertitel im Auftrag
  des ZDF“, „Bis zum nächsten Mal“ u. ä., wenn sie allein stehen oder am Ende angehängt sind (`src/main/whisper.ts`, eigene
  testbare Funktion). Stille vorne/hinten abschneiden. Sprache fest Deutsch, außer bewusst gewechselt.
  Wichtige Wörter vorgeben (Jarvis, Alex, Berlin, Pflege …) als Anfangs-Hinweis für whisper.
- **Online-Erkennung über Groq Whisper** (vorhandener Groq-Schlüssel) als **Option in „Erweitert“**:
  ⚠ Die Aufnahme geht an Groq. **Einschalten nur nach ausdrücklichem Ja des Inhabers** (hier anhalten und fragen).
  Grenzen des Gratis-Plans vorher auf der Groq-Seite prüfen und im Bericht nennen (nicht aus dem Gedächtnis).
- Erkannten Text kurz im Chat zeigen.
- **Abnahme:** 10 deutsche Testsätze als Audio (Windows-Stimme erzeugen, wie bei früheren Tests) → mindestens 9 richtig,
  kein angehängter Fantasie-Satz; 3 Aufnahmen reiner Stille → kein Text.

## Teil 3c: Eine klare, gleichbleibende Stimme

- Heute: `voicePerLang` = de: Piper Thorsten, en: Piper Alan, ru: Windows Pavel → bei falsch erkannter Sprache wechselt die
  Stimme. Neu: **eine feste Stimme für alles** (Standard), Wechsel je Sprache nur, wenn der Inhaber es einschaltet.
- **Vorlesen nur die Antwort:** Text vorher säubern (Überschriften, Listen, Links, Emojis, Klammern, Code, Pfade, Uhrzeit-
  Stempel, Systemmeldungen) – eigene Funktion mit Tests. **Gesprochen höchstens 2 Sätze**, Rest nur im Fenster.
- Hörproben liegen in `docs\hoerproben\`. Weitere Stimmen (Liste mit Größen im Verlauf: thorsten_emotional 73 MB,
  karlsson 60 MB, pavoque 60 MB) **nur nach Ja** herunterladen.

## Teil 3d: Zwei Hände überall · Teil 3e: Reden während der Arbeit

- Zwei-Hand-Steuerung (aus Testbuild `zwei-hand-zoom`) **Standard an**; Gesten-Hilfe zeigt beide Hände
  (Zoomen, Drehen, Verschieben). Bildrate messen; fällt sie unter 12 Bilder/s, automatisch auf eine Hand zurück.
- Längere Aufgaben im Hintergrund, kleine Aufgaben-Anzeige, „fertig“ in einem Satz (Grundstein für Schritt e im FAHRPLAN).

## Teil 4: Selbst-Reparatur

- Beim Start und alle 10 Minuten still prüfen (vorhandenen Selbsttest `runSelfTest` / `recovery` erweitern):
  - KI-Anbieter > 8 s ohne erstes Wort → nächster Anbieter, Modell für heute merken (siehe Teil 5).
  - Piper/whisper hängt → Prozess neu starten (gibt es teilweise schon in `recovery`).
  - Mikrofon/Kamera liefert nichts → neu verbinden.
  - `settings.json` beschädigt → letzte Sicherung laden, eine kurze Meldung.
- **Fehlerbericht statt Selbst-Umbau:** bei unerwarteten Fehlern Datei `%APPDATA%\Habibi Jarvis\fehlerberichte\JJJJ-MM-TT-HHMM.md`
  (Datenordner der App – die installierte App kann nicht in den Projektordner schreiben) mit: was passiert ist,
  letzte 40 Protokollzeilen (**ohne Schlüssel – vorhandene Schwärzung `redact` benutzen**), Version, Schritte.
  Im Status-Reiter Knopf **„Bericht für Claude Code kopieren“** → fertiger Text in die Zwischenablage.
- Jarvis ändert **nie** seinen Programmcode.

## Teil 6: Jarvis-Desktop fertig im neuen Design

`JarvisDesktop.tsx` / `desktop.css` auf `theme.css` umstellen; fehlende Teile aus `docs\design-referenz\VISION-3-ANSICHTEN.md`
(Ansicht 1) ergänzen; Wetter auch ohne eingestellten Ort sinnvoll anzeigen („Ort festlegen“ öffnet Allgemein).

---

## Fertig, wenn (jede Zeile mit Beleg im Bericht)

- [ ] Bildschirmfotos vorher/nachher: alle Fenster folgen Teil 1.
- [ ] Einstellungen: 6 Reiter + „Erweitert“; Liste alter Felder vollständig abgehakt.
- [ ] „Sprich langsamer“, „Zeig den Globus“, „Mini-Modus“, „Andere Stimme“ ändern die Einstellung, Antwort ohne Anleitung.
- [ ] Status zeigt „Alles in Ordnung“; 5 Testfragen: erstes Wort jeweils < 3 s (Protokollzeilen zeigen).
- [ ] Spracherkennung: ≥ 9 von 10 Testsätzen, kein Fantasie-Satz, Stille ergibt keinen Text.
- [ ] Eine feste Stimme; gesprochene Antworten höchstens 2 Sätze.
- [ ] Zwei Hände an, Gesten-Hilfe zeigt beide Hände.
- [ ] Alle Tests grün (bisher 656 + neue), Testbuild läuft, **nichts installiert**.
- [ ] `docs/UMBAU-STAND.md` aktuell.

**Danach:** 10-Zeilen-Bericht + Bildschirmfotos, **einmal** fragen: „Soll ich installieren?“ Erst nach Ja installieren
(Version erhöhen, PROJECT_STATUS/PHASES aktualisieren, nach Schlüsseln suchen, installierte Version vorher beenden).
