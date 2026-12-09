# Reparaturplan P1–P4 (Version 0.30.0) – wartet auf Freigabe
Stand 25.11.2026 · Grundlage: `docs/TESTBERICHT-2026-11-25.md` + Ursachenanalyse (nur gelesen und gemessen, nichts geändert)

---
## P1 – Sicherheit: Schlüssel-Reste im Protokoll
**Ursache (gefunden im Code):**
1. Sagt ein KI-Anbieter „Schlüssel falsch“, schickt er eine Fehlermeldung mit. OpenAI schreibt dabei Anfang und Ende des Schlüssels hinein
   („Incorrect API key provided: AQ.Ab8…4chA“).
2. Jarvis speichert diese Meldung **ungefiltert** als „Detail“ (`providers/errors.ts`) und schreibt sie ins Protokoll (`engines/context.ts:43`, `main.ts:669`).
3. Das Protokoll selbst (`logger.ts`) hat **keinen Filter**.
Betroffen: 4 Zeilen vom 24.11. (Gemini-Schlüssel stand im Feld „OpenAI-kompatibel“). Ganze Schlüssel stehen **nirgends** im Klartext:
settings.json ✅ sauber · secrets.json ✅ verschlüsselt (Windows-DPAPI) · Code ✅ sauber.

**Konfiguration geprüft:** Gemini ✅ Schlüssel gültig (…4chA) – aber **Tageskontingent heute aufgebraucht** (Hauptmodell nur ca. 20 Anfragen/Tag kostenlos) ·
Groq ✅ Schlüssel gültig (…anc9) – meldet heute wiederholt **„zu viele Anfragen“** (Grenze pro Minute/Tag im kostenlosen Tarif) ·
❌ Feld „OpenAI-kompatibel“ enthält den **Gemini-Schlüssel** → dort löschen.
*Ehrlicher Hinweis:* Meine Tests heute haben denselben Groq-Schlüssel benutzt (ca. 15 Anfragen) und können zum Groq-Limit beigetragen haben.

**Reparatur:**
- Ein zentraler **Schlüssel-Filter** (`shared/redact.ts`), der vor JEDEM Schreiben ins Protokoll läuft – auch für Fehler der Oberfläche und die Systemprüfung:
  Google (`AIza…`, `AQ.…`), Groq (`gsk_…`), OpenAI (`sk-…`), Anthropic (`sk-ant-…`), Google-Anmeldung (`ya29.…`, `1//…`, `GOCSPX-…`),
  „Bearer …“, `key=…` in Web-Adressen, Text nach „API key provided:“ → wird zu `[SCHLÜSSEL ENTFERNT]`.
- Zusätzlich schon an der Quelle: Fehlermeldungen der Anbieter werden gefiltert, bevor sie gespeichert werden.
- Automatische Tests mit echten Schlüssel-Formen (erfundene Beispielwerte) – auch dass normale Wörter NICHT verschwinden.
- **Vorhandene Protokolle bleiben unverändert.** Auf Wunsch (eigene Zustimmung): die 4 alten Zeilen maskieren, vorher Sicherungskopie.

**Anleitung: Schlüssel erneuern und sicher eintragen** (erledigen Sie selbst – ich gebe nie Schlüssel ein):
1. **Groq:** https://console.groq.com/keys öffnen → anmelden → beim alten Schlüssel **Löschen (Revoke)** → **„Create API Key“** → Namen „Jarvis“ → Schlüssel **kopieren** (wird nur einmal gezeigt).
2. **Gemini:** https://aistudio.google.com/apikey → **„API-Schlüssel erstellen“** → kopieren. Den alten Schlüssel (endet auf …4chA) dort **löschen**, weil Teile davon im Protokoll standen und er früher im Chat stand.
3. In Jarvis: ⚙ Einstellungen → **Schlüssel** → beim Anbieter **„Aus Zwischenablage einfügen“** (so steht der Schlüssel nirgends sichtbar) → „Testen“ → muss ✅ zeigen.
4. Feld **„OpenAI-kompatibel“** → **„Löschen“**.
5. Danach Zwischenablage leeren (z. B. irgendein Wort kopieren). Schlüssel nie in Chats, E-Mails oder Dateien schreiben.

---
## P2 – Geschwindigkeit, Speicher, Leerlauf
### a) Offline-KI braucht 60–130 s
**Messung (Ihr Laptop, Ollama qwen3.5:4b):** kurze Frage (24 Wortteile) → **3,4 s** · lange Eingabe (~1 500 Wortteile) → **67 s nur zum Einlesen** (≈ 22 Wortteile/s). Antworten schreiben geht schnell (~30 Wortteile/s).
**Ursache:** Nicht das Modell, sondern **wie viel Text Jarvis mitschickt**:
1. Bis zu **30 Nachrichten Verlauf**, aufgefüllt bis zur vollen Fenstergröße (4 096 Wortteile, `fitToContext`) + Zusatzdaten (Kalender, Gmail-Hinweise, Erinnerungen …).
2. Die **Uhrzeit steht in Zeile 2** der Anweisung → der Text ändert sich jede Minute → Ollama kann das bereits Eingelesene **nie wiederverwenden** und liest jedes Mal alles neu.
3. Zusätzlich: Speicher knapp (s. c).

**Reparatur:**
- Offline eigene, **kurze Anweisung** (~150 statt ~400 Wortteile) und nur die **letzten 6 Nachrichten**; Fenster 2 048.
- Uhrzeit und Zusatzdaten **ans Ende** (zur letzten Frage) → der gleichbleibende Anfang wird von Ollama wiederverwendet (Folgefragen deutlich schneller).
- **Groq „zu viele Anfragen“:** erst kurz warten und nochmal versuchen (höchstens ~8 s, wie Groq es vorgibt), statt sofort zur langsamen Offline-KI zu springen; online ebenfalls weniger Verlauf mitschicken (spart Groq-Kontingent).
- Anzeige im Chat: „Online-Kontingent aufgebraucht – antworte offline (langsamer)“.
- **Erwartung** (wird nach dem Umbau gemessen, keine Garantie): erstes Wort offline ca. **10–20 s** statt 60–130 s.
- *Nicht Teil dieses Plans:* kleineres Offline-Modell (wäre ein Download → eigene Zustimmung).

### b) Arbeitsspeicher
**Messung:** frei nur **0,5–1,4 GB von 15,6 GB**; Windows-Auslagerung fast voll (**1,5 GB frei von 35 GB**).
Größte Verbraucher: Ollama-Modell **4,6 GB** (solange geladen) · 42 Edge-WebView-Prozesse **3,6 GB** (Apps wie ChatGPT ×2, Claude, Perplexity, Discord, VS Code) · Jarvis **1,1 GB** (alle Teile).
**Empfehlung:** nicht benötigte Apps schließen, wenn Sie offline arbeiten. Jarvis warnt bereits bei wenig Speicher; zusätzlich: Ollama-Modell nach 5 min wieder entladen (ist eingestellt ✅).

### c) Piper: 31 Zeitüberschreitungen
**Ursache (Protokoll + Code):** Die Fehler kommen in **Blöcken** (z. B. 18 gleichzeitig um 11:29). Jarvis bestellt bei langen Antworten **alle Sätze auf einmal**;
Piper rechnet sie nacheinander. Die 30-s-Grenze läuft aber **ab der Bestellung**, nicht ab Arbeitsbeginn → Satz 12, 13, 14 … laufen ab, obwohl Piper gesund ist.
Danach springt jedes Mal die Windows-Stimme ein (Stimmenwechsel mitten in der Antwort).
**Reparatur:** höchstens **2 Sätze im Voraus** bestellen; Zeitgrenze ab Arbeitsbeginn (Hilfsprozess meldet „fange an“). Test: lange Antwort (20 Sätze) → 0 Zeitüberschreitungen.

### d) Prozessor im Leerlauf (5 % des ganzen Prozessors)
**Messung je Teil (15 s, Leerlauf, Globus sichtbar):** Oberfläche **25 %** + Grafik **25 %** eines Kerns → der **Globus zeichnet 144 Bilder/s** (Bildschirm-Takt), auch wenn nichts passiert ·
„Hey Jarvis“-Wächter 0–6 % · Piper-Hilfsprozess zeitweise bis 100 % eines Kerns (nur beim Sprechen erklärbar – wird beim Umbau genauer gemessen).
**Reparatur – braucht Ihre ausdrückliche Entscheidung, weil Globe.tsx bisher tabu ist:**
- **Variante A (empfohlen):** in Globe.tsx **nur eine Bildraten-Grenze** einbauen (30 Bilder/s in Ruhe, 60 bei Sprache), sonst nichts – Aussehen bleibt gleich. Erwartung: Leerlauf ca. ein Drittel.
- **Variante B:** Globe.tsx unverändert lassen; stattdessen den 3D-Kern als Standard nehmen (ist schon begrenzt).

---
## P3 – Erinnerung „bestätigt“, aber nicht gespeichert
**Ursache:** Erinnerungen entstehen nur als **Karte, die die KI erzeugt** (danach Klick „Erinnerung speichern“ → erst dann steht sie in `reminders.json`).
- **Online** (heute nochmal geprüft): ✅ korrekt – Karte erscheint, Text sagt ehrlich „vorbereitet … bitte bestätigen“, ohne Klick 0 gespeichert.
- **Offline** (kleines 4B-Modell): ❌ erzeugt **keine Karte**, schreibt aber „das habe ich für dich festgehalten“ – trotz der Regel „Behaupte nie …“.

**Reparatur:**
1. **Erinnerungen ohne KI erkennen** (wie die Einkaufsliste): „Erinnere mich morgen um 9 Uhr an …“, „in 20 Minuten …“, „am Freitag um 14 Uhr …“, „jeden Tag um 8 …“
   → sofort die Karte, online wie offline, ohne Wartezeit. Unklare Sätze gehen weiter an die KI.
2. **Ehrlichkeits-Wächter:** Behauptet eine KI-Antwort „gespeichert/festgehalten/eingetragen/notiert“, ohne dass etwas gespeichert wurde → deutlicher Hinweis
   „⚠ Noch NICHT gespeichert“ (und die Behauptung wird nicht vorgelesen).
3. Die Bestätigung „Erinnerung gespeichert …“ kommt **nur noch nach dem Speichern und erneutem Nachlesen** in der Datei (Eintrag wirklich da).
4. Test online und offline: Karte erscheint · ohne Klick nichts gespeichert · nach Klick genau 1 Eintrag · Bestätigungstext stimmt.
Die Zustimmung per Klick bleibt (Ihre Regel „Aktionen nur nach Zustimmung“).

---
## P4 – Dateisuche
**Ursache:** „Suche in meinen Dokumenten nach Rechnung“ → Suchwörter **„Dokumenten“ + „Rechnung“**. Die Füllwort-Liste kennt „Dokumente“, aber nicht „Dokument**en**“.
Alle Suchwörter müssen gleichzeitig passen (UND) → es werden nur Dateien gefunden, in denen auch „Dokumenten“ vorkommt → **unvollständige Ergebnisse**.
**Reparatur:** Füllwörter mit allen Endungen (Dokument/e/en/s, Datei/en, Ordner/n, meinen/meiner, auf dem Laptop/PC/Computer …) · Ergebnis zeigt
„gesucht nach: Rechnung“ · findet die strenge Suche nichts, zweiter Versuch mit dem wichtigsten Wort · Tests mit 20 typischen Sätzen.

---
## Reihenfolge, Umfang, Risiken
| Schritt | Dateien | Risiko | Gegenmaßnahme |
|---|---|---|---|
| P1 Filter | neu `shared/redact.ts`; `logger.ts`, `errors.ts` | Filter verschluckt normalen Text | Tests mit normalen Sätzen |
| P3 Erinnerungen | neu `shared/reminderParse.ts`; `main.ts`/`App.tsx` (Ablauf) | falsche Uhrzeit erkannt | Karte zeigt Zeit **vor** dem Speichern; Tests mit 30 Sätzen |
| P2a Offline-KI | `providers/index.ts`, `main.ts` (Anweisung, Verlauf), `router.ts` (Groq warten) | Offline-Antworten kennen weniger Verlauf | nur offline gekürzt; online unverändert lang (bzw. leicht gekürzt) |
| P2c Piper | `tts.ts`, `piper.ts` | Pausen zwischen Sätzen | Messung Lücke zwischen Sätzen |
| P2d Globus | **nur mit Entscheidung A/B** | – | Prüfsumme/Vergleich vorher–nachher |
| P4 Suche | `shared/docsearch.ts` | andere Treffer als bisher | Tests |
- Vorher Sicherung (Git-Tag), nichts installieren, nichts löschen, Protokolle unverändert. Am Ende: alle Tests + echte App + Bericht, Version 0.30.0.
