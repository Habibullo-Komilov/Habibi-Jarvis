# Stand Profi-Umbau (Auftrag: docs/AUFTRAG-PROFI-UMBAU.md)

Sicherungen: Tag `habibi-desktop-vor-profi-umbau`, danach `habibi-desktop-profi-teilN`.

| Teil | Stand | Notiz |
|---|---|---|
| 5 Fehlkonfiguration | ✅ Code | `providerAuto` (Standard an) in `ai.ts` → Groq zuerst; Wächter 8 s (Recherche 25 s); Modell hängt 2× → heute übersprungen (`quota`); Ollama nur bei OFFLINE vorladen. **Messung < 3 s im Testbuild noch offen.** |
| 1 Design | ✅ Code | `src/renderer/theme.css` (nach styles.css geladen): Farben, eine Schrift, kein text-shadow, 8-px-Raster, Knöpfe 36 px; Handfenster + Desktop angepasst. Foto-Prüfung im Testbuild offen. |
| 2 Einstellungen | ✅ Code | 7 Reiter links (Allgemein, Stimme, Aussehen, Hände & Kamera, Konten, Status, Erweitert); Hilfetexte nur per ⓘ; Status-Kopf mit „Automatisch reparieren“ (`system:autoRepair`); goldene Zierstriche entfernt; OpenRouter-Hinweis bei Auto-Anbieter aus. Fotos im Testbuild `profi-umbau` geprüft. |
| 3 Selbst erledigen | ✅ Code | `shared/selfCommands.ts` (Allow-Liste `SELF_SETTINGS`, 8 Tests): Stimme reihum/Frau/Mann, schneller/langsamer, lauter/leiser, Vorlesen an/aus, Farbe, Globus/Kern, Name, Wohnort, Anbieter/automatisch, Tastenkürzel, Hey Jarvis, Gesprächsmodus, Kamera erlauben/sperren (nie einschalten). Läuft in `App.tsx` vor der KI. KI-Regel „handle selbst, keine Anleitung“ in `providers/index.ts`. Abweichung: kein eigener Eintrag im Fähigkeiten-Register, weil die Stimmenliste nur in der Oberfläche bekannt ist. |
| 3b Erkennung | ✅ Code + gemessen | `stripPhantoms` (angehängte/alleinstehende Untertitel-Sätze, reiner Dank danach), Sprache fest (neuer Schalter `sttAutoLang` in Erweitert, Standard aus), Anfangs-Hinweis „Hallo Jarvis.“. Hörtest mit echter whisper-Erkennung und Windows-Stimme Hedda: **9/10 richtig** („Word“→„World“ falsch), **3/3 Stille → kein Text**. Groq-Online-Erkennung **nicht gebaut** – braucht erst ein Ja des Inhabers (Aufnahme ginge an Groq). |
| 3c Stimme | ✅ Code | Schalter `voiceFixed` (Standard an: immer Stimme der Hauptsprache) und `speakShort` (Standard an: höchstens 2 Sätze vorlesen) im Reiter Stimme; `cleanForSpeech` entfernt Pfade, Links, Tabellen, Klammern, Zeitstempel, Listen-Nummern (Tests). Keine neuen Stimmen geladen. |
| 3b+ Groq-Erkennung | ✅ Code | Inhaber-Ja 27.11. `src/main/groqStt.ts` (whisper-large-v3-turbo), Schalter `sttGroq` in Erweitert (Standard aus), offline bleibt Rückfall, 429 → für heute aus. Grenzen laut Groq-Seite: 25 MB/Datei, 20/min, 2 000/Tag, 28 800 Audio-s/Tag (Seite nennt das als Developer-Basis – Gratis-Werte im Konto prüfen). |
| 4 Selbst-Reparatur | ✅ Code | `src/main/selfRepair.ts` (Tests): kaputte settings.json → neueste gültige Sicherung (+ Meldung), Selbsttest alle 10 min startet „Hey Jarvis“ neu, unerwartete Fehler → `fehlerberichte\JJJJ-MM-TT-HHMM.md` (geschwärzt, max. 1 je 10 min), Knopf „Bericht für Claude Code kopieren“ im Status-Reiter. |
| 3d/3e Hände, Hintergrund | ✅ Code | Zwei Hände Standard an (`handTwoHands` true), unter 12 Bilder/s 5 s lang → automatisch eine Hand + Hinweis. Hilfetext nennt Zoomen/Drehen mit zwei Händen. Hintergrund-Anzeige: „JARVIS ARBEITET · N s · DU KANNST WEITER REDEN“ in der Statuszeile ab 3 s. Nicht im echten Kamera-Test geprüft. |
| 6 HUD + Modi | ✅ Code + Fotos | `JarvisDesktop.tsx` + `hud.css` nach `soll/desktop.html` (Bühne 1920×1080, skaliert), `shared/hudMode.ts` (Tests): Normal/Fokus/Warnung/Notfall nach Lage oder „Jarvis, Notfall“/„Lernmodus“/„alles gut“, Ton bei Notfall, ein Satz bei Warnung, 112-Hinweis (Jarvis ruft nie an). Mitte: Drahtgitter-Kugel (auch in der normalen Ansicht statt Lichtpunkten). Fotos aller 4 Modi aus Testbuild. |

**Messung (Testbuild profi-final3, Kopie der gespeicherten Schlüssel, danach gelöscht):** erstes Wort 512 / 485 / 403 ms über Groq (vorher 41,7 s).

**Abweichungen vom Soll-Bild (begründet):** Reiter links zeigen die eingestellten Programme (Chrome, Explorer, Word, PowerPoint) statt WhatsApp/VS Code – änderbar. Kleine Zusatzknöpfe „Einstellungen“/„Normale Ansicht“ oben rechts (sonst kein Weg zurück). Kein Platzhalter-Text in der Mitte. Musikzeile ohne Titelanzeige („Medien“). „Vertrauensperson benachrichtigen“ noch nicht eingerichtet; „Akku-Sparmodus“ öffnet nur Einstellungen. Gesichts-Hologramm folgt mit Foto.

**Nächster Schritt:** Inhaber entscheidet über Installation; danach FAHRPLAN p (Handy) bzw. o.

**Neuer Wunsch (27.11.):** Aussehen nach `docs/design-referenz/soll/` (Metall-HUD, Modi Normal/Fokus/Warnung/Notfall, Gesichts-Hologramm). Inhaber 27.11.: alles in dieser Sitzung, Teil 6 = neuer HUD-Look nach `SOLL-VORLAGE.md`, Mitte Drahtgitter-Kugel.


## 0.36 – Reparatur nach Test des Inhabers (28.11.2026)
| Punkt | Stand | Beleg |
|---|---|---|
| Sprechen | ✅ | Ursache: Python las den Text im Windows-Zeichensatz → Umlaute als Zeichensalat (`asciiJson` + UTF-8 im Piper-Hilfsprozess). Neu `shared/speechText.ts` (Uhrzeiten, Einheiten, Abkürzungen, Listen, Pfade, englische Namen). Rücktest echte Piper-Stimme → whisper: 9/10 fast gleich. |
| Hören | ✅ | Groq-Erkennung einmalig eingeschaltet (`sttGroqMigrated`), offline Rückfall; Wortliste für Groq; Verhörer-Korrektur „Öffne World“ → „Öffne Word“; Pause bis Satzende 1,5 s; automatischer Pegel an. |
| Präsentation/Word | ✅ | `shared/office.ts`, `main/office.ts` (eigenes PPTX/DOCX ohne Zusatzmodule), Dokumente\Jarvis; mit echtem PowerPoint und Word ohne Reparatur geöffnet. |
| PC-Befehle | ✅ | `shared/pcCommands.ts`, Freigabe-Karte, Bestätigen per Klick (erst nach 1 s) oder „Ja“; loses „Ja“ ohne offene Frage geht nicht mehr an die KI. Im Test nie ausgeführt. |
| 20 Sprachbefehle | ✅ 20/20 | Audio (Windows-Stimme Hedda) → echte Groq-Erkennung → App. Erster Lauf 19/20 („Öffneveld“), danach behoben. |
| Ansichten | ✅ | Reiter „Stimme“ und Mini-Fenster nach Soll-Bild umgebaut; Desktop wie 0.35. |


## 0.37 – Hören mit dem echten Mikrofon (Auftrag `docs/AUFTRAG-HOEREN.md`, 28.11.2026)
| Schritt | Ergebnis |
|---|---|
| 1 Bestandsaufnahme | 0.36 installiert, Groq an und gültig (0,3–0,8 s). **Viele kurze Befehle wurden als „nicht angesprochen“ verworfen.** Neu: Protokoll pro Äußerung (Gerät, Dauer, Vorlauf, Pegel, Erkennung, Text, Ergebnis) – ohne Ton, Text geschwärzt. |
| 2 Mikrofon-Kette | Ein Mikrofon (Qualcomm Aqstic Array, Standard), 48 kHz, keine Lücken (5 s → 4,95 s ab erstem Block), Umrechnung auf 16 kHz stimmt. **Mikrofon öffnen dauert 1,3 s.** **Pegel-Automatik hob Rauschen 20-fach** (Ø 0,056 statt 0,0027). Windows: Studio Effects „Voice Clarity“ vorhanden (nicht verändert). **Testbuilds bekommen von Windows kein Mikrofon** („Permission denied by system“), installierte App und Entwickler-Start schon. |
| 3 Akustischer Selbsttest | Über Lautsprecher → echtes Mikrofon: Lauf 1 etwa 12/20 Befehle, Jarvis-Stimme 10/10; Lauf 2 mit laufender Sendung im Hintergrund deutlich schlechter. **Ursache: Hintergrund-Gespräche im Raum** (Aufnahmen 8–31 s, Befehl mit fremden Sätzen vermischt). Ziel 18/20 mit diesem Hintergrund nicht erreicht. |
| 4 Behoben | Pegel-Automatik aus + eigener Ausgleich (max. 8-fach); Mikrofon bleibt im Gespräch offen; Rückspeicher 4 s (Satzanfang nach „Hey Jarvis“/im Gespräch); bekannte Befehle gelten immer als angesprochen; Befehls-Satz aus Gemisch herausgefiltert; Höchstdauer 12 s (Gespräch) / 30 s (Knopf); kurze Wörter („Ja“) nicht mehr verworfen; Sprach-Isolation an; fremde Schrift (Isländisch) verworfen; Verhörer „Spär“ → „Sperr“. |
| 5 Assistent | „Mikrofon einrichten“ (Einstellungen → Stimme oder „Jarvis, richte das Mikrofon ein“): 8 Sätze, wechselt Isolation an/aus je Mikrofon, speichert die beste, zeigt „N von 8 verstanden – eingestellt“. Probelauf über Lautsprecher: Ablauf funktioniert. |
| 6 Vorlese-Runde | **1 von 8** (28.11., 14:55). Groq antwortete jedes Mal in 0,3–0,4 s; Aufnahmen 4–9 s, Pegel normal (Spitze 0,15–0,29, Ø 0,011–0,034), Vorlauf 0 ms. **9 von 13 Versuchen kamen als leerer Text** – unklar, ob Groq leer lieferte oder ein Filter (stripPhantoms/fixMishears/assessTranscript) löschte → seit 0.37 steht der **Rohtext vor den Filtern** im Protokoll („Spracherkennung über Groq: … Rohtext …“). Akzent: „Járvis öffnir vorn“. RAM des Laptops 90 %. |


## ▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 28.11.2026, 15:05)
**Installiert: 0.37.0** (alle Hör-Verbesserungen oben). Installer 0.32–0.37 liegen in `release\`. Sicherungen: Tags `habibi-desktop-hoeren-*`. Nichts committet. 695 Tests grün.
Wichtig: **Testbuilds aus `build-test\` bekommen von Windows KEIN Mikrofon** – für Mikrofon-Tests den Entwickler-Start nehmen:
`node_modules\electron\dist\electron.exe "<Projektordner>"` mit `JARVIS_USERDATA=<Kopie aus %APPDATA%\Habibi Jarvis: Local State, secrets.json, settings.json>` (Kopie danach löschen).

### Offen – Reihenfolge des Inhabers
1. **Hören (Wünsche 28.11.):**
   1. Protokoll aller 8 Sätze mit Rohtext VOR Filtern auswerten (neue Vorlese-Runde nötig; Rohtext wird seit 0.37 geloggt).
   2. Rohtext da, aber Filter verwirft → im Assistenten **keine Filter**, im Alltag Filter lockern.
   3. Aufnahme leer/zu kurz → Rückspeicher auch im Assistenten (Vorlauf war 0 ms), niedrigere Startschwelle, länger zuhören, mehr Pegel.
   4. Sprache bei Groq UND offline fest Deutsch (Groq bekommt „de“, außer `sttAutoLang`; whisper prüfen).
   5. **Neu „Drücken zum Sprechen“:** Mikrofon-Knopf/Taste gedrückt halten = aufnehmen (sichere Alternative zu „Hey Jarvis“).
   6. Prüfen, ob der Ton bei 90 % RAM stockt; falls ja: Ollama und andere Speicherfresser nur bei Bedarf laden.
   7. Assistent meldet erst ab **6 von 8** „eingestellt“, sonst „noch nicht gut, nochmal?“.
   Danach Inhaber die 8 Sätze nochmal vorlesen lassen (Ziel ≥ 7 von 8).
2. **Offline-Modus prüfen:** Betriebsart OFFLINE → Präsentation, Word-Ausarbeitung (beide über Ollama), Öffne Word, Lautstärke, PC-Befehl mit Karte, Notfall/alles gut, Liste, Stimme ändern. Tabelle ✓/✗, Fehler beheben. (`text.ts` `ask()` nutzt bereits Ollama, wenn online nichts geht – noch nicht getestet.)
3. **Warteschlange:** Aufträge, die Internet brauchen (E-Mail, Wetter, Web-Suche), offline merken und automatisch erledigen, sobald wieder online; dann melden „Ich habe X nachgeholt.“
4. Jarvis soll **unabhängig von Claude Code** laufen (ist er: läuft lokal, Groq/Gemini/Ollama).

### 28.11., 15:10 – Hören Teil 2 begonnen
- Zweite Vorlese-Runde in 0.37: **im Protokoll noch nicht vorhanden** (0.37 lief erst seit 15:04, keine Aufnahme). Neu eingebaut: Zeile „Aufnahme-Format“ (WAV-Kopf, Hz, Bit, Kanäle, Länge, Spitze) für jede Live-Aufnahme; mit `JARVIS_STT_SAVE=1` werden die letzten 2 Aufnahmen in `<userData>\stt-debug\` gespeichert (nach Auswertung löschen).
- Testlauf dafür: Entwickler-Start mit echten Daten (`JARVIS_USERDATA=%APPDATA%\Habibi Jarvis`, installierte App vorher beenden).

### 28.11., 15:20 – Vorlese-Runde 2 ausgewertet → 0.37.1
- Format der Live-Aufnahme **einwandfrei** (RIFF/WAVE, 16 kHz, 16 Bit, Mono, 4–7 s, Spitze 0,3–0,6). Groq lieferte **nie leeren Text**.
- **Ursache:** Groq (whisper-large-v3-turbo) schrieb die Aussprache des Inhabers nordisch („Fahr den kompjútar herundar“, „Sprík bíta“, „Við vilja svetta morgun“); mein Isländisch-Filter **löschte** einen ganzen Satz. Ergebnis 4/8.
- **Gegenprobe:** dieselben Live-Aufnahmen offline (whisper small, Deutsch fest): „Fahr den Computer herunter.“ 95 %, „Mein Name ist Habibulo.“ 94 % → Aufnahmen danach gelöscht.
- **Behoben (0.37.1):** Groq-Modell whisper-large-v3; schreibt Groq nordische Buchstaben, nimmt Jarvis die Offline-Erkennung; fremde Buchstaben werden umgewandelt statt gelöscht; Assistent speichert erst ab 6 von 8 („noch nicht gut – nochmal?“).
- **Noch offen (Hören):** Drücken-zum-Sprechen, Ton bei 90 % RAM prüfen, Rückspeicher im Assistenten, unscharfes Erkennen bekannter Befehle. Danach neue Vorlese-Runde (Ziel ≥ 7/8).


## ▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (aktuell, Stand 28.11.2026, 16:05) – ersetzt die älteren Hinweise oben
**Installiert: 0.37.1.** Sicherung: Tag `habibi-desktop-v0.37.1`. Installer 0.32–0.37.1 in `release\`. 695 Tests grün. Nichts committet.

**Womit es losgeht:**
1. **Hören abschließen (kurz):** Vorlese-Runde im Mikrofon-Assistenten von **0.37.1** ist noch NICHT gemacht (im Protokoll seit 0.37.1 keine „Einrichtung“-Zeilen). Inhaber bitten: Einstellungen → Stimme → Mikrofon einrichten. Protokoll prüfen: Zeilen „Aufnahme-Format“, „Spracherkennung über Groq … Rohtext“, „Groq-Ergebnis nicht deutsch geschrieben – nehme Offline-Erkennung“. Ziel ≥ 6–7 von 8.
   Alltags-Beobachtung 0.37.1 (14:43): „Hey Jarvis, Notfall. Es ist Programmier geworden …“ → Befehl kam an, aber **Hintergrund-Gespräche im Raum** werden mit aufgenommen (Aufnahmen bis 12 s). Offene Hör-Punkte: Drücken-zum-Sprechen, Ton bei 90 % RAM prüfen, Rückspeicher im Assistenten, unscharfes Erkennen bekannter Befehle, Unsinn wie „Eure Eure Eure“ verwerfen.
2. **Dann FAHRPLAN-Reihenfolge „ab 28.11.2026“:** p) Handy-Jarvis mit Notfall-Hilfe → Präsentationen/Word → E-Mail + Abos → Lernmodus → o, q, r, s, u.

**Bewusst NICHT installiert (Entscheidung 28.11.):** fremde Jarvis-Projekte aus GitHub/Hugging Face (samit0714 ohne Lizenz; hadad/JARVIS 15 B zu groß für 16 GB; Projekte mit Claude-/Fish-Audio-Pflicht kosten Geld; Python-Pakete/Modelle nur nach einzelnem Ja). Nur Ideen übernehmen, eigener Code.

### 28.11. abends – Block „Limit nutzen“
- **1 Hören ✅:** Keine neue Vorlese-Runde in 0.37.1 vorhanden. Neu: **strenger Hör-Modus** (`hearStrict`, Standard an): im Gespräch nur erster Satz nach „Hey Jarvis“, Name, bekannter Befehl oder kurze Antwort (≤ 5 Wörter) auf Jarvis' Frage – Fragen/Bitten ohne Namen (Fernseher, andere Personen) werden ignoriert. **Strg+Alt+M** (global) = sprechen ohne Weckwort. „Eure Eure Eure“-Unsinn wird verworfen. Test: 5 echte Hintergrund-Sätze aus dem Protokoll → alle ignoriert (Unit-Test); kein neuer Lautsprecher-Test (Limit).
- **2 Präsentationen ✅:** Erst Gliederung (Karte „GLIEDERUNG PRÜFEN“ + „Ja“/Klick „Erstellen“), dann Folien. Vorlagen im HJ-Stil: **Pflege/Schule** (dunkelblau, Cyan/Orange) und **Business** (anthrazit, Gold) – Wahl automatisch nach Thema. Feste 8 Folien (Titel + 7), höchstens 6 Zeilen, **Sprechernotizen** auf jeder Folie, letzte Folie **Quellen** mit sichtbarem Prüfhinweis (KI kann Bücher erfinden). Test „Asthma bronchiale in der Pflege“ mit echter KI: 8 Folien, PowerPoint-Prüfung jeder Folie: kein abgeschnittener Text, keine Überlappung, Notizen vorhanden.
- **3 Notfall-Taktgeber ✅:** `shared/cpr.ts` (gemeinsam, später Handy-Jarvis) + `CprOverlay.tsx`. „Jarvis, Wiederbelebung“ → Takt 110/min mit Klickton, großer Zähler, Zeit seit Beginn, oben immer „112 angerufen? Die Leitstelle leitet dich an.“, Notfall-Modus rot. „Jarvis, Notfall-Protokoll“ / „notiere …“ → Uhrzeit + Ereignis, nur lokal (`%APPDATA%\Habibi Jarvis\notfall-protokoll.txt`), Namen werden entfernt. „Alles gut“ / „Takt aus“ beendet. **Ansagetexte = ENTWURF** (`CPR_TEXTS.approved = false`, sichtbar markiert) bis zur Freigabe durch den Inhaber mit Praxisanleitung. Test in der App: 12 Schläge in 6 s (= 110/min), Protokoll ok.
- **4 Handy-Jarvis Bestand ✅ (nichts installiert):** `habibi-mobile\app` = Expo-App (Expo SDK 58, React Native 0.88, 7 Tests grün), Sprache über expo-speech, Schlüssel in expo-secure-store. Auf dem Laptop vorhanden: Node.js, Android Studio, Android-SDK (0,7 GB: platform-tools mit adb, Build-Tools 36/37, Plattform android-36.1), 33,5 GB frei.
  **Fehlt – Weg A (empfohlen, ohne Laptop-Installation):** „Expo Go“ aus dem Play Store auf dem Handy (kostenlos; Größe laut Play Store prüfen, ca. 100 MB) → `npx expo start` am Laptop, gleiches WLAN, QR-Code scannen. Ob Expo Go Version 58 unterstützt, vor dem Test prüfen.
  **Fehlt – Weg B (eigene APK-Datei auf dem Laptop bauen):** Java JDK 17 für ARM64 (z. B. Microsoft Build of OpenJDK, kostenlos, ca. 190 MB) · Android NDK + CMake über den SDK-Manager (kostenlos, ca. 1,5–2 GB) · ca. 3–5 GB Gradle-Zwischenspeicher beim ersten Bau. Größen sind Schätzungen – vor dem Download auf der Herstellerseite prüfen.
  **Weg C:** EAS Build (Expo-Cloud) – kostenloses Kontingent, braucht ein Expo-Konto (nur nach Ja).
- **Version 0.38.0 gebaut** (`release\Habibi-Jarvis-Setup-0.38.0-arm64.exe`, noch NICHT installiert – der Inhaber installiert nach dem Schließen der laufenden Version). 702 Tests grün.

### 29.11. – Block „selbst testen + Prüfliste“
- **1 ✅** Sprech-Taste jetzt **Strg+Alt+Umschalt+Leertaste**, änderbar unter Einstellungen → Allgemein („Prüfen und übernehmen“: bekannte Office-Belegungen + Windows-Belegung). Gemessen: Strg+Alt+Leertaste ist in Word „Vorlesen“ (Word-Abfrage `FindKey`), Strg+Alt+M „Kommentar“. Echter Tastendruck-Test in Word/PowerPoint/Edge nicht möglich (Windows ließ die Fenster nicht nach vorne – Tasten landeten im Claude-Fenster). Quellen: nur noch Zeilen mit https-Link, der vor dem Bauen erreichbar ist; sonst „Quellen bitte ergänzen“ (erfundene Bücher haben keinen Link → fallen weg).

- **0.38.1/0.38.2 Tests mit installierter Version** → Ergebnisse und Vorfall siehe `docs/PRUEFLISTE.md`. **Vorfall 18:59:** Kürzel mit Leertaste hat die Herunterfahren-Karte bestätigt, Laptop fuhr herunter → in 0.38.2 behoben (nur echter Mausklick bestätigt, Leertaste/Enter in Kürzeln verboten, neue Taste Strg+Alt+Umschalt+J). Ein/Aus-Befehle künftig NUR im Testmodus testen.

## ▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 28.11.2026, 19:30) – ersetzt alle älteren Hinweise oben
**Installiert: 0.38.2** · 706 Tests grün · Sicherung Tag `habibi-desktop-v0.38.2-sicherheit` (+ spätere) · Prüfliste: `docs/PRUEFLISTE.md`.
**Handy:** Nächste Woche bekommt der Handy-Jarvis eine **eigene APK-Datei**, damit er auch ohne laufenden Laptop geht. Die Downloads (Java JDK 17 ARM64, Android NDK + CMake) gibt der Inhaber dann frei.

**Offen nach Wichtigkeit:**
1. **Notfall:** „Jarvis, Notfall“/„Wiederbelebung“ mit echter Stimme prüfen; Ansagetexte vom Inhaber freigeben lassen; dann Handy-Jarvis (APK) mit Notfall-Hilfe (Anruf auf Zuruf, Lautsprecher, Takt aus `shared/cpr.ts`, Standort ans Büro).
2. **Hören:** Vorlese-Runde (8 Sätze) mit echter Stimme in 0.38.2; Drücken-zum-Sprechen (Taste halten); Ton bei 90 % RAM prüfen, Ollama nur bei Bedarf.
3. Offline-Modus-Test + Warteschlange für Online-Aufträge.
4. E-Mail + Abo-Übersicht (erst nur lesen).
5. Lernmodus Medikamente/Krankheiten.
6. Programme bedienen (UI Automation) + „aktualisiere dich“, ZEHEN-Ideen, Gemini Live, 3D-Lernmodelle, Gesten-Effekte/-Anzeige.
**Regeln für Tests:** Herunterfahren/Neustart/Sperren/Papierkorb NIE mit der echten Version bestätigen; Office-Programme nie hart beenden.

## ▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 28.11.2026, 19:45) – ersetzt alle älteren Hinweise oben
**Installiert: 0.38.3** · 711 Tests grün · Sicherung Tag `habibi-desktop-v0.38.3` · Prüfliste: `docs/PRUEFLISTE.md`.

**Neu in 0.38.3 (Sicherheit nach dem Vorfall 18:59):**
- **Herunterfahren, Neustart, Abmelden erst nach 30 Sekunden** (`shared/powerCountdown.ts`, Unit-Tests). Nach der Bestätigung zeigt Jarvis
  den ganzen Bildschirm mit Sekunden-Zähler und großem Knopf **ABBRECHEN**. „Stopp“, „Abbrechen“, „Nein“, „Halt“ oder ein Satz mit „nicht“
  brechen ab (Vorrang vor allen anderen Befehlen), ebenso die Esc-Taste. Abbrechen geht immer, auch per Tastatur. Bestätigen geht weiter nur per Stimme oder echtem Klick.
- Im Testmodus (`JARVIS_SMOKE=1`) läuft der Countdown, am Ende wird nur protokolliert. Getestet am 28.11.: Countdown startet (Zähler 30 → 28),
  „Stopp“ bricht ab (Protokoll „Countdown abgebrochen: shutdown (Stimme: Stopp)“), Klick auf ABBRECHEN bricht ab („Klick echt d=1 p=mouse“).
  Ablauf nach 30 s nur als Unit-Test geprüft (im App-Test hat der Inhaber jedes Mal selbst auf ABBRECHEN geklickt).
- **„Notfall“ robuster:** Erkannt werden jetzt auch „Jarwis/Javis, Notfal“, „Not fall“, „das ist ein Notfall“, „Notfall bitte/jetzt“, „Notruf“
  und der zweimal gemessene Verhörer „JARVIS neutral“ (nur direkt nach dem Weckwort). Kein Fehlalarm bei „Notfall aus“, „Notfall-Protokoll“ oder langen Fragen.

**Offen nach Wichtigkeit:**
1. **Selbsttest des Inhabers auswerten** (stand um 19:45 noch nicht im Protokoll): 8 Sätze im Mikrofon-Assistenten, „Hey Jarvis“ → „Jarvis, Notfall“ (rot?) → „Alles gut“,
   „Jarvis, Wiederbelebung“ → „Alles gut“, Strg+Alt+Umschalt+J in Word/PowerPoint/Edge mit „Wie spät ist es?“ (Dokument darf sich nicht ändern).
2. Ansagetexte Taktgeber freigeben lassen; Handy-Jarvis (APK) mit Notfall-Hilfe.
3. Hören: Drücken-zum-Sprechen, Ton bei 90 % RAM. 4. Offline-Test + Warteschlange. 5. E-Mail + Abos. 6. Lernmodus. 7. Rest aus FAHRPLAN.
**Regeln für Tests:** Herunterfahren/Neustart/Abmelden **nie mit der echten Version** – nur im Testmodus oder per Unit-Test. Office-Programme nie hart beenden.

### 28.11., 19:45 – Auswertung „Selbsttest des Inhabers“
- Im Protokoll (`%APPDATA%\Habibi Jarvis\jarvis.log`) steht seit dem Start von 0.38.3 (19:40) **keine Äußerung des Inhabers**:
  kein „Hey Jarvis“, keine „Einrichtung“-Zeilen (Mikrofon-Assistent, `micSetupResult` fehlt in settings.json), keine Tastenkürzel-Aufnahme,
  kein neuer Eintrag in `notfall-protokoll.txt` (letzter 19:18 = Test mit Windows-Stimme). Vor 19:40 nur Tests mit der Windows-Stimme.
- Gegenprobe 19:44 mit der installierten 0.38.3 (Windows-Stimme über Lautsprecher): „Hey Jarvis“ erkannt (0,597), Aufnahme + Groq-Erkennung + Antwort ok
  → Mikrofon und Weckwort funktionieren. Die Windows-Stimme wird weiter verhört („Hey Jaris. Ich nehme was Feminismus.“) – Aussagekraft nur mit echter Stimme.
- **Nichts geändert, kein neuer Build.** Selbsttest muss mit der laufenden 0.38.3 wiederholt werden; danach auswerten.
- Hinweis für die Auswertung: Ein Druck auf Strg+Alt+Umschalt+J wird nur indirekt protokolliert (über „Aufnahme-Format“/„Äußerung“) – ohne Aufnahme bleibt er unsichtbar.
- 19:45: erneut „Selbsttest gemacht“ gemeldet – im Protokoll seit 19:44 nur Nachlauf der Gegenprobe (Geräusch „Eure Eure Eure“ verworfen, Gespräch nach 6 s beendet). Keine Äußerung des Inhabers, keine Einrichtung, kein Notfall. Nichts geändert, kein Build.

## ▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 28.11.2026, 19:57) – ersetzt alle älteren Hinweise oben
**Installiert: 0.38.4** · 711 Tests grün · Sicherung Tag `habibi-desktop-v0.38.4`.

**Selbsttest des Inhabers 19:48–19:50 (Protokoll ausgewertet):**
- **Mikrofon-Assistent: 8 von 8 verstanden** (2. Runde; Ähnlichkeit 90–100 %, gespeichert in `micSetupResult`). 1. Runde davor: 5 von 8 (Anfang „Päckchen“, „Öffne Word“ 14 %, „Spiele später …“ 69 %).
- **Fehler gefunden:** Während der Einrichtung hörte der normale Jarvis mit („Hey Jarvis“ durch den Satz „Jarvis, öffne Word“) und führte die Testsätze aus:
  Word geöffnet, Gliederung „Dekubitus“ gebaut und Präsentation erstellt (Bestätigung nicht protokolliert, wahrscheinlich Klick auf „Erstellen“), Name auf „Alex“ gesetzt,
  „Fahrt den Computer herunter“ wurde als „nicht angesprochen“ ignoriert.
  **Behoben in 0.38.4:** Solange der Assistent offen ist, ignoriert Jarvis „Hey Jarvis“, die Sprech-Taste und jeden gehörten Satz (Protokoll „… während der Mikrofon-Einrichtung ignoriert“);
  ein laufendes Gespräch wird beim Öffnen beendet. Klick auf „Erstellen“ einer Gliederung wird jetzt protokolliert.
  Nur Typprüfung/Tests; Live-Gegenprobe mit Windows-Stimme gescheitert (verhört „Richte“ → „Schalte“, Assistent ging nicht auf) – Prüfung mit echter Stimme offen.
- **Nicht im Protokoll:** „Jarvis, Notfall“, „Jarvis, Wiederbelebung“, Strg+Alt+Umschalt+J in Word/PowerPoint/Edge → noch zu testen.

## ▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 28.11.2026, 20:25) – ersetzt alle älteren Hinweise oben
**Installiert: 0.39.0** · 718 Tests grün · Sicherung Tag `habibi-desktop-v0.39.0`. Inhaber 20:00: „Es funktioniert alles“ (Notfall, Wiederbelebung, Taste in Office/Edge selbst geprüft).

**Neu in 0.39.0 – Wege und Fahrten, Stufe A (`shared/travel.ts`, Tests `tests/travel.test.ts`), 0 €, ohne Schlüssel:**
- „Wie komme ich nach Hannover (mit dem Fahrrad / zu Fuß / mit dem Auto)“, „Wann fährt der nächste Zug nach …“, „Welcher Bus fährt zum …“ →
  Google Maps (offizielle Maps URLs, `travelmode` transit/bicycling/walking/driving) mit Abfahrtszeiten. Start = Standort; „von zu Hause“ = Heimadresse; „von Berlin“ = Ort.
- „Wo ist …“, „Zeig mir <Adresse> auf der Karte“, „Such Bahnhofstraße 5, Berlin“ → Ort in Google Maps. „Öffne Google Maps“, „Öffne bahn.de“.
- „Meine Adresse ist …“ → Heimadresse (`settings.homeAddress`, nur lokal). Sie geht nur bei „von zu Hause“ als Start an Google.
- „Ich fahre morgen um 8 mit der S5 nach Hannover“ → Erinnerungskarte 30 Min. vor Abfahrt (gespeichert erst nach Klick/„Ja“).
- Fragen zu Fahrplan, Verspätung, Mitnahme (Fahrrad, E-Scooter …), Barrierefreiheit (Rollator, Rollstuhl, Aufzug) → Groq-Websuche mit Pflicht zur offiziellen Quelle
  und Hinweis „vor der Fahrt dort prüfen“.
- Hauptprozess öffnet nur `https://www.google.com/maps/(search|dir)/?api=1…` und `https://www.bahn.de/` (`travel:open`); im Testmodus nur protokolliert.
- Geprüft: Testmodus der installierten 0.39.0 – 7 Sätze richtig erkannt und beantwortet; Maps-Link im eingebauten Browser (Cookies abgelehnt) zeigt „Mein Standort nach Hannover“ mit ÖPNV-Verbindungen.

**Stufe B (offen, braucht Live-Daten):** Gemerkte Fahrt automatisch überwachen (Verspätung/Ausfall melden). Quellen geprüft 28.11.:
db-rest abgeschaltet; Transitous nur für freie, nicht-kommerzielle offene Projekte; DB API Marketplace (OpenBoards / RIS::Boards u. a.) – Preis/Anmeldung nicht lesbar,
Inhaber müsste sich selbst anmelden; gtfs.de Realtime frei (CC BY-SA 4.0, ohne Gewähr, Beta), braucht große Fahrplandaten → Download nur nach Ja.

## ▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 28.11.2026, 20:37) – ersetzt alle älteren Hinweise oben
**Installiert: 0.40.0** · 723 Tests grün · Sicherung Tag `habibi-desktop-v0.40.0`. Neu installiert mit Ja des Inhabers: `leaflet@1.9.4` (BSD-2) + `@types/leaflet`.

**Neu in 0.40.0 – Karte im Jarvis-Fenster (`components/MapPanel.tsx`, `shared/geo.ts`, Tests `tests/geo.test.ts`):**
- Unten links, bleibt stehen bis „Karte aus“/✕. „Zeig die Karte“, „Karte groß/klein“, Knopf ⛶. „Wo ist …“ zeigt den Ort jetzt NUR in dieser Karte;
  „Wie komme ich nach …“ zeigt Karte + öffnet Google Maps (Abfahrtszeiten). Knopf „Weg“ öffnet die Route in Google Maps.
- Karte: OpenStreetMap-Kacheln (Richtlinie: Quellenangabe sichtbar, eigene Kennung `HabibiJarvis/<v>` per Header, kein Offline-/Massen-Download), CSP erlaubt nur `tile.openstreetmap.org`.
- Ziel: Nominatim (≤ 1 Anfrage/s, Zwischenspeicher, eigene Kennung) über `travel:geocode`.
- Eigener Standort: **Windows-Standortdienst** über PowerShell (`System.Device`, ca. 6 s, Genauigkeit 70–100 m gemessen), weil Chromium in Electron keinen Standort liefert
  (Fehlercode 2). Rückfall: Heimadresse → Wetter-Ort → Hinweis. Koordinaten bleiben lokal; Standort-Freigabe nur fürs Hauptfenster.
- Ziehen/Zoomen: Maus, Mausrad, Handsteuerung (eine Hand = Mauszeiger/Ziehen, zwei Hände = Zoom über `viewBus`). **Hand-Zoom nicht mit echter Kamera getestet.**
- Geprüft: Entwickler-Start und installierte 0.40.0 im Testmodus – Ziel „Bahnhof Berlin“ gefunden, Standort ok, 3 Kartenelemente, groß/klein, Kacheln geladen; Foto karte-gross2.png (Notizordner, enthält Standort – nicht weitergeben).

**Nächste Schritte (Reihenfolge Inhaber):** 2) „Jarvis, wo bin ich?“ mit Kamera (Foto nur nach Ja an Gemini, keine Personen erkennen) → 3) Verspätungsmeldungen über DB OpenBoards
(kostenlos laut DB-Seite, 10 Anfragen/s, nur Züge; Inhaber meldet sich selbst an: bahn.de-Konto → Anwendung → Client-ID + API-Schlüssel → OpenBoards abonnieren), Busse später über gtfs.de.

## ▶▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 28.11.2026, 20:41) – ersetzt alle älteren Hinweise oben
**Installiert: 0.41.0** · 726 Tests grün · Sicherung Tag `habibi-desktop-v0.41.0`.

**Neu in 0.41.0 – „Jarvis, wo bin ich?“ / „Was siehst du?“ (`shared/lookAround.ts`, Tests `tests/lookAround.test.ts`):**
- Öffnet das vorhandene Kamera-Fenster sichtbar (● LIVE) mit Frage „Wo bin ich?“ bzw. „Was siehst du?“. Nur wenn die Kamera in den Einstellungen erlaubt ist (beim Inhaber: an).
- Foto erst nach Klick „Foto an Jarvis“ oder „Ja“ per Stimme (Ereignis `jarvis-camera-shoot`), „Nein“ schließt die Kamera. Foto geht an Gemini wie bisher (offline-Rückfall bleibt).
- Unsichtbare Anleitung: Umgebung wie ein Mensch beschreiben (Gebäude, Schilder, Farben, Materialien), Personen NIE erkennen/beschreiben, nichts erfinden;
  bei „Wo bin ich?“ Schilder lesen, Ort schätzen, letzte Zeile „ORT: …“ → Jarvis zeigt den Ort in der Karte und bietet den Weg an („Wie komme ich zum Bahnhof“).
- Geprüft: Unit-Tests, Testmodus (Befehl erkannt; ohne Kamera-Erlaubnis klare Antwort, Kamera bleibt aus). **Mit echter Kamera/Gemini NICHT getestet** – absichtlich,
  damit die Kamera nicht ohne Wissen des Inhabers angeht. Inhaber testet selbst.

**Nächste Schritte:** Inhaber testet Karte + „Wo bin ich?“ mit echter Stimme/Kamera → Verspätungsmeldungen über DB OpenBoards (Inhaber meldet sich an) → Busse über gtfs.de.

## ▶▶▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 28.11.2026, 21:00) – ersetzt alle älteren Hinweise oben
**Installiert: 0.41.1** · 728 Tests grün · Sicherung Tag `habibi-desktop-v0.41.1`.
- Test des Inhabers 0.41.0 ausgewertet: „Wo bin ich?“ lief (Gemini 503 → Ersatzmodell, Ort unbekannt), Route mit Adresse ok; Folgesätze nicht verstanden → **behoben in 0.41.1**
  („da hin“ = letztes Ziel, „Zeig es mir“, „von … nach …“, „Herr/Ha Jarvis“, ß-Wortgrenze). Karte fragte Standort alle 2 Min. dreifach ab → jetzt 1× pro Öffnen (gemessen).
- **Neue große Wunschliste geordnet:** `docs/WUNSCHLISTE-28-11.md` (1 Notfallkontakte/Kontakte/Notizen/Kalender → 2 Kamera-Auswahl & Hände → 3 Hören → 4 Stimmen →
  5 Präsentationen/Downloads → 6 Design → 7 Bilder → 8 Selbsthilfe). Nicht gebaut wird: fremde Gespräche heimlich auswerten (§ 201 StGB), Kopie der Film-JARVIS-Stimme,
  Jarvis ändert eigenen Programmcode.

## ▶▶▶▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 29.11.2026, 11:05) – ersetzt alle älteren Hinweise oben
**Installiert: 0.42.0** · 731 Tests grün · Sicherung Tag `habibi-desktop-v0.42.0`.

**Neu in 0.42.0 – echte Stimmen zur Auswahl (Wunschliste Punkt 4, vorgezogen auf Wunsch des Inhabers):**
- Einstellungen → Stimme → „+ Weitere Stimmen“: 11 Piper-Stimmen echter Sprecher (`shared/piperCatalog.ts`, aus dem offiziellen `voices.json`):
  Deutsch Thorsten (hoch), Thorsten emotional, Kerstin, Karlsson, Pavoque, Ramona; Britisch Alan, Northern English, Cori (hoch), Alba, Jenny.
- „▶ Hörprobe“ vor dem Download (offizielle MP3 ~100 KB von rhasspy.github.io/piper-samples). „⬇ Laden“ → zweiter echter Klick „Ja, laden (63 MB)“ →
  Download von huggingface.co/rhasspy/piper-voices mit Fortschritt, **MD5-Prüfung**, Ablage in `%LOCALAPPDATA%\HabibiJarvis\piper\voices`, mind. 1 GB Reserve. Nur Katalog-Stimmen.
- **Behoben:** Piper sprach bisher immer fest Thorsten/Alan – jetzt mit genau der gewählten Stimme (Stimm-Kennung statt nur „de“/„en“); alle installierten Stimmen werden angezeigt.
- Neuer Schalter **„Butler-Stil“** (ruhig, höflich, „Sehr gern.“/„Erledigt.“) – keine Nachahmung der Film-Stimme.
- Geprüft im Testmodus: Katalog 11, Hörprobe 110 KB ok, Download im Test nur protokolliert, fremde Namen abgewiesen, Sprechen mit Kennung ok, nicht installierte Stimme abgelehnt;
  Foto der Galerie. **Nicht getestet:** echter Download (macht der Inhaber per Klick), Hörprobe hörbar (nur Daten geprüft).

**Danach:** Wunschliste Punkt 1 (Notfallkontakte, Kontakte, Notizen, Kalender) – siehe `docs/WUNSCHLISTE-28-11.md`.

## ▶▶▶▶▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 29.11.2026, 11:55) – ersetzt alle älteren Hinweise oben
**Version 0.43.0** · 738 Tests grün · Sicherung Tag `habibi-desktop-v0.43.0`. Inhaber hat am 29.11. alle 9 Katalog-Stimmen geladen (alle MD5 ok); ausgewählt ist noch Thorsten.

**Neu in 0.43.0 – Wunschliste Punkt 1 (`shared/personal.ts`, `main/personal.ts`, Tests `tests/personal.test.ts`):**
- **Kontakte & Notfallkontakte**, verschlüsselt (DPAPI) in `%APPDATA%\Habibi Jarvis\personal.enc` (kein Klartext – geprüft).
  Sprache: „Füge Mama als Notfallkontakt hinzu, Nummer 0151 …“ → Prüf-Karte (Nummer in Gruppen) → „Ja“/Klick speichert. E-Mail diktierbar („punkt“, „at“, „minus“).
  „Wer sind meine Notfallkontakte?“, „Ruf Mama an“ (tel: → Windows Smartphone-Link, Anruf dort bestätigen), „Schreib eine E-Mail an …“ (mailto-Entwurf, Senden nur per Klick).
  Einstellungen → **Kontakte & Notizen**: eintippen, ändern, löschen (mit Rückfrage).
- **Notfall-Modus**: rotes Feld oben rechts „112 – ruf selbst an“ + Vertrauenspersonen mit „📞 Anrufen“/„✉ E-Mail“ (nur echter Mausklick).
- **Notizen**: „Notiere …“/„Merk dir, dass …“ → Notiz; im Notfall weiter ins Notfall-Protokoll (geprüft). „Lies meine Notizen“. Löschen nur in den Einstellungen.
- **Eigener Kalender**: „Trag morgen um 10 Uhr Zahnarzt ein“ → Karte → „Ja“ → Termin + Erinnerung 30 Min. vorher; erscheint im Termine-Feld und bei Kalenderfragen
  (zusammen mit Google-iCal, falls verbunden). Google-Eintragen bleibt optional (braucht Cloud-Projekt).
- Geprüft im Testmodus (eigener Testordner): Kontakt-Karte + Ja, Liste, Notiz, Termin + Ja, Notfall-Feld mit Mama, Anruf nur protokolliert, Notfall-Notiz im Protokoll,
  Kalender enthält eigenen Termin. **Nicht getestet:** echter Anruf über Smartphone-Link, echtes Mailprogramm, Sprache mit echter Stimme.

**Nächste Punkte (Wunschliste):** 2 Kamera-Auswahl (Laptop statt Handy) & Hände/Globus → 3 Hören → 5 Präsentationen/Downloads → 6 Design → 7 Bilder → 8 Selbsthilfe/Wunschliste-Funktion.

## ▶▶▶▶▶▶▶▶▶▶▶▶ STAND 03.12.2026, 21:25 – bitte zuerst lesen
- **Installiert und laufend: 0.45.5** (Start im Protokoll 03.12., 20:16). Versionen **0.44.0 (30.11., 16:49) bis 0.45.5** wurden in einer **anderen Sitzung** gebaut
  (Installer 0.45.3–0.45.5 in `release\`, 0.45.5 vom 30.11., 23:35). Dazu gibt es **hier keine Doku und keine Sicherung** – Inhalt unbekannt, bitte in jener Sitzung nachtragen.
- Die 0.43.0-Teile (Kontakte, Notfallkontakte, Notizen, eigener Kalender: `shared/personal.ts`, `main/personal.ts`, `PeoplePanel.tsx`) sind im Code noch vorhanden.
- 29.11.–03.12.: Diese Sitzung war durch einen defekten Coucou-Hook (Git Bash fehlte) blockiert; Sicherung 0.43.0 kam deshalb nie zustande.
- Neue Sicherung des jetzigen Arbeitsstands (inkl. 0.45.5-Code): Tag `habibi-desktop-stand-2026-12-03`.

### Versionshinweise 0.44.0 – 0.45.5 (nachträglich aus dem Code ermittelt, 03.12.2026)
Quelle: Vergleich Sicherung `v0.42.0` ↔ `stand-2026-12-03`. Gebaut in einer anderen Sitzung (30.11.), dort nicht dokumentiert; **nicht** einzeln getestet.
- **Lern-Fenster** (`LearningPanel.tsx`): Pflege-Lernthemen Atemnot, Brustschmerz, Bewusstseinsstörung, Neurologie/Schlaganfall, Infektionskrankheiten, Erste Hilfe
  (Symptome, Warnzeichen, Lernpunkte) – ohne Dosierungsangaben (geprüft). Öffnet per Sprachbefehl (App.tsx).
- **Werkzeuge-Übersicht** (`ToolsAgentPanel.tsx`): Gesprächsverlauf, Gmail, Kalender, Kontakte, Aufgaben & Notizen mit Status (LOKAL/KONTO NÖTIG) und Beispielbefehl; Knopf im Jarvis-Desktop.
- **3D-Gesicht-Hologramm** (`HoloFace3D.tsx`, Three.js) im Jarvis-Desktop.
- **Designstil** in Einstellungen → Aussehen: Hologramm-Zentrale / Minimal dunkel / Hell (`settings.designStyle`); Kalender-Bereich „einfache Verbindung“ (Text).
- Viel neues CSS (`hud.css`, `theme.css`, `tools-agent.css`, `styles.css`).
- Werkzeug-Dateien eines Agenten-Tools (Ruflo/claude-flow): `.claude-flow/`, `.swarm/`, `.agents/`, `.mcp.json` (startet `npx ruflo` nur auf Anfrage, kein Schlüssel darin).
- **Speicher:** 4 komplette Programm-Kopien im Projektordner (`release-0.44`, `release-0.45`, `release-0.45.1`, `release-0.45.2`, je ~660 MB = 2,6 GB) –
  verstößt gegen die Speicherregel (max. 2 Testbuilds, nur in `build-test\`). **Nicht gelöscht** – Entscheidung des Inhabers nötig (Papierkorb).
- Hinweis: Eine Sicherung hatte diese Kopien versehentlich mitgenommen (+2 GB im Git-Speicher) – korrigiert, Sicherung ohne `release-*` neu angelegt.
- 03.12., 21:40: Mit Ja des Inhabers `release-0.44`, `release-0.45`, `release-0.45.1`, `release-0.45.2` **in den Papierkorb** verschoben (wiederherstellbar).
  Platz wird erst frei, wenn der Inhaber den Papierkorb leert. `release\` (Installer) unverändert.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 03.12.2026, 22:10) – ersetzt alle älteren Hinweise oben
**Version 0.46.0** (auf 0.45.5 aufgebaut, selbstständig gebaut – Inhaber unterwegs, Freigabe „installieren ohne fragen“) · 742 Tests grün · Sicherung `habibi-desktop-v0.46.0`.
- **Kamera-Fenster nimmt die Laptop-Kamera** („Wo bin ich?“, „Foto an Jarvis“): gleiche Wahl wie die Handsteuerung (`pickCamera`, Handy-/virtuelle Kameras übersprungen,
  feste Wahl in Einstellungen → Hände & Kamera → „Kamera (Hände und Fotos)“). Protokollzeile „Kamera-Fenster: <Name>“. **Nicht mit echter Kamera getestet** (Kamera nie ohne Inhaber).
- **Wunschliste**: „Jarvis, merk dir als Wunsch: …“, „Ich wünsche mir, dass …“, „Lies meine Wünsche“ → `%APPDATA%\Habibi Jarvis\wuensche.md` (Klartext, für Claude Code).
  Jarvis bietet bei „kann ich nicht“ an, den Wunsch zu notieren. **Nächste Sitzung: wuensche.md lesen.**
- **Schalter „Sprache automatisch erkennen“** jetzt auch in Einstellungen → Stimme (`sttAutoLang`, wirkt auf Groq).
- Geprüft im Testmodus (eigener Testordner): Wunsch speichern/vorlesen, „Merk dir, dass …“ bleibt Notiz, Notfallkontakte-Abfrage.

### 04.12.2026 – Absturz-Untersuchung → 0.46.1
- Befund: Oberfläche „oom“ am 03.12. 15:39 nach **~3 Tagen ohne Neustart** (seit 30.11. 23:40); Jarvis lud sich selbst neu (vorhandene Rettung). „killed“ 18:49 = von außen beendet.
  Laptop oft nur 2–3 GB frei von 16 GB. Kein eindeutiges Leck im Code gefunden (30 Ansichtswechsel stabil, Audio/Zeitgeber werden aufgeräumt; Ollama hält Modell nur 5 Min.).
- Vorbeugung in **0.46.1**: (1) Protokoll alle 30 Min. „Messung: Speicher Jarvis … · Oberfläche … · frei … · Laufzeit … h“ → Verlauf auswerten, falls wieder.
  (2) `shared/freshen.ts`: Oberfläche lädt nach 24 h Laufzeit neu, nur bei 30 Min. Ruhe und ohne Notfall/Takt/Countdown/Karte/Kamera/Gespräch (Chatverlauf bleibt).
  (3) Globus/Kern/Gesicht geben den WebGL-Kontext beim Schließen sofort frei (`forceContextLoss`). 744 Tests grün; Testmodus: 30 Wechsel ok.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 04.12.2026, 16:45) – ersetzt alle älteren Hinweise oben
**Version 0.47.0** · 752 Tests grün · Sicherung `habibi-desktop-v0.47.0`.
- **Präsentationen nach Wunsch** (`shared/officeWishes.ts`): „… über Dekubitus für Azubis mit 6 Folien, Schwerpunkt Prophylaxe“ → Folienzahl (4–16), Zielgruppe, Schwerpunkt gehen an die KI.
  Gliederung per Sprache ändern, bevor gebaut wird: „Lösch Folie 3“, „Folie 4 soll heißen …“, „Tausch Folie 2 und 3“ (sofort, ohne KI), „Füge eine Folie über … hinzu“,
  „Mehr Folien“, „Kürzer“, „Neue Gliederung“ (neue Gliederung mit KI). Getestet mit echter KI (Schlüsselkopie danach gelöscht): 6 Folien wie gewünscht, Löschen/Umbenennen ok.
- **Globus/Kern per Sprache** (`shared/globeCommands.ts`): „Dreh den Globus nach links/rechts“, „Globus größer/kleiner“, „Zoom rein/raus“ – gleicher Kanal wie die Zwei-Hand-Geste. Getestet (Testmodus).
  Handsteuerung selbst NICHT mit Kamera getestet (Inhaber).
- **Fehler gefunden: Offline-Gehirn defekt.** Ollama 0.40.18: `lib\ollama` (llama-server) fehlt → jede Offline-Antwort scheitert (seit spätestens 01.12.); Modell qwen3.5:4b ist vorhanden.
  Jarvis meldete fälschlich „Modell nicht installiert“ → jetzt richtige Meldung („Programm Ollama ist unvollständig … neu installieren“), Test `tests/ollamaBroken.test.ts`.
  **Reparatur = Ollama neu installieren (Download ollama.com) – wartet auf Ja des Inhabers.**
- **04.12., 16:58: Offline-Gehirn repariert** (mit Ja des Inhabers): Ollama **0.40.21** offiziell neu installiert (OllamaSetup.exe 2,03 GB von github.com/ollama/ollama,
  Signatur gültig „Ollama Inc.“). Erster Versuch brach ab (Fehler 5), weil Jarvis Ollama automatisch neu startet → Jarvis + Ollama kurz geschlossen, dann ok.
  `llama-server` wieder da, Modell qwen3.5:4b (3,1 GB) unverändert, Test „Antworte nur mit: ok“ → „ok“. Jarvis 0.47.0 neu gestartet, Selbsttest: alles bereit.
  Installer liegt noch im Notizordner (`scratchpad\ollama-dl`, 2 GB) – wird mit dem Notizordner aufgeräumt.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 04.12.2026, 17:10) – ersetzt alle älteren Hinweise oben
**Version 0.48.0** · 755 Tests grün · Sicherung `habibi-desktop-v0.48.0`. Anlass: Foto des Inhabers vom Jarvis-Desktop (0.47.0).
- „Systemwerte werden geladen …“ / „–“: Foto direkt nach dem Neustart; erster Abruf wartete ~5 s auf den Windows-Helfer. Jetzt kommen CPU/RAM/Festplatte sofort,
  Netzwerk/Papierkorb beim nächsten Abruf (3 s). Festplatte beschriftet „C: belegt“.
- Kopfzeile zeigte fest „Version 1.0“ → echte Version.
- Papierkorb: am 04.12. 16:41 im Jarvis-Desktop per echtem Klick geleert (damit sind die 4 alten Programm-Kopien endgültig weg). Bestätigungen im Desktop
  werden jetzt protokolliert („PC-Freigabe … per Klick (Jarvis-Desktop)“).
- Antwort „welchen Lärm du meinst?“: Jarvis wurde 16:35 durch **Klatsch-Erkennung** (Geräusch) geweckt und beantwortete „What's the noise?“ aus dem Raum.
  Jetzt gilt nach Klatschen der erste Satz NICHT automatisch als angesprochen (nur Name/Befehl); nach „Hey Jarvis“ unverändert. Protokoll unterscheidet jetzt
  „Aufgeweckt („Hey Jarvis“)“ / „Aufgeweckt (Klatschen)“ (vorher stand immer Klatschen). Test `tests/clapWake.test.ts`.
- Fähigkeiten: „Kamera“ öffnet das sichtbare Kamera-Fenster („Was siehst du?“), „Notiz“ liest die Notizen vor.

### 04.12.2026, 17:15 – „Schneller antworten“ → 0.49.0
- Messung aus dem Protokoll (≈500 Äußerungen): Spracherkennung Groq Median 0,44 s, erstes Wort der Antwort 0,52 s – schnell. Größter Posten: feste Stille am Ende
  der Aufnahme (Gespräch 1,5 s, Knopf/Taste 1,8 s). Aufnahmen meist 3–8 s, 23× bis zur 12-s-Grenze (Hintergrundgeräusche).
- Neu (`shared/speechTiming.ts`): Stille am Ende 1,0 s (Gespräch) / 1,2 s (Knopf/Taste). Schalter **„Mehr Zeit zum Sprechen“** (Einstellungen → Stimme, `morePause`) = alte Werte.
- Piper lädt beim Start die **gewählte** deutsche Stimme vor (vorher immer Thorsten → erster Satz mit anderer Stimme langsamer).
- Lautsprecher-Messung nach Installation nicht möglich (Mikrofon-Pegel 0,001 – Lautsprecher vermutlich leise/stumm; Windows-Einstellung nicht verändert).
  Inhaber testet mit eigener Stimme; schneidet Jarvis ab → „Mehr Zeit zum Sprechen“ einschalten.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ NÄCHSTE SITZUNG HIER WEITERMACHEN (Stand 04.12.2026, 17:40) – ersetzt alle älteren Hinweise oben
**Version 0.50.0** · 760 Tests grün · Sicherung `habibi-desktop-v0.50.0`. Neue Wunschliste: `docs/WUNSCHLISTE-04-12.md` (Punkt 1 erledigt).
- **Speicher-Assistent** (`shared/storage.ts`, `main/engines/storage.ts`, `components/StoragePanel.tsx`, Tests `tests/storage.test.ts`):
  „Jarvis, räum meinen Speicher auf“ / „Was belegt meinen Speicher?“ / „Mach Platz“ oder Fähigkeit „Speicher“ im Jarvis-Desktop.
  Zeigt C: frei/belegt, Papierkorb, Temp, Offline-Gehirn, Speicherkarte, große geschützte Bereiche (nur Info, „mind.“ bei Zeitgrenze), größte eigene Ordner,
  alte Downloads/Installer, größte Dateien (≥100 MB), größte Apps. Durchsuchen nur lesen (~12 s).
  Aktionen nur per echtem Klick + Rückfrage: „Papierkorb“ (shell.trashItem), „Zeigen“, „Auf Karte X:“ (Kopie nach `X:\Jarvis-Archiv\…`, Größe + Prüfsumme,
  erst dann Original in den Papierkorb), „Windows-Aufräumen öffnen“ (ms-settings:storagesense), „Apps deinstallieren (Windows)“.
  Nie angeboten: AppData, source\repos, .ollama, .claude, .ssh, OneDrive, node_modules, .git, Systemdateien, fremde Benutzer.
- Getestet im Testmodus: Suche vollständig, Programm-Klick ignoriert, Papierkorb nur protokolliert, geschützte Datei abgelehnt. **Nichts gelöscht/verschoben.**
  Speicherkarte: am 04.12. keine erkannt → „Auf Karte“-Knopf erscheint, sobald eine steckt (nicht mit echter Karte getestet).

### 04.12.2026, 17:47 – Dokumente & Briefe → 0.51.0 (Wunschliste 04.12. Punkt 2 + Teil von 3)
- **Brief per Kamera**: „Jarvis, lies diesen Brief“ / „Scann den Brief“ / „Erklär mir diesen Bescheid“ → sichtbare Kamera, Foto erst nach „Ja“ an Gemini,
  Antwort in der Briefe-Struktur (Worum geht es, einfach erklärt, Frist/Betrag/Aktenzeichen, was tun, Antwort anbieten).
- **Briefe-Hilfe erweitert** (`letterInstructions`): Abschnitt „Deine Rechte (allgemein)“ mit Quelle + „keine Rechtsberatung im Einzelfall“ + passende Stellen
  (Verbraucherzentrale, Beratungshilfe Amtsgericht, Sozialberatung Caritas/Diakonie/AWO, Mieterverein, ver.di/Pflegeschule, Lohnsteuerhilfeverein/Steuerberater).
  Angebot: Antwort als Word-Datei oder E-Mail-Vorschlag (Senden nur per Klick). Auslöser erweitert (Nachricht, Kommentar, „meine Rechte“, „darf mein Chef …“).
- **Chat-Nachrichten/Kommentare**: `isChatReplyHelp` + `CHAT_REPLY_HELP` → Erklärung inkl. Unterton + genau 3 Vorschläge (freundlich/sachlich/bestimmt);
  nicht mehr fälschlich E-Mail-Diktat. Getestet mit echter KI (Beispieltexte, Schlüsselkopie gelöscht): Mahnung → Struktur + Rechte + Fristkarte; Kollegin-Nachricht → 3 Vorschläge.
- 765 Tests grün (`tests/letters051.test.ts`); `stability.test.ts` einmal zeitabhängig fehlgeschlagen, beim 2. Lauf grün. Sicherung `habibi-desktop-v0.51.0`.

## 0.52.0 – Excel & Profi-Flyer (04.12.2026)
- **Excel nach Bedarf:** „Erstelle eine Excel-Tabelle für meinen Dienstplan“ → KI liefert Tabelle, Jarvis baut echte .xlsx (eigener ZIP-Bauer, keine Zusatzmodule): Kopfzeile farbig und fixiert, Filter, Zahlen als Zahlen, Euro-Format, Summenzeile mit echter Formel (SUM), `fullCalcOnLoad`. Eigene Summenzeilen der KI werden durch die Formel ersetzt. „1 727,75“ wird als Zahl erkannt.
- **Profi-Flyer:** „Gestalte einen Flyer zum Thema …“ → A4-PDF + Bild (PNG 900×1275) in Dokumente\Jarvis, PDF öffnet sich. Drei Stile (Pflege/Business/Fest), Platzhalter in [eckigen Klammern] statt erfundener Kontaktdaten, keine Dosierungen. Erzeugung im unsichtbaren Fenster ohne Skripte und ohne Internet (eigene Sitzung).
- Dateien werden nie überschrieben („(2)“ usw.). Im Testmodus landen sie in `<Testordner>\Dokumente-Test`.
- Geprüft: 771 Tests grün; mit echter KI getestet (Excel in Excel geöffnet, Formeln und fixierte Kopfzeile bestätigt; Flyer-Bild angesehen); Schlüssel-Kopie danach gelöscht. Installiert als 0.52.0.

## 0.53.0 – Lernen PFK (04.12.2026)
- Ausbildungs-Zentrum neu: Quiz (5 Fragen, Antwort per Stimme „B“ oder Klick, mit Erklärung), Karteikarten mit Lernkartei (Fach 1–5, fällige Karten wiederholen), Fallbeispiele mit Bewertung, Pflegeplanung üben (6 Schritte, Rückmeldung je Schritt), Probeprüfung (10 gemischte Fragen), Lernstand und „Was soll ich heute lernen?“ (learn.json, nur auf diesem PC).
- Sicherheit: Dosierungen werden entfernt, Namen/Geburtsdaten anonymisiert, keine Bettgitter/Fixierung als Lösung, Hinweis auf Lehrbuch/Praxisanleitung.
- Geprüft: 788 Tests grün; echter KI-Test aller Modi inkl. Sprachbefehl und Antwort „B“; Schlüssel-Kopie gelöscht. Noch nicht mit echter Stimme getestet.

## 0.53.1 – Lernen PFK nachgebessert (04.12.2026)
- Diktat ins Fallbeispiel/Pflegeplanung klappt jetzt auch im strengen Hörmodus (nur solange ein Antwortfeld offen ist, nie automatisch abgeschickt); Echo-Schutz prüft den zuletzt vorgelesenen Lerntext.
- KI-Anweisung: keine Bettgitter/Fixierung als empfohlene Lösung – mit echter KI geprüft (2 Quiz Sturzprophylaxe: 0-mal als richtig).
- Geschützte Bindestriche der KI (U+2011, gemessen) werden in Lerntexten zu „-“ (Vorlesen, Suchen).
- 789 Tests grün; Schlüssel-Kopie nach den Tests gelöscht.

## 0.54.0 – Zuhören reparieren (04.12.2026)
Anlass (Inhaber): Jarvis hört nicht bis zum Ende, redet dazwischen, fragt nach – Gedanke weg. Gemessen: 1,0 s Stille beendete die
Aufnahme, höchstens 12 s; Folgestücke ohne „Jarvis“ fielen weg (25× „nicht angesprochen“).
- **Satzstücke zusammenkleben** (`shared/listenFlow.ts`): Stücke mit kurzer Pause (≤ 2,5 s) sind ein Gedanke; war ein Stück angesprochen, gilt die ganze Kette.
- **Unfertige Sätze abwarten**: endet der Satz auf „und“, „weil“, „zum Beispiel“, nur „Jarvis“ …, wartet Jarvis bis 4,5 s auf die Fortsetzung (Kasten „… ich höre weiter zu“) und sendet dann alles zusammen. Trennbare Verben („Mach das Licht aus“, „Hör zu“) zählen nicht als unfertig.
- **Längere Pausen**: Gesprächsmodus 1,6 s (mit „Mehr Zeit zum Sprechen“ 2,5 s), höchstens 45 s am Stück (vorher 12 s).
- **Diktat**: „Jarvis, hör zu“ / „Diktat“ / Kachel „Diktat“ → frei sprechen mit Pausen (bis 2 min), Text im Kasten; „Schick ab“, „Fertig“, „Ich bin fertig“ sendet, „Letzten Satz löschen“, „Verwerfen“; Knöpfe dazu.
- **Nichts geht verloren**: unsicher Verstandenes und ein unterbrochener wartender Satz bleiben im Kasten zum Ändern/Absenden.
- **Weiterreden**: Redet der Benutzer direkt nach dem Absenden weiter (unter 6 s), bricht Jarvis ab und nimmt den Rest dazu.
- Fehler behoben: Vorlauf enthielt das Ende des vorigen Stücks (doppelt erkannt) → Vorlauf erst ab Ende der letzten Aufnahme, Rückspeicher 8 s statt 4 s.
- Fehler behoben: stumme Aufnahme (Pegel 0) ging an die Erkennung, die erfand Text → wird nicht mehr erkannt.
- Fehler behoben (aus 0.53): nach Quiz-Antwort per Stimme hörte Jarvis nicht weiter zu (sendingRef blieb gesetzt).
- Geprüft: 799 Tests grün; Probelauf in der echten App mit Test-Mikrofon (Piper-Stimme mit Denkpausen, Erkennung groq): 3 Stücke → 1 Nachricht; Diktat sammelt 2 Sätze, „Ich bin fertig“ sendet; Schlüssel-Kopie gelöscht. **Noch nicht mit der echten Stimme des Inhabers getestet.**

## 0.55.0 – Gemini-Studio-Stimmen (04.12.2026)
- **30 Gemini-Stimmen** (Google, online, kostenloses Kontingent des vorhandenen Gemini-Schlüssels) für alle Sprachen – erstmals auch **Tadschikisch** mit eigener Stimme. Einmalig eingestellt: „Charon“ für alle Sprachen; bisherige Wahl (Thorsten/Alan) wird **Ersatzstimme**.
- Auswahl: Einstellungen → Stimme (pro Sprache, Hörprobe ▶) oder per Sprache „Nimm die Stimme Orus“, „Sprich als Kore“, „Stimme Thorsten“.
- **Gemessen: kostenlos nur 10 Anfragen pro Tag und Modell** (Meldung von Google). Deshalb: ganze Antwort in EINER Anfrage (wartet höchstens 2,5 s auf das Antwort-Ende); mehrere Stimmen-Modelle reihum (3.8 Flash, 3.8 Flash-Lite, 3.1 Preview, 2.5 Preview – ob jedes ein eigenes Kontingent hat, noch nicht gemessen); gesperrte Modelle werden bis zur von Google genannten Zeit gar nicht gefragt (Datei gemini-stimmen-sperre.json); dann spricht still die Ersatzstimme.
- Tadschikisch nur mit dem großen Modell (laut Doku); ist es gesperrt, spricht die Ersatzstimme.
- Geprüft: 808 Tests; echte App: 13 Hörproben (de/en/ru/fa/tg), Antwort am Stück über Flash-Lite (1 Anfrage), Sperre bis zum nächsten Morgen gemerkt, Ersatz ohne Fehlversuch; Schlüssel-Kopie gelöscht.
- Hinweis: Erste Worte kommen mit Gemini ca. 3–4 s nach der Antwort (Piper ca. 1 s).

## 0.56.0 – Handy-Brücke (04.12.2026) + Handy-App 0.2.0
- **Laptop:** „Jarvis, Handy verbinden“ (oder Kachel „Handy“) öffnet das Fenster mit Schalter, Adresse und 6-stelligem Kopplungscode (5 min gültig, max. 5 Fehlversuche). Standard: **aus**.
- Server nur fürs Heimnetz (private Adressen), Port 47820; Geräte-Schlüssel 32 Byte, gespeichert nur als SHA-256 (handy-geraete.json); Entkoppeln jederzeit.
- Nachricht vom Handy läuft wie ein getippter Satz durch Jarvis (gleiches Gedächtnis/Notizen/Termine); Antwort geht ans Handy, **Laptop bleibt still**. Ja/Nein-Freigaben vom Handy werden abgelehnt (nur am Laptop).
- **Handy-App 0.2.0** (habibi-mobile): ⚙ → „Laptop verbinden“ (Adresse + Code). Laptop erreichbar → Antwort vom Laptop („🖥 über deinen Laptop“); sonst antwortet das Handy allein über Gemini/Groq. Android-Klartext im Heimnetz erlaubt (expo-build-properties), Anfragen mit Geräte-Schlüssel geschützt.
- Geprüft: 814 Tests (inkl. echter Server-Test auf 127.0.0.1: koppeln, fragen, falscher Schlüssel → 401, Entkoppeln); echte App im Testmodus: simuliertes Handy gekoppelt, Frage → echte KI-Antwort nach 2,4 s, Laptop sprach nicht; Handy-App: 10 Tests + Typprüfung. **Noch nicht auf einem echten Handy getestet** (APK-Bau braucht das Expo-Konto des Inhabers). Schlüssel-Kopie gelöscht.

## 0.57.0 – Dolmetscher (04.12.2026)
- „Jarvis, ich brauche einen Übersetzer, Deutsch und Persisch“ / „Dolmetscher Türkisch“ / Kachel „Dolmetscher“ → Fenster mit großer Schrift; beide Seiten sprechen abwechselnd **ohne „Jarvis“**; jeder Satz wird übersetzt (KI) und mit einer Stimme der Zielsprache vorgelesen; Tippen geht auch. Beenden: „Dolmetscher beenden“, „Stopp“ oder Knopf. 17 Sprachen (de, en, ru, fa, tg, tr, ar, uz, uk, pl, fr, es, it, pt, nl, ro, zh).
- Spracherkennung im Dolmetscher automatisch (sonst wurde in Deutsch „gehört“); deutscher Hinweistext an Groq nur noch bei fester Sprache.
- Fremdsprachige Übersetzungen werden nicht mehr „eingedeutscht“ vorgelesen (Zahlen/Abkürzungen).
- **Fehler behoben (betraf auch Diktat aus 0.54):** sprach Jarvis eine Ansage, während die erste Aufnahme schon lief, hörte er danach nicht mehr zu → jetzt nach jedem Sprechende neu zuhören.
- **Fehler behoben (Gemini-Stimmen):** ältere Stimmen-Modelle lehnten die Sprechstil-Angabe ab → ohne Stil erneut. Gemessen: auch Flash-Lite hat 10 Anfragen/Tag; 3.1-Preview springt jetzt ein.
- Geprüft: 821 Tests; echte App mit Test-Mikrofon: gesprochenes „Guten Tag, wo ist bitte der Bahnhof?“ → richtig erkannt → Persisch; getipptes Persisch → „Hallo, wann fährt der Zug ab?“; Schlüssel-Kopie gelöscht.
- Offen: Persisch/Arabisch/Türkisch vorlesen, wenn Gemini-Kontingent leer ist – Windows hat dafür keine Stimme; Piper-Stimmen für Persisch gäbe es als Download (nur mit Ja des Inhabers).

## 0.58.0 – Gedächtnis (05.12.2026)
- Was der Inhaber mit „Merk dir …“ / „Notiere …“ sagt (verschlüsselte Notizen), bekommt die KI im Gespräch mit (neueste zuerst, höchstens 30 Einträge / 2500 Zeichen, mit Alter – „diese Woche“ kann überholt sein → nachfragen).
- „Was weißt du über mich?“ (Liste), „Vergiss das mit dem Frühdienst“ (bester Treffer wird gelöscht, bei mehreren wird nachgefragt), „Gedächtnis aus/an“ (Einstellung memoryToAi, Standard an).
- **Schutz:** Passwörter, PINs, TANs, IBAN und Kartennummern werden nie gespeichert (gilt für alle Notizen).
- Routinen gab es schon: „Erinnere mich jeden Tag/jede Woche um … an …“ und das automatische Morgen-Briefing.
- Geprüft: 828 Tests; echte App mit echter KI: merken → Frage „Muss ich diese Woche früh aufstehen?“ → „Ja, du hast diese Woche Frühdienst …“; Passwort abgelehnt; vergessen klappt; Schlüssel-Kopie gelöscht.
- Hinweis Datenschutz: Mit Gedächtnis „an“ gehen die Notizen bei jeder Online-Frage an den gewählten KI-Dienst (Gemini/Groq).

## 0.59.0 – Bildschirm-Hilfe (05.12.2026)
- „Jarvis, schau auf meinen Bildschirm: warum geht das nicht?“ / „Was siehst du auf meinem Bildschirm?“ / „Hilf mir mit diesem Programm …“ / Kachel „Bildschirm“ → Jarvis blendet sich kurz aus, macht EIN Foto des Bildschirms mit der Maus (verkleinert auf 1600 px), markiert den Mauszeiger mit rotem Ring („dorthin zeige ich“), Gemini erklärt kurz + höchstens 6 Schritte, wo man klicken muss.
- Nichts wird gespeichert oder mitgeschnitten; nur auf Befehl; Jarvis klickt nicht selbst; keine Passwörter/PINs/Kontonummern vorlesen. Ohne Internet: lokales Modell (Foto bleibt auf dem Laptop). Bei Überlastung (503) nächstes Gemini-Modell.
- Fehler behoben: Gemini-Stimmen-Modell 2.5 meldet „Speech annotations …“ → wird jetzt auch ohne Stil erneut gefragt.
- Geprüft: 833 Tests; echte App: Foto 1600×1000 aufgenommen; Auswertung (im Test mit einem Jarvis-Testbild statt des echten Bildschirms – der echte Bildschirm geht im Test nie an die KI): richtige Beschreibung und „unten links den hellblauen Knopf Weiter“; Schlüssel-Kopie gelöscht.

## 0.60.0 – Webseiten lesen, Browser-Suche, alle Kacheln sichtbar (05.12.2026)
- „Fass mir diese Seite zusammen“ (Adresse im Satz oder aus der Zwischenablage – im Browser Adresse kopieren) / Kachel „Webseite“ → Jarvis lädt die Seite selbst (nur öffentliche http/https-Adressen, keine Heimnetz-/Laptop-Adressen, max. 2 MB, 15 s, 3 Weiterleitungen), nimmt den Hauptinhalt und fasst zusammen (1 Satz + 3–6 Punkte, mit Quelle). Seiteninhalt = nur Text, Anweisungen darin werden nicht befolgt. Mit Frage: „Was kostet das auf www…?“.
- „Google mal nach …“ / „Such in Chrome nach …“ → Suche im Standard-Browser.
- **Fehler behoben (Wunsch des Inhabers „alles auf dem ersten Bildschirm“):** Die Fähigkeiten-Kacheln hatten feste 200 px Höhe → ab der 13. Kachel unsichtbar (Diktat, Handy, Dolmetscher, Bildschirm). Jetzt wächst die Fläche mit; neue Kacheln „Gedächtnis“ und „Webseite“; lange Namen kleiner. Bildschirmfoto geprüft: 15 Kacheln, nichts überlappt.
- Geprüft: 841 Tests; echte App: Wikipedia „Dekubitus“ gelesen und zusammengefasst; 192.168.178.1 abgelehnt; Google-Suche-Adresse richtig; Schlüssel-Kopie gelöscht.

## 0.61.0 – Rollen + Projekt-Bibliothek (05.12.2026)
- **Rollen** (Idee prompts.chat, eigene deutsche Texte): „Sei mein Bewerbungs-Coach / Deutsch-Lehrer / Lehrer / Business-Berater / Schreib-Profi / Praxisanleiterin / Gesprächspartner / Technik-Erklärer“, „Welche Rollen gibt es?“, „Rolle beenden“; Anzeige oben „🎭 Rolle: …“ mit ✕; Kachel „Rollen“. Rolle geht als Zusatz-Anweisung an die KI (mit Schutzregeln: keine Dosierungen, keine Einzelfall-Rechts-/Steuerberatung).
- **Projekt-Bibliothek**: alle 78 GitHub-Links des Inhabers, **am 05.12. einzeln geprüft (alle existieren)**, Beschreibungen nach den echten GitHub-Angaben; Einordnung „Idee ist in Jarvis (8) / geplant (10) / Nachlesen (27) / nicht geeignet (33)“; Suche, Filter, „Öffnen“ (Browser). „Zeig meine GitHub-Projekte“ / Kachel „Projekte“. Fremde Programme werden nicht ausgeführt.
- Erster Bildschirm: jetzt 17 Kacheln (Rollen, Projekte neu), Bildschirmfoto geprüft – nichts überlappt.
- Geprüft: 847 Tests; echte App: Rolle Bewerbungs-Coach + echte KI-Antwort; Rolle beenden; Bibliothek 78 Einträge; Schlüssel-Kopie gelöscht.

## 0.62.0 – PDF- und QR-Werkzeuge (05.12.2026)
- „Mach einen QR-Code für www…“ → PNG in Dokumente\Jarvis + Anzeige unten rechts; keine Passwörter/PINs/Kontonummern im QR.
- „Füge die PDFs zusammen“ / Kachel „PDF“ → Auswahl-Fenster (Reihenfolge = Auswahl) → ein PDF, wird geöffnet.
- „Mach aus den Fotos ein PDF“ / Kachel „Foto-PDF“ → Fotos/Scans (JPG/PNG) → je eine A4-Seite, eingepasst (Briefe abfotografieren → ein PDF).
- Alles lokal (neue freie Bausteine pdf-lib 1.17.1 und qrcode 1.5.4, MIT-Lizenz, in Jarvis eingebaut). Höchstens 60 Dateien / 300 MB; nichts wird überschrieben.
- Projekt-Bibliothek: shot-easy jetzt „Idee ist in Jarvis“. Erster Bildschirm: 19 Kacheln.
- Geprüft: 855 Tests (inkl. echte PDF-/PNG-Dateien); echte App: QR-Code erstellt + angezeigt, 2 PDFs → 3 Seiten, 2 Fotos → 2-seitiges PDF, Passwort-QR abgelehnt.

## 0.62.1 – Gratis-KI-Projekte geprüft (05.12.2026)
- freellmapi (Verteiler für Gratis-KI mit Ausweichen) und awesome-freellm-apis (Liste): beides steckt schon in Jarvis (Gratis-Anbieter in Einstellungen → KI, stammen aus genau dieser Liste; automatisches Ausweichen). Jeder Anbieter braucht einen eigenen kostenlosen Schlüssel – „kostenlose Tokens“ ohne Anmeldung gibt es dort nicht.
- freellmapi-hub: **nicht installiert** – inoffizielle Kopie mit 1 Änderung, verlangt das Ausführen einer .exe aus „Releases“ mit Autostart (nicht prüfbar, Muster von Schadsoftware). In der Bibliothek als Warnung.
- Projekt-Bibliothek: 81 Links. 855 Tests.

## 0.63.0 – Übertragen auf Speicherkarte/USB (05.12.2026)
- „Übertrag meine Videos auf die Speicherkarte“ / „Fotos auf den USB-Stick kopieren“ / Kachel „Übertragen“ → Fenster: Ziel (nur Wechseldatenträger, Windows-Abfrage), Quelle (Videos, Bilder, Downloads, Dokumente, Musik oder Ordner wählen), Größe + Platzprüfung (Reserve), Kopieren mit Fortschritt/Abbrechen nach `X:\Jarvis-Sicherung\<Ordner> <Datum>`.
- Nie überschreiben (gleiche Datei = schon gesichert, andere Datei gleichen Namens = Fehler, bleibt). Größe nach dem Kopieren geprüft.
- „Platz schaffen“: erst Rückfrage, dann nur die in DIESEM Auftrag geprüft kopierten Originale in den **Papierkorb** (Liste bleibt im Hauptprozess). Formatieren/Löschen per Sprache gibt es nicht.
- Geprüft: 862 Tests (echte Dateien: kopieren, doppelt, nicht überschreiben, Abbrechen); echte App mit Test-Karte: 2 Dateien kopiert + Rückfrage + Papierkorb (Testmodus nur gezählt, Originale blieben). Windows-Laufwerksabfrage läuft (gerade keine Karte eingesteckt).
- Projekt-Bibliothek: rclone → „Idee ist in Jarvis“. Erster Bildschirm: 20 Kacheln.

## 0.64.0 – Web-Hilfe (05.12.2026)
- „Web-Hilfe“ / „Öffne www.x.de im Jarvis-Browser“ / „Hilf mir auf der Seite www.x.de: …“ / Kachel „Web-Hilfe“ → eigenes Browser-Fenster (getrennte Sitzung, keine Chrome-Anmeldungen, keine Pop-ups/Downloads, keine Heimnetz-Adressen – auch nicht nach Klicks). Jarvis liest die Seite (Bedienelemente), die KI schlägt EINEN Schritt vor, ausgeführt wird nur per Klick.
- Sicherheit: nie Passwörter/Karten-/Kontodaten/PIN/TAN eintragen (Feldtyp, Name, autocomplete und Inhalt geprüft); nie kaufen/bestellen/bezahlen; Absenden/Senden/Löschen/Registrieren nur mit extra Häkchen. Seiteninhalt = nur Daten. Bereits erledigte Schritte werden nicht wiederholt.
- Geprüft: 867 Tests; echte App mit lokaler Testseite + echter KI: Name → Nachricht → „Absenden“ (braucht Extra-Bestätigung, ohne abgelehnt); „Jetzt kaufen“ und Passwort abgelehnt; nichts gesendet. Schlüssel-Kopie gelöscht.
- Projekt-Bibliothek: Playwright, Puppeteer, chrome-devtools-mcp → „Idee ist in Jarvis“. Erster Bildschirm: 21 Kacheln.

## 0.65.0 – Gesprächston + eigenes Rüstungs-Hologramm (05.12.2026, nachts selbstständig)
- **Ton per Stimme:** „Sprich professioneller“ (sachlich, Business), „Sprich lockerer“ (kumpelhaft), „Butler-Stil“, „Sprich wieder normal“. Einstellung talkStyle. Echte KI zeigte deutlich unterschiedliche Antworten.
- **Eigenes Rüstungs-Hologramm** (Wunschliste Punkt 7, eigener Entwurf, keine Film-Kopie): kantiger Helm mit leuchtenden Visier-Schlitzen, Schulterplatten, Brustpanzer mit Sechseck-Energie-Kern, Arme, Boden-Ring; Augen/Kern reagieren auf Sprechen, Zuhören, Denken; Handsteuerung dreht/zoomt wie beim Gesicht. „Zeig die Rüstung“ / „Rüstung aus“ / Kachel „Rüstung“ (Einstellung desktopAvatar).
- **Kacheln:** ab 17 Stück kleiner und 5 pro Reihe – 22 Kacheln passen ohne Überlappung (Bildschirmfoto geprüft).
- Geprüft: 869 Tests; echte App: Ton-Wechsel mit echter KI, Rüstung als 3D sichtbar.

## 0.66.0 – Standort teilen + sicherer „Öffnen“-Weg (05.12.2026, nachts selbstständig)
- **Standort teilen:** „Teile meinen Standort“ → Google-Maps-Link mit Genauigkeit in die Zwischenablage. „Schick meinen Standort an Mama“ → Kontakt nach Name oder Beziehung, WhatsApp öffnet sich mit fertigem Text – **Senden drückt der Inhaber selbst**. Standort kommt (wie bei der Karte seit 0.40) vom Windows-Standortdienst, Chromium nur als Reserve. Neue Kachel „Standort“ (23 Kacheln).
- **Fehler aus 0.61 behoben:** Der „Öffnen“-Knopf in der Projekt-Bibliothek öffnete nichts (Jarvis öffnet nur Adressen aus seiner festen Liste). Neuer Weg `safe:open` erlaubt nur GitHub-Seiten der 81 Bibliotheks-Projekte und wa.me-Links mit Text (https, keine fremden Parameter); im Testmodus nur protokolliert.
- Geprüft: 874 Tests (u. a. „mit mir“ wurde fälschlich als Empfänger gelesen → behoben); echte App: Kachel da, echter Windows-Standort (~110 m genau) als Link, WhatsApp/GitHub erlaubt, fremde Adresse abgelehnt. Installiert: 0.66.0.

## 0.67.0 – Videos bearbeiten + persische Stimme (05.12.2026, Freigabe „Alles nacheinander“)
- **ffmpeg nativ ARM64** (BtbN-Build n9.1, SHA-256 geprüft) unter `%LOCALAPPDATA%\HabibiJarvis\ffmpeg` – das vorhandene winget-ffmpeg ist x64 (nur emuliert) und bleibt unangetastet.
- **Video-Fenster** (Kachel „Video“, 24 Kacheln; „Video bearbeiten“, „Schneide das Video von 0:10 bis 0:45“, „Mach das Video kleiner“, „Ton als MP3“, „Video hochkant für TikTok“, „Video ohne Ton“): Kürzen, Kleiner machen (≤1280 px), Ton als MP3, Hochkant 9:16, Ton entfernen. Datei nur über den Windows-Dialog; **Original bleibt unverändert**, Ergebnis als neue Datei daneben (`-n`, hochzählen statt überschreiben); Start nur per Klick; Speicher-Reserve 1 GB; „Im Ordner zeigen“ nur für eigene Ergebnisse.
- **Persische Piper-Stimme „Amir“** (fa_IR-amir-medium, 63 MB, MD5 geprüft) installiert und im Stimmen-Katalog.
- E-Mail/Google und Handy-App (Expo) sind fertig vorbereitet – fehlt nur die Anmeldung des Inhabers (Anleitungen `docs/ANLEITUNG-Google-Konto.md`, `habibi-mobile/ANLEITUNG-Handy-App.md`). Handy-App geprüft: Typprüfung ok, 10 Tests.
- Geprüft: echte App mit Testvideo: Kachel, Fenster, Kürzen 0:05–0:12 → genau 7 s; klein/MP3/hochkant (404×720)/ohne Ton (keine Tonspur); falsche Kennung, Zeit hinter Videoende und fremde Datei abgelehnt; persische Stimme spricht in der App.

## 0.68.0 – YouTube (05.12.2026, „Erst Google und danach nach Reihenfolge“ – vorbereitet, Anmeldung macht der Inhaber)
- Google-Anmeldung zusätzlich mit `youtube.upload` + `youtube.readonly`; erteilte Rechte werden gespeichert (alte Anmeldung ohne YouTube → Hinweis „neu anmelden“).
- **Fenster „YouTube“** (Kachel „Mein Kanal“, 25 Kacheln; „Mein YouTube-Kanal“, „Wie läuft mein YouTube?“, „Lade das Video auf YouTube hoch“):
  Kanal-Zahlen + letzte 5 Videos (Aufrufe, Likes, Sichtbarkeit); Hochladen mit Titel/Beschreibung/Sichtbarkeit/„für Kinder“ (Pflichtangabe, Inhaber entscheidet).
  **Nur nach Klick + zweiter Bestätigung**, Sichtbarkeit wird immer ausdrücklich gesendet, **Standard privat** (laut Google-Doku 02.11.2026 sind Uploads
  ungeprüfter Projekte nicht mehr auf privat beschränkt; ohne Angabe wäre es öffentlich). Datei nur über Windows-Dialog, nur an Googles Hochlade-Adresse,
  fortsetzbares Hochladen mit Fortschritt/Abbrechen; im Testmodus wird nichts hochgeladen.
- Anleitung Google-Konto: „YouTube Data API v3“ aktivieren + YouTube-Abschnitt.
- Geprüft: 891 Tests (Hochladen gegen nachgebauten Server, fremde Adresse abgelehnt, Fehlertexte); echte App ohne Konto: Fenster, Hinweis, Knopf gesperrt,
  privat vorgewählt, ohne Bestätigung/ohne Kinder-Angabe/falsche Kennung abgelehnt, Test-Upload sendet nichts.
- Gefunden (alt, nicht geändert): „Öffne YouTube“ sucht ein Programm im Startmenü statt die Webseite zu öffnen.

## 0.69.0 – „Öffne YouTube“ öffnet die Webseite (05.12.2026, Inhaber: „Weiter“)
- Fehler behoben: „Öffne YouTube/Gmail/…“ meldete „kein Programm im Startmenü“. Jetzt: erst Startmenü (installierte Programme haben Vorrang),
  sonst Web-Link des Jarvis-Desktops (eigene Links + Standard: Google, Gmail, YouTube, Wikipedia, Maps, Übersetzer) im Browser; nur https-Links.
- Geprüft: 893 Tests; echte App: „Öffne YouTube“/„Öffne Gmail“ → „im Browser“ (Testmodus nur protokolliert), „Öffne den Rechner“ unverändert.

## 0.70.0 – Gesprächs-Gedächtnis für lange Gespräche (05.12.2026, Inhaber: „Weiter“)
- Was nicht mehr mitgeschickt wird (online älter als 30 Nachrichten), fasst Jarvis **im Hintergrund** in höchstens 10 Stichpunkten zusammen
  (Namen, Vorhaben, Entscheidungen, offene Aufgaben) und gibt das als Hintergrund mit. Erneuert alle 6 neuen älteren Nachrichten; Antwort wartet nie darauf.
- **Datenschutz:** Zusammenfassen nur online; Runden, die die Offline-KI beantwortet hat, gehen nie in die Online-Zusammenfassung (samt Frage).
  Keine Passwörter/Codes/Gesundheitsdaten Dritter; Gesprächsinhalt gilt als Daten, nicht als Anweisung. „Verlauf löschen“ löscht auch das Gedächtnis
  (`convo-summary.json` im Benutzerordner).
- Geprüft: Tests (Auswahl, Offline-Schutz, Planung, Speichern/Neustart/Löschen); echte App: 45-Nachrichten-Gespräch läuft fehlerfrei; ohne Online-Schlüssel
  wurde nichts gesendet. Online-Zusammenfassung mit echtem Schlüssel noch nicht in der App beobachtet.

## 0.82.0 – Technik-Lexikon offline (GitHub-Liste: freeCodeCamp/devdocs) (06.12.2026, Inhaber: „Ja“)
- 7 DevDocs-Pakete von Kiwix geladen (Python, JavaScript, HTML, CSS, PowerShell, Bash, Git; 15 MB, SHA-256 geprüft) nach
  `%LOCALAPPDATA%\HabibiJarvis\kiwix\devdocs`. Gelesen mit dem vorhandenen ZIM-Leser (+ neue Volltext-Suche `scan`, für Einträge auf Sammelseiten wie Python „print“).
- „Technik-Lexikon“ (Fenster) · „Technik-Lexikon Python print“ · „Schlag in CSS flex nach“ · „Was ist Get-ChildItem in PowerShell?“ · „Was macht git commit?“.
  Die KI erklärt den englischen Ausschnitt auf Deutsch (max. 4 Sätze + Beispiel), Originaltext aufklappbar, MDN-Hinweise zur Browser-Unterstützung werden entfernt.
  Link zum kostenlosen LLM-Kurs (mlabonne/llm-course) für „KI selbst bauen“.
- Test echte App (offline): print 29 s ✓ (nur dieser Eintrag), flex 34 s ✓, git commit 12 s ✓; Pakete alle 7 erkannt.

## 0.83.0 – Mein Business-Design (GitHub-Liste: nexu-io/open-design, nur die Idee) (06.12.2026, Inhaber: „Weiter“ = „Ja, bauen“)
- Einstellungen → Allgemein → „Mein Business-Design“: an/aus, Firmenname, Slogan, Haupt- und Akzentfarbe (5 Schnellpaare), Schrift aus fester Liste
  (Segoe UI, Calibri, Arial, Verdana, Trebuchet MS, Georgia, Cambria – alle auf Windows vorhanden), Logo (PNG/JPG ≤ 2 MB, Kopie `brand-logo.png|jpg`
  im Benutzerordner – das Original wird nie verändert), Live-Vorschau zweier Folien. Prüfung in `shared/brand.ts` (`cleanBrand`, auch in `mergeSettings`).
- Gilt nur für Business-Themen; Schule/Pflege/Feier nur mit Häkchen „Auch für Schule, Pflege und Feiern“ (Ausbildungs-Präsentationen bleiben sonst im Schul-Design).
- PowerPoint: Titelfolie in der Hauptfarbe mit Logo auf weißer Fläche, Firmenname + Slogan, Inhaltsfolien weiß mit Farbband, Firmenname unten, Logo unten rechts,
  Schrift und Farben auch im Folien-Design (Theme). Word (Ausarbeitung und „Text als Word“): Kopfzeile mit Logo + Firmenname, Linie in der Akzentfarbe,
  Fußzeile mit Slogan und Seitenzahl, eigene Schrift. Flyer: Firmenfarben, Logo, Firmenname, Schrift lesbar (Kontrast geprüft). Excel: Kopfzeile in der
  Hauptfarbe, Schrift, Firmenname im Druckkopf (ohne Logo).
- Befehle: „Mein Business-Design“ / „Öffne mein Firmendesign“ (Einstellungen) · „Business-Design an/aus“ · „Benutze mein Business-Design“.
- Schriftfarben: `readableOn`/`inkOnWhite` sorgen für Kontrast ≥ 4,5 auf Weiß; zu helle Hauptfarben werden für Schrift abgedunkelt.
- Nebenbei (gilt für alle Excel-Tabellen): Spaltenbreite nach dem angezeigten Text („1.350,00 €“) – vorher zeigte Excel bei großen Beträgen „#######“;
  ganze Zahlen ohne „,00“; Drucken auf Seitenbreite (ab 7 Spalten quer). Word: Seitenzahl in der Fußzeilen-Schrift.
- Test echte App (Testordner, selbst gemaltes Test-Logo, Offline-KI): Logo übernommen (640 × 200) ✓, Präsentation 18 ms ✓, Ausarbeitung 3 ms ✓,
  Schulthema ohne Häkchen im normalen Design ✓, Excel per Befehl 25–39 s ✓ „in deinen Firmenfarben“, Flyer per Befehl 17 s ✓, „Business-Design aus/an“ ✓,
  „Öffne mein Business-Design“ → Einstellungen mit Vorschau und Logo ✓, Logo-Meldung sichtbar ✓.
  Alle Dateien in echtem PowerPoint/Word/Excel geöffnet (nur lesen, unsichtbar) und als Bild/PDF exportiert – ohne Reparatur-Meldung; Office danach wieder beendet.
- Nicht geprüft: Dateidialog „Logo wählen …“ mit echter Maus (im Test feste Testdatei), JPG-Logo in Office (nur Unit-Test der Größenerkennung).

## 0.84.0 – Betrugs-Check, Sicherheits-Check, Prüfungs-Lernplan (GitHub-Liste) (06.12.2026, Inhaber: „Beides“)
- **„Ist das Betrug?“** (Idee aus mukul975/Anthropic-Cybersecurity-Skills): `shared/scamCheck.ts` – feste Regeln (Zeitdruck, PIN/TAN/Passwort, Gutscheinkarten/Krypto,
  „Hallo Mama“, Paket-Gebühr, Gewinn, Fernzugriff, falsche Behörde, Job-Abzocke) + Link-Prüfung nur als Text (Kurzlinks, Zahlen-Adresse, xn--, „@“, http,
  ungewöhnliche Endung, Firmenname mit fremder Adresse inkl. paypa1/arnazon). Ampel sofort aus den Regeln, KI-Einschätzung danach im Fenster –
  **zuerst Offline-KI** (`askPrivate`), online nur ohne Offline-KI. Die KI darf hochstufen, nie herunterstufen (Schutz gegen Anweisungen in der Nachricht).
  Nachrichteninhalt kommt nie ins Protokoll. Tipps: nicht klicken, nicht antworten, phishing@verbraucherzentrale.nrw, Sperr-Notruf 116 116 (nur selbst anrufen) –
  beides am 06.12. auf verbraucherzentrale.de bzw. finanztip.de geprüft. Befehle: „Ist das Betrug?“ (Fenster) · „Ist das Betrug: <Text>“ · „Betrugs-Check“.
- **„Sicherheits-Check“** (nur lesen, keine Administrator-Rechte, nichts wird geändert): Virenschutz (Defender + Sicherheitscenter, auch Fremd-Virenschutz),
  Virensignaturen, Firewall, letztes Windows-Update, Benutzerkontensteuerung, Laufwerk-Verschlüsselung → Ampel-Karte; Knöpfe öffnen nur „Windows-Sicherheit“
  bzw. „Windows Update“. `shared/securityCheck.ts`, `main/engines/securityIpc.ts`.
- **Prüfungs-Lernplan** (Idee aus MichaelCade/90DaysOfDevOps): „Mach mir einen Lernplan bis zur Prüfung am 20. März: Anatomie, Hygiene …“ → Vorschau, „Ja“/Klick legt
  an. Themen mit Abstand verteilt, jeder 7. Tag Wiederholung, letzter Tag Probeprüfung; ohne Themen: schwache Themen aus dem Lernstand, dann typische
  Ausbildungsthemen. Tägliche Erinnerung (normale Erinnerungen, wiederkehrend), endet nach der Prüfung. „Was lerne ich heute?“ (auch „Was soll ich heute lernen?“,
  wenn ein Plan läuft) startet das Quiz/den Prüfungsmodus; „Heute erledigt“; verpasste Tage werden automatisch neu verteilt; Löschen mit zwei Klicks.
  `shared/studyPlan.ts`, `main/engines/studyIpc.ts`, `study-plan.json`.
- Liste: linux-command (über Bash-Paket), You-Dont-Know-JS (Link im Technik-Lexikon), 90DaysOfDevOps, Cybersecurity-Skills → „drin“.
- Test echte App (Testordner, Offline-KI): Paket-SMS → rot, KI 19 s ✓; harmlose Nachricht → grün, KI 10 s offline ✓; Sparkassen-Phishing → Ampel nach 0,4 s,
  KI nach 19 s ✓; Sicherheits-Check 8 s, alle 6 Punkte grün auf diesem Laptop ✓; Lernplan per Stimme + „Ja“ (104 Tage, 14 Wiederholungstage, Erinnerung 18 Uhr) ✓,
  „Was lerne ich heute?“ → Quiz Anatomie ✓, „Heute erledigt“ ✓, Plan-Fenster ✓, Löschen mit zwei Klicks inkl. Erinnerung ✓.
- Gefunden und behoben: „Ist das Betrug: …“ wartete auf die KI, wenn sie beschäftigt war → jetzt Ampel sofort, KI im Fenster nach.
- Nicht geprüft: Sicherheits-Check mit roten Punkten auf einem echten Gerät (nur Unit-Tests); Lernplan über mehrere echte Tage (verpasste Tage nur im Unit-Test).
- Aufgeräumt (Inhaber 06.12.: „wenn es Jarvis nicht stört, löschen“): im Notizordner die Test-Benutzerordner der App-Tests, Prüf-Exporte und die alte
  `OllamaSetup.exe` (Ollama ist installiert, aktualisiert sich selbst; Modelle liegen in `%USERPROFILE%\.ollama`). Vorher geprüft: kein Verweis im Code
  oder in den echten Einstellungen. 2,2 GB frei → C: 23,9 GB. Danach Jarvis (5 Prozesse) und Ollama (qwen3.5:4b) laufen.

## 0.85.0 – Besser hören (FAHRPLAN q, Ideen aus ZEHEN) (06.12.2026, Inhaber: „erst Q, dann U“)
- **Messungen vorab** (6 deutsche Piper-Stimmen, nur lokal, nichts geladen): whisper small braucht in der App ca. 1,2 s pro Befehl;
  Sicherheit falscher Befehle 29–65 %, richtiger 66–98 %. „Hey Jarvis“-Merkmale (openWakeWord) unterscheiden Sprecher NICHT
  (fremde Stimmen teils ähnlicher als dieselbe) → **kein Stimm-Anlernen**, stattdessen Einmessen (siehe unten).
- **q1 Wortliste** (`shared/sttVocab.ts`): Hinweis-Text für whisper (offene Programme zuerst, Jarvis-Wörter, Kontakt-Vornamen) und Groq
  (ohne persönliche Namen). Gemessen: „Öffne X-Kill“ → „Öffne Excel“, „Einkaufsschliste“ → „Einkaufsliste“; kurze Antworten (Ja/Nein/eins/zwei)
  nicht schlechter; bei Stille keine Listen-Wörter. Dazu vorsichtige Korrektur nach „Öffne/Starte …“ (Kölner Phonetik + Tippabstand):
  „Öffne Exel“ → Excel, „Büffne Wert“ → „Öffne Word“. Wortliste wird alle 30 s erneuert (Fenster-Helfer + Kontakte).
- **q2 Rückfrage**: Groq liefert jetzt `verbose_json` (avg_logprob/no_speech_prob, laut Groq-Doku); whisper eigene Sicherheit. Ist die Erkennung
  unsicher UND der Satz ein Jarvis-Befehl: bei Groq zweite Meinung offline (`speech:second`, Aufnahme max. 30 s im Speicher) – gleich → ausführen,
  verschieden → „Meintest du eins … oder zwei …?“; bei whisper → „Hast du … gesagt? Ja oder Nein“. Karte mit Knöpfen, Antwort per Stimme
  („eins“, „zwei“, „ja“, „nein“; Rückfrage offen → „9“/„Neun“ zählt als „Nein“, „2“ als „zwei“ – gemessen: kurzes „Nein“ wird als „9“ gehört).
- **q3 „Hey Jarvis“ einmessen** (`shared/wakeCalib.ts`, Mess-Modus im Hilfsprozess „S/E“): 5 s Raum + 3× „Hey Jarvis“ über denselben Mikrofon-Weg,
  währenddessen löst nichts aus; Vorschlag für die Empfindlichkeit, „Übernehmen“. Einstellungen → Allgemein → Aufwecken; Befehl „Hey Jarvis einmessen“.
- Test echte App: Wortliste ✓ (Excel), Rückfrage „Öffne Paint“ unsicher → echtes gesprochenes „Nein“ → abgebrochen, Paint NICHT geöffnet ✓;
  „Sicherheits-Check“ unsicher → „Ja“ → ausgeführt ✓; Einmessen Raum 3 %, Stimme 99/97/100 % ✓, danach wacht Jarvis normal auf ✓.
  Rückfrage im Test mit vorgegebenem Erkennungs-Ergebnis (Test-Zugang `__jarvisTest.hearText`), Antwort „Nein“ echt erkannt.
- Nicht geprüft: Groq-Unsicherheitswerte mit echtem Groq-Schlüssel (Testordner ohne Schlüssel; Grenzwerte −0,6 / 0,5 sind Schätzungen);
  „zwei Erkennungen weichen ab“ nur im Unit-Test; Einmessen mit echter Stimme am Mikrofon (im Test Piper-Aufnahmen).

## 0.86.0 – Gesten-Effekte für den Kern (FAHRPLAN u/t, Idee aus samit0714/iron-man-jarvis-hud – nichts geladen) (06.12.2026)
- **Kern-Modus** der Handsteuerung (`CoreGestures` in `shared/handlogic.ts`): die Hand steuert die Anzeige in Jarvis statt der Maus.
  ✋ offene Hand (¼ s) → Explosionsansicht (je näher die Hand, desto weiter) · ✊ Faust → wieder zusammen · Hand 1,5 s weg → zusammen ·
  🤏 Daumen + Zeigefinger → Kern greifen und mit der Hand drehen (danach Schwung) · zweimal kurz greifen (< 0,6 s) → Ansicht Kern ↔ Globus.
  Zwei-Hand-Zoom/-Drehen bleibt. Keine Maus, kein Klick, keine Freigabe per Geste. Werte werden im Hauptprozess geprüft (`cleanCoreAction`).
- Befehle: „Kern-Gesten an/aus“ · „Kern-Modus“ · „Explosionsansicht“ · „Spiel mit dem Kern“ (schaltet die Handsteuerung – also die Kamera – nur auf
  diesen ausdrücklichen Befehl ein). Kern-Modus geht mit der Handsteuerung aus.
- Wirkt auf die sichtbare **Drahtgitter-Kugel** (`WireSphere`, 2D – Breitenkreise nach oben/unten, Längenkreise zur Seite, innerer Kern leuchtet;
  reagiert jetzt auch auf Zwei-Hand-Zoom/-Drehen, vorher nicht), auf den Globus (Schalen/Ringe) und den 3D-Teilchen-Kern (Schichten fliegen auseinander).
- Test echte App mit künstlichen Handdaten (`JARVIS_HAND_SIM=core`, keine Kamera): Explosion 100 % ✓, wieder zusammen ✓, Drehung 1,32 ✓,
  zweimal greifen → Globus und zurück ✓, Bild der Explosionsansicht ✓. Erster Test fand: Effekt saß im falschen Baustein (3D statt sichtbarer 2D-Kugel) → behoben.
- Nicht geprüft: mit echter Kamera und echter Hand (MediaPipe-Gesten „Open_Palm“/„Closed_Fist“ wie bei der Handsteuerung).
- Liste: renfei-design/Design-Jarvis (VS-Code-Erweiterung, MIT – Idee „zweite Prüfung“) und microsoft/JARVIS (HuggingGPT, braucht große Modelle/GPU)
  als „info“ eingetragen; morluto/rea war schon „nein“. Listen-Einträge kommen mit dem nächsten Installer (0.86.0 ist schon gebaut).
- Neue Links vom Inhaber eingeordnet: freellmapi, awesome-freellm-apis, brag, hyperframes, Recordly, shot-easy-website schon „drin“;
  InvokeAI nein (braucht starke Grafikkarte); labelImg, ant-design, cleanyourtv nur Info; open-design → nächste Idee (Präsentationen/Flyer).

## 0.87.0 – Kleine Helfer, zweite Prüfung, Projekt-Interview (GitHub-Liste, nur Ideen, nichts geladen) (06.12.2026, Inhaber: „Kannst du das alles bei meinem Jarvis installieren?“)
- **Münze · Würfel · Währung** (Idee swapagarwal/JARVIS-on-Messenger; `shared/smallTools.ts`, `engines/smallIpc.ts`): „Wirf eine Münze“ · „Würfle“ /
  „Würfle zwei Würfel“ / „Wirf einen W20“ (Kryptozufall des Systems) · „Wie viel sind 50 Euro in Dollar?“ / „Rechne 100 Dollar in Euro um“ /
  „Kurs Euro zu Pfund“. Kurse: Referenzkurse der Europäischen Zentralbank (kostenlos, ohne Anmeldung, 29 Währungen + Euro), höchstens alle 6 h neu
  geladen, offline der letzte Stand mit Datum (`ecb-rates.json`). Rubel/Somoni gibt die EZB nicht heraus → ehrliche Antwort. Nur Information, kein Bank-Rat.
- **Zweite Prüfung** (Idee renfei-design/Design-Jarvis „Design Lead“; `shared/designReview.ts`): Präsentation/Ausarbeitung – doppelte Punkte raus,
  leere Folien gemeldet, zu lange Stichpunkte auf Folien per KI gekürzt (nur übernommen, wenn alle Antworten passen). Flyer – Datum in der Vergangenheit
  → [Datum], erfundener Ort → [Ort], erfundene Telefonnummer/E-Mail/Webseite → Platzhalter. Vorschau zeigt „Zweite Prüfung: …“.
- **Projekt-Interview** (Idee ethanplusai/jarvis; `shared/interview.ts`): „Plan mit mir mein neues Angebot“ · „Projekt-Interview zu …“ · „Hilf mir, … zu planen“
  → 6 Fragen nacheinander („überspringen“, „abbrechen“ geht) → Projektplan als Word-Datei, mit „Mein Business-Design“, wenn eingeschaltet. Die KI schreibt
  nur aus den Antworten (nichts erfinden); ohne KI wird der Plan direkt aus den Antworten gebaut. „Lernplan/Prüfung“ bleibt beim Lernplan.
- Test echte App (Testordner, Offline-KI qwen3.5:4b): Münze „Kopf“ ✓ · Würfel „1 und 4 – zusammen 5“ ✓ · 50 € → 54,01 US-Dollar (EZB vom 4.12.) ✓ ·
  Somoni ehrlich „gibt die EZB nicht heraus“ ✓ · Interview 6 Fragen (eine übersprungen) → Projektplan in 37 s, in Word geöffnet: 1 Seite ✓ ·
  Flyer „zweite Prüfung: alles in Ordnung“ ✓ · Präsentation 7 Abschnitte in 54 s, „zweite Prüfung: ok“ ✓ · Typprüfung ✓, 1058 Tests ✓.
- Nicht geprüft / offen: Im Interview-Test griff die KI-Variante nicht („KI nicht verfügbar – Plan aus den Antworten gebaut“) – Ursache noch nicht
  untersucht (Ollama beschäftigt oder Antwort mit zu wenigen Abschnitten). Das Kürzen zu langer Stichpunkte war im Test nicht nötig (nur Unit-Test).
- Liste jetzt 101 Einträge: Design-Jarvis, ethanplusai/jarvis, JARVIS-on-Messenger „drin“ (nur Ideen). Info: microsoft/JARVIS, jarvis-skills,
  GauravSingh9356, kishanrajput23, javis-os (Aufforderung „lass deine KI installieren“ bewusst nicht befolgt), alexylem, gesture-tracker, gesture-control,
  Robotic_Hand, cadpilot, gencad, freecad-mcp-tools, pdf-chatbot-rag, pdf-rag-chat, aula, study-assistant. morluto/rea bleibt „nein“.
- Einbau zuerst angehalten: C: nur 18,9 GB frei (Windows-Auslagerungsdatei während des großen Tests auf 23 GB gewachsen). Kurz danach wieder
  26,5 GB frei (Auslagerung von selbst kleiner) → gebaut und **installiert 06.12.2026, 15:10**: echter Jarvis startet als 0.87.0, Selbsttest
  „alles bereit“ (Groq, Internet, Ollama, „Hey Jarvis“). Alte Installer 0.32–0.80 (128 Dateien, 7,76 GB) sollen auf Wunsch des Inhabers auf einen USB-Stick.
- Links aus dem ChatGPT-Text des Inhabers: **Tailscale** ist schon installiert (1.104.7, ARM64, angemeldet) – Jarvis lässt aber nur Heimnetz-Adressen zu
  (`isAllowedRemote`), Freischaltung kommt mit 0.89. **Vapi** nein (nur einmaliges Startguthaben, danach Kosten pro Minute). **Open WebUI/Qdrant** nur als Idee.
  Machbarkeit „Meine Bücher“ (0.88) geprüft: Windows-eigene PDF-Anzeige + Texterkennung (de-DE vorhanden) lesen eine Seite in 0,4 s, ohne Download.

## 0.92.0 – Arc-Reaktor-Start, rotes Leuchten, Live-Tabelle (07.12.2026, Inhaber: „Alles“)
- „Design Iron Man“: beim Start 2,8 s Arc-Reaktor (pulsierender Kern, drehende Ringe, „SYSTEME WERDEN GESTARTET …“) – Idee aus Stark-Tech-Portfolio/aceFelix,
  eigener Code. Logo und Mikrofon-Knopf pulsieren langsam rot. Dashboard: Live-Tabelle der 3 stärksten Erdbeben (Uhrzeit · Stärke · Ort, USGS).
- Links eingeordnet (nichts installiert): Wan2.1 (Video-KI, braucht NVIDIA-Grafikkarte ~8 GB – auf ARM-Laptop nicht sinnvoll), mattpocock/skills und
  anthropics/skills (Anleitungen für KI-Helfer, nicht für Jarvis; Anthropic-Skills hier schon vorhanden), Stark-Tech-Portfolio (Fan-Webseite → nur Arc-Reaktor-Idee),
  aceFelix/jarvis (Python-Butler, Sprache braucht DashScope-Schlüssel; Ideen: Rückgängig, Arc-Reaktor), jarvis-onshape-mcp (3D-CAD), Gebärdensprache-Projekte
  (avatar-pose, Motion-Flow, SignLanguageRecognition, sign-language-processing/*) – Forschung/Python, große Datensätze.
- **Installiert 07.12.2026, 00:23:** 0.92.0, 1089 Tests ✓. Achtung: direkt nach der stillen Installation kamen zwei Startversuche nicht hoch, der dritte lief normal
  (Start 0,3 s, Live-Globus geladen) → künftig nach der Installation länger warten und den Start prüfen.
- **Offen:** Kamera-Wächter, Rückgängig, Handy-App (Expo-Code), Gebärdensprache.

## 0.91.0 / 0.91.1 – HUD-Dashboard + echter Live-Globus (06.12.2026, Inhaber: 6 Vorlage-Bilder, „alles“, „echter Live-Globus“)
- **HUD-Dashboard** (`components/HudDashboard.tsx`, nur in „Design Iron Man“): Eck-Felder mit Kreis-Anzeigen (Prozessor, Speicher aus `systemInfo`,
  Akku aus der Batterie-Schnittstelle, Mikrofon-/Stimm-Pegel), Liniendiagramm Systemlast (2 min), Balken „Audio-Spektrum live“, Uhr + ONLINE/Zustand,
  zwei kreisende Umlaufbahnen mit Lichtpunkten. Nur echte Werte. Klicks gehen durch (Kugel/Globus bleibt bedienbar).
- **Live-Globus:** „Design Iron Man“/„Dashboard“ zeigt jetzt den vorhandenen Erd-Globus (Natural Earth, Kontinente aus Lichtpunkten) statt der Drahtgitter-Kugel.
  Neu: echte **Erdbeben der letzten 24 h** (USGS-Feed 2.5_day, kostenlos, ohne Anmeldung, im Hauptprozess, 10 min Zwischenspeicher) als pulsierende rot-orange
  Punkte auf dem Globus + Zeile „LIVE · N Erdbeben (24 h) · stärkstes M…“. Test: 47 Erdbeben geladen, Bildschirmfoto an den Inhaber ✓.
- **Installiert 06.12.2026, 23:12:** 0.91.1, 1089 Tests ✓, Selbsttest „alles bereit“, Live-Globus lädt beim Start. Erster Start nach der Installation kam nicht
  hoch (Ursache unklar, nach erneutem Start läuft er) – beobachten.
- **Offen:** Kamera-Wächter, Sturz-Erkennung, weitere Elemente der Vorlage-Bilder (Weltkarte flach, Tabellen, mehr Diagramme), Handy-App (Expo-Code wieder abgelaufen).

## 0.90.2 – Live-Kugel + Handy: Stimme, Gespräch, Iron-Man-Look (06.12.2026, Inhaber: Live-Design, Stimme am Handy, Gespräch)
- **Kugel live:** `WireSphere` atmet ständig, pulsiert beim Sprechen deutlich (6 %), wächst mit der Lautstärke (Mikrofon/Stimme, `level` jede Bildfolge);
  Maus: ziehen = drehen, Mausrad = zoomen, Doppelklick = Explosionsansicht (über `viewBus`, wie die Handgesten aus 0.86 – „Spiel mit dem Kern“).
- **Handy-Seite:** Iron-Man-Look (schwarz/Cyan, Courier); Stimme wählbar (deutsche Stimmen des Handys) + Tempo, gespeichert; 🗣 Gesprächsmodus:
  nach jeder Antwort hört das Mikrofon wieder zu, „Stopp“/„Tschüss“ beendet (geht nicht als Freigabe-Wort an den Laptop).
- **Installiert 06.12.2026, 22:55:** 1089 Tests ✓, Selbsttest „alles bereit“, https-Seite mit Stimmenwahl/Gespräch ✓. Nicht geprüft: echtes Handy, Live-Kugel mit echtem Mikrofon.
- Handy-App: Version 0.4.0 (Tailscale-Adressen erlaubt, 12 Tests ✓). Expo-Anmeldung per Code: zwei Codes abgelaufen (Inhaber verwechselte ihn mit dem Jarvis-Kopplungscode) → neuer Code.

## 0.90.1 – „Design Iron Man“ nach der Vorlage des Inhabers (06.12.2026, Inhaber: „Design steht nicht dabei“ – „beides“)
- Vorlage samit0714/iron-man-jarvis-hud (style.css/index.html gelesen, nichts kopiert): Hintergrund #050505, Cyan #00d8ff mit Leuchten, Courier New,
  linke Leuchtkante an Feldern, gestrichelter Zielkreis 400 px (dreht rückwärts, 15 s) + Fadenkreuz, Info-Felder „SYS.TARGETING“ (oben links) und
  „J.A.R.V.I.S. · PROTOKOLL AKTIV · SERVER LOKAL“ (oben rechts, nur Beschriftung – keine erfundenen Messwerte), beim Denken blinkt links rot.
  Rot-Gold-Variante aus 0.90.0 ersetzt. Kugel/Globus Cyan mit rotem Bogen. Test-Jarvis: Bildschirmfoto an den Inhaber ✓.
- **Installiert 06.12.2026, 22:31**: 0.90.1, 1089 Tests ✓, Selbsttest „alles bereit“, Brücke an. Aktivieren: „Design Iron Man“ (sein Design wurde nicht automatisch umgestellt).
- **Echte Handy-App:** `habibi-mobile\app` hat schon `eas.json` (Profil „preview“ → APK). Es fehlt nur ein Expo-Konto des Inhabers und einmal
  `npx eas-cli@latest login` (Passwort tippt er selbst), danach Cloud-Bau `eas build -p android --profile preview` → Link zur APK. Noch nicht gestartet.

## 0.90.0 – Neues Aussehen + Foto vom Handy (06.12.2026, Inhaber: „beide“ – nach Kritik: zu viel gefragt, Design nie umgesetzt)
- **Komplett-Designs** (theme.css, `theme` um ironman/neon/glass/edel erweitert): Iron Man (dunkelrot/gold, Bahnschrift, eckig, Leuchten), Neon (lila/pink),
  Glas (durchscheinend mit Unschärfe), Edel (anthrazit/gold). Hintergrund, Flächen, Rahmen, Schrift, Ecken, Leuchten, Kugel- und Globusfarben wechseln mit.
  Umschalten: Einstellungen → Farbschema oder „Design Iron Man“ · „Neon-Design“ · „Glas-Design“ · „Edles Design“ · „Design klassisch“.
  Test-Jarvis: „Design Iron Man“ → Klasse theme-ironman, roter Verlauf, Akzent #ffb627, Bildschirmfoto an den Inhaber geschickt ✓.
- **Foto vom Handy:** 📷-Knopf auf der Handy-Seite (Kamera oder Galerie, auf 1600 px verkleinert) → `/web/photo` (nur mit Schlüssel) → Laptop speichert in
  Bilder\Jarvis vom Handy und die vorhandene Bild-KI (Gemini, sonst offline qwen3.5) erklärt es; Text im Feld = Frage zum Foto. Kamera-Logik als `askAboutPhoto` gemeinsam genutzt.
- Alte http-Adresse verlinkt jetzt die sichere https-Adresse (Mikrofon), Adresse kommt aus `tailscale status` (nur *.ts.net).
- Test: 1089 Tests ✓ (u. a. Design-Befehle, Foto nur mit Schlüssel/400 ohne JPEG). **Installiert 06.12.2026, 22:18**: 0.90.0, Selbsttest „alles bereit“,
  https-Seite mit 📷 und 🎤 ✓, http-Seite mit Link ✓. **Nicht geprüft:** Foto und Mikrofon mit dem echten Handy.

## 0.89.2 – Handy-Seite: ehrlich, Verlauf bleibt, verpasste Antworten, Mikrofon vorbereitet (06.12.2026, Inhaber am Handy: „kein Mikrofon … wenn man Chrome verlässt, geht die Seite verloren“)
- **Vorfall geprüft:** Am Handy schrieb die Online-KI „Foto wird jetzt aufgenommen … Foto aufgenommen und gespeichert“. Protokoll: keine Kamera-/Foto-Aktion,
  keine neue Bilddatei in der letzten Stunde → **erfunden**, nichts aufgenommen. Behoben: (1) Anfragen vom Handy tragen `phone: true`, die KI bekommt
  `PHONE_NOTE` (Handy, nicht am Laptop, keine Fotos/Kamera/Programme, nie Aktionen behaupten, kein Markdown); (2) neuer Ehrlichkeits-Wächter
  `photoClaimGuard` im vorhandenen Wächter (main.ts, für alle Chats): behauptet die KI ein Foto/eine Aufnahme → „⚠️ Hinweis von Jarvis: … es wurde nichts aufgenommen“;
  (3) Antworten ans Handy ohne Markdown (`phonePlain`, keine ** mehr).
- **Seite verloren beim Verlassen von Chrome:** Chat-Verlauf bleibt im Handy-Browser (letzte 60 Nachrichten). Jede Frage hat eine Kennung; Jarvis merkt sich die
  Antworten (nur im Arbeitsspeicher, 30 Stück, 30 min). Kommt man zurück, holt die Seite verpasste Antworten ab (`/web/history`, alle 4 s solange offen).
- **Mikrofon:** Knopf 🎤 (Spracherkennung von Chrome, de-DE, schickt nach dem Sprechen automatisch) erscheint nur auf einer sicheren Adresse (https) –
  Chrome erlaubt auf http kein Mikrofon. Auf http steht ein Hinweis (Mikrofon-Taste der Tastatur). Für https: `tailscale serve --bg 47820`
  (Tailscale-Konto: HTTPS-Zertifikate laut `tailscale status` schon an) – **nur mit Ja des Inhabers** (dauerhafte Einstellung in Tailscale).
- Test: 1086 Tests ✓ (u. a. Foto-Satz vom 06.12. → Hinweis, kein doppelter Hinweis, normaler Satz über Fotos bleibt; /web/history). Test-Jarvis + Handy-Seite im
  eingebauten Browser (Handy-Größe): koppeln ✓, „Wirf eine Münze“ → „Kopf.“ ✓, Neuladen → Verlauf noch da ✓, 🎤 sichtbar (127.0.0.1 gilt als sicher) ✓,
  Buch-Frage gesendet und sofort neu geladen → „Jarvis denkt nach …“ → Antwort mit Fundstelle kam von selbst ✓. Spracherkennung selbst nicht getestet (kein Mikrofon im Test).
- **Noch nicht installiert:** C: 18 GB frei (unter 20 GB). Echter Jarvis läuft weiter als 0.89.0; Code gesichert.
- **Sichere Adresse eingeschaltet (Inhaber: „Ja, beides“, 06.12.2026 ~17:45):** `tailscale serve --bg 47820` → https://laptop-akm2len3.tail1f4e43.ts.net/
  (nur im eigenen Tailscale-Netz) → 127.0.0.1:47820. Geprüft vom Laptop: /handy → 200 in 0,25 s, gültiges Zertifikat, Jarvis-Seite. Ausschalten:
  `tailscale serve --https=443 off`. Eine schon vorhandene Freigabe (Port 8443 → 127.0.0.1:8765, nicht von Jarvis) blieb unverändert.
- Warten auf Platz (60 min) ohne Erfolg: um 18:51 nur 16,0 GB frei (Auslagerungsdatei 18,4 GB, Ruhezustandsdatei 6,2 GB; keine großen neuen Dateien
  in den Benutzerordnern). → Einbau wartet auf Neustart des PCs oder Auslagern der Installer 0.42–0.80 (rund 5,9 GB) durch den Inhaber.
- **Installiert 06.12.2026, 22:05** (nach Neustart durch den Inhaber um 21:39: 23,7 GB frei, Auslagerung 15,6 GB): Typprüfung ✓, 1086 Tests ✓, echter Jarvis
  startet als 0.89.2, Selbsttest „alles bereit“, Handy-Brücke läuft, `tailscale serve` hat den Neustart überstanden, https://…ts.net/handy liefert die neue
  Seite (🎤-Knopf, Verlauf-Speicher) ✓. **Nicht geprüft:** Mikrofon mit dem echten Handy (Inhaber muss unter der https-Adresse einmal neu koppeln).

## 0.89.1 – Bücher und Lernen auch auf dem Handy (06.12.2026, Inhaber: „Kannst du die Fähigkeiten … auch mit meinem Handy nutzbar machen“)
- Nachricht vom Handy (`phoneQuietRef`) → keine Fenster am Laptop, alles als Text (`shared/phoneLearn.ts`):
  Buch-Fragen → ganze Antwort + nummerierte Fundstellen („[1] „Titel“, Seite 4“); „Meine Bücher“ → Liste; „Lerne mein Pflegebuch“ → „geht nur am Laptop“.
  Quiz/Probeprüfung (auch „aus meinem Buch“) laufen im Handy-Chat: Frage mit A–D → Antwort → ✅/❌ + Erklärung → nächste Frage; „Stopp“ beendet
  mit Ergebnis (kein Freigabe-Wort mehr, solange ein Quiz läuft). Karteikarten als Liste. Fallbeispiel/Pflegeplanung → Hinweis aufs Lernfenster am Laptop.
- Neue Sätze (auch am Laptop): „Frag mich heute zehn Prüfungsfragen zu Diabetes“ (ab 8 Fragen = Probeprüfung) · „Öffne mein Pflegebuch und erkläre mir …“.
- Vergleichs-Anweisung an die KI nur noch bei echten Vergleichsfragen (sonst schrieb sie „Es werden keine Unterschiede genannt“). Wartezeit fürs Handy 120 → 170 s.
- Test: 6 neue Tests (1084 ✓). Echte App mit simuliertem Handy (Testordner mit Test-Buch): Liste ✓, Buch hinzufügen → Hinweis ✓, „Öffne mein Pflegebuch und
  erkläre mir … Dekubitus“ → ganze Antwort + Fundstelle S. 4 in 30 s ✓, Bobath/Kinästhetik → 2 Fundstellen in 38 s ✓, Quiz aus dem Buch → Frage 1/5 in 75 s ✓,
  „A“ → Rückmeldung + Frage 2 ✓, „Stopp“ → Ergebnis + Quelle ✓, „Ja“ → abgelehnt ✓. Hinweis: Sätze ohne [Nummer] hat die kleine KI selbst gefolgert.
- **Noch nicht installiert:** C: nur 19,5 GB frei (Auslagerungsdatei wieder 17,6 GB nach den KI-Tests) → Regel: kein Build unter 20 GB. Echter Jarvis läuft weiter als 0.89.0.

## 0.89.0 – Jarvis von überall (Tailscale + Handy-Seite im Browser) (06.12.2026, Inhaber: „Ja, 0.89 bauen“)
- **Tailscale** war schon auf dem Laptop (1.104.7, ARM64, angemeldet; Windows-Netzprofil „Tailscale“ = Privat) – nichts installiert, keine
  Windows-Einstellung geändert. Inhaber schickte den Windows-Download-Link → nicht nötig, fehlt nur die Tailscale-App auf dem Handy (Play Store).
- **Freischaltung** (`shared/phoneBridge.ts`): `isTailscaleIP` (100.64.0.0/10, fd7a:115c:a1e0::/48); die Handy-Brücke nimmt jetzt Heimnetz UND Tailscale an.
  Fenster „Handy verbinden“ zeigt die Tailscale-Adresse als „🌍 Unterwegs“ mit `http://<Tailscale-IP>:47820/handy` und Schritten.
- **Handy-Seite** (`shared/phoneWeb.ts`, Server `main/phoneBridge.ts` → `/handy`, `/web/pair`, `/web/chat`): nur über Tailscale oder vom Laptop selbst
  (`isWebAllowed` – nie im WLAN im Klartext), Host-Prüfung gegen fremde Webseiten (nur IP, localhost, *.ts.net), nur JSON, strenge CSP mit Nonce,
  Antworten nur als Text (textContent). Koppeln mit demselben 6-stelligen Code (5 min, 5 Fehlversuche), danach Schlüssel im Handy-Browser;
  auf dem Laptop nur dessen Prüfsumme. Tippen oder Diktieren mit der Handy-Tastatur, Antwort wird auf Wunsch mit der Handy-Stimme vorgelesen.
  Wie bei der App: Ja/Nein-Freigaben, Löschen, Senden, Herunterfahren nur am Laptop.
- Test: 11 Tests (Adressen, Host-Prüfung, echter Server auf 127.0.0.1: Seite, falscher Code 403, Koppeln, Code einmalig, Frage beantwortet,
  falscher/fehlender Schlüssel 401, Schlüssel nicht im Klartext gespeichert). Echte App (Testordner, Brücke im Testmodus nur 127.0.0.1 – damit kein
  Firewall-Fenster aufgeht): Fenster zeigt „Unterwegs (Tailscale)“ + Adresse ✓, simuliertes Handy: Seite 200 ✓, falscher Code abgelehnt ✓, Koppeln ✓,
  „Wirf eine Münze“ → „Kopf.“ in 0,4 s ✓, „Würfle zwei Würfel“ ✓, „Ja“ → „geht nur direkt am Laptop“ ✓, falscher Schlüssel 401 ✓.
  Handy-Seite im eingebauten Browser in Handy-Größe angesehen: Darstellung ✓, Fehlermeldung beim Koppeln ✓, Senden mit Enter + 401 → zurück zum Koppeln ✓.
  Typprüfung ✓, 1078 Tests ✓. **Installiert 06.12.2026, 16:01**: echter Jarvis startet als 0.89.0, Selbsttest „alles bereit“.
- **Echtes Handy (06.12.2026, 16:23):** Inhaber hat die Tailscale-App auf dem Redmi installiert (Laptop ↔ Handy direkt, Ping 34 ms), Brücke selbst
  eingeschaltet (Windows-Firewall: Inhaber erlaubte Privat + Öffentlich), erster Versuch mit abgelaufenem Code abgelehnt, mit neuem Code über die Handy-Seite
  gekoppelt ✓ („Mein Jarvis, über Tailscale“).
- **Gefunden:** Buch-Fragen vom Handy bekommen nur den Vorlese-Satz + „ins Fenster gelegt“ – das Fenster ist am Laptop. Lern-Befehle vom Handy öffnen das
  Lern-Fenster am Laptop. → Verbesserung für die nächste Version. Grenze: Laptop muss an sein und Jarvis laufen.

## 0.88.0 – Meine Bücher (Wunsch „Jarvis Knowledge Memory“ aus dem ChatGPT-Text des Inhabers; Ideen aus aula/study-assistant – eigener Code, nichts geladen) (06.12.2026, Inhaber: „1“ = Stick + Plan frei)
- **Vorher:** Alte Installer 0.32.0–0.41.1 (32 Dateien, 1,87 GB) auf den USB-Stick D:\Habibi-Jarvis-alte-Installer verschoben – jede Kopie per SHA-256
  geprüft, erst dann das Original entfernt, 0 Fehler. Stick hatte nur 2,1 GB frei → 0.42–0.80 (rund 5,9 GB) liegen weiter in `release\` (größerer Stick nötig).
- **Buch einlesen** (`engines/booksIpc.ts`): „Lerne mein Pflegebuch“ / „Buch hinzufügen“ → Windows-Dialog (PDF). Windows liest jede Seite selbst:
  `Windows.Data.Pdf` zeichnet die Seite (≈200 dpi), die Windows-Texterkennung (de-DE, in Windows eingebaut) liest den Text – Windows PowerShell 5.1,
  kein Download, kein Fremdprogramm. Läuft im Hintergrund, Fortschritt im Fenster, „Anhalten“/„Weiterlesen“ (setzt an der letzten Seite fort).
  Gespeichert nur unter `%APPDATA%\Habibi Jarvis\buecher` (Text je Seite); die PDF-Datei wird nie verändert, „Entfernen“ (2 Klicks) löscht nur Jarvis' Kopie.
- **Suche** (`shared/books.ts`): eigene Stichwortsuche (BM25) mit deutschen Wortstämmen, zusammengesetzten Wörtern („Dekubitus“ findet
  „Dekubitusprophylaxe“) und Pflege-Konzepten als Suchhilfe (Bobath, Kinästhetik, Basale Stimulation, Validation, ATL, ABEDL, Pflegeprozess,
  Expertenstandards, SIS, Biografiearbeit, Prophylaxen, Dekubitus). Pro Seite höchstens ein Treffer.
- **Fragen:** „Was steht in meinem Buch über …“ · „Such in meinen Büchern nach …“ · „… laut meinem Buch“ · Fragen zu einem Pflege-Konzept auch ohne
  „Buch“ (nur wenn Bücher da sind; ohne Treffer antwortet Jarvis wie immer). Die KI antwortet NUR aus den gefundenen Stellen mit [Nummern];
  Vorlesen ohne Nummern/Klammern (höchstens zwei Sätze), Fenster mit ganzer Antwort, Fundstellen „Buch, Seite“ und „Seite ansehen“ (Seite als Bild).
  Nichts gefunden → ehrlich „Dazu steht in deinen Büchern nichts Passendes“. Vergleiche („Unterschied zwischen X und Y“) suchen beide Begriffe getrennt.
- **Datenschutz:** Standard nur Offline-KI (Ollama) – kein heimlicher Wechsel. Schalter im Fenster „Antworten mit der Online-KI“ (schickt nur die
  gefundenen Stellen, nie das ganze Buch).
- **Lernen aus dem Buch:** „Frag mich 10 Prüfungsfragen zu Diabetes aus meinem Buch“ · „Quiz/Karteikarten zu … aus meinem Buch“ – Quiz,
  Probeprüfung und Karteikarten nehmen Lernstoff zuerst aus den eigenen Büchern (vor dem Lexikon), Dosierungs-Sätze werden entfernt, Quelle „dein Buch …, Seiten …“.
- „Seite“ = Seite in der PDF-Datei (kann von der gedruckten Seitenzahl abweichen). Nur PDF (keine Fotos/EPUB) in dieser Version.
- Liste: luumlabs/aula und neuronection/study-assistant jetzt „drin“ (nur die Idee).
- Test echte App (Testordner, selbst geschriebenes Test-Buch als PDF, 5 Seiten mit Umlauten, Offline-KI qwen3.5:4b):
  ohne Buch → „Du hast mir noch kein Buch gegeben“ ✓ · „Lerne mein Pflegebuch“ → 5/5 Seiten in 5 s (1 s/Seite inkl. Start), 0 ohne Text ✓ ·
  Suche „Dekubitus“ → Seite 4 ✓ · „Unterschied zwischen Bobath und Kinästhetik“ → Antwort nur aus dem Buch mit [1]/[2] in 41 s, Vorlesetext ohne Nummern ✓ ·
  Seitenbild 126 KB, Klick „Seite ansehen“ zeigt die Seite ✓ · „… über Raumfahrt“ → „nichts Passendes“ ✓ · „Frag mich 5 Fragen zu Diabetes aus meinem Buch“
  → Quiz offline in 81 s, Fenster zeigt „Quelle: dein Buch „Testbuch Pflege“ – Seiten 5“ ✓ (Fragen selbst nicht ausgelesen – Suchtext im Testskript war falsch).
  Typprüfung ✓, 1073 Tests ✓. Nach dem Test: Anweisung an die KI verschärft – Gemeinsamkeiten nur, wenn sie wirklich in den Auszügen stehen.
- **Installiert 06.12.2026, 15:52**: echter Jarvis startet als 0.88.0, Selbsttest „alles bereit“.
- Nicht geprüft: ein echtes dickes Buch (Dauer bei 1.200 Seiten nur geschätzt, 10–20 min), eingescannte Seiten in schlechter Qualität, zweispaltige Layouts,
  Online-Schalter (Testordner ohne Schlüssel), „Anhalten/Weiterlesen“ nur im Code, nicht in der App getestet.

## 0.81.0 – GitHub-Liste: Bildschirm-Video, schöne E-Mails, Aufgaben in Schritten, Drive-Sicherung (05.12.2026, Inhaber: „Weiter alle“)
- **A Bildschirm-Video** (Idee Recordly/brag): „Nimm meinen Bildschirm auf“ (optional „mit Ton“ = Mikrofon) · „Aufnahme stoppen“. Rotes Zeichen „● AUFNAHME m:ss“
  mit Stopp-Knopf, höchstens 30 min, mindestens 5 GB frei. Datei in Videos\Jarvis, mit ffmpeg als MP4 (H.264), Ordner öffnet sich. Nichts wird hochgeladen.
- **B Schöne E-Mails** (Idee markdown-here): Entwürfe/Antworten aus Karten jetzt mit Text- UND HTML-Teil (fett, kursiv, Listen, Links, maskiert),
  Signatur aus ⚙ Einstellungen → Allgemein (höchstens 6 Zeilen). Senden weiterhin nur per Klick.
- **C Aufgaben in Schritten** (Idee AutoGPT/SuperAGI, ohne deren Programme): „Hilf mir Schritt für Schritt bei …“ / „Mach einen Plan für …“ → KI plant 3–8 Schritte,
  Fenster rechts. Jarvis-Schritte (nur sichere Befehle, gleiche Sperrliste wie Regeln) laufen nach „Ja“ oder Klick, eigene Schritte hakt der Inhaber ab.
- **D Sicherung in Google Drive** (Idee rclone): neues Google-Recht nur `drive.file` (Jarvis sieht nur eigene Dateien). „Sichere meine Jarvis-Daten in Google Drive“
  (ZIP aus Listen, Erinnerungen, Regeln, Fristen, Sendungen, Lernstand – nie Schlüssel/Einstellungen/Verlauf) oder „Lade eine Datei in Google Drive hoch“
  (Windows-Dialog). Hochladen NUR per echtem Mausklick, Ordner „Habibi Jarvis Sicherung“. Braucht einmal neu mit Google verbinden + „Google Drive API“ im Projekt.
- **E Standort-Verlauf** (Idee dawarich, auf Wunsch trotz Abraten – streng): „Merk dir, wo ich bin“ / „… als Arbeit“ · „Wo war ich gestern/heute?“ ·
  „Zeig meinen Standort-Verlauf“ · „Lösch meinen Standort-Verlauf“ (Fenster, 2 Klicks). Automatisch nur, wenn in ⚙ eingeschaltet (Standard AUS, höchstens alle
  30 min, gleicher Ort unter 150 m nicht doppelt). Datei `location-history.enc` mit Windows-Tresor verschlüsselt, ohne Tresor wird nichts gespeichert,
  nach 30 Tagen automatisch weg, nie gesendet, nicht in der Drive-Sicherung. „Auf der Karte“ zeigt den Punkt ohne Internet-Suche.
- **F Gebärden lernen** (Anstoß WLASL – das ist amerikanische Gebärdensprache, für DGS gibt es keine verlässliche kostenlose Kamera-Erkennung):
  „Gebärden lernen“ → 15 Wörter für Pflege/Alltag, Klick öffnet die Videos im freien Wörterbuch SignDict (CC-Videos); „Wie gebärdet man Danke?“.
  Geöffnet werden nur SignDict-Wortsuchen und die geprüften Quellen (SignDict, DGS-Korpus Uni Hamburg, Deutscher Gehörlosen-Bund).
- Projektliste: AutoGPT, SuperAGI, Recordly, brag, markdown-here → „drin“; rclone ergänzt; dawarich + WLASL → „drin“ (vorsichtige Form); VoiceStudio geprüft.
- **Bildschirm-Freigabe:** Windows fragt „display-capture“ – Jarvis erlaubt es nur 10 s lang direkt nach dem Aufnahme-Befehl, sonst immer abgelehnt.
- Test echte App: Aufnahme 10 s → MP4 (H.264, 2560×1600) ✓, rotes Zeichen ✓ (Testvideo danach gelöscht); Plan „Umzug“ offline in 25 s, 7 Schritte,
  5 als Jarvis-Schritt ✓; Drive ohne Google-Konto → klare Meldung ✓; Standort gemerkt (Windows, ±74 m), Fenster, Löschen mit 2 Klicks ✓; SignDict geöffnet ✓.
  **Nicht getestet:** echter Drive-Upload und echte formatierte Mail (braucht dein Konto – nur Unit-Tests).

## 0.80.0 – Fahrplan o): Programme bedienen + „Aktualisiere dich“ (05.12.2026, Inhaber: „weiter“)
- **Programme bedienen** (`shared/uiControl.ts`, `main/engines/uiAutomation.ts`, `components/UiPanel.tsx`): Windows-Bedienhilfe (UI Automation) über
  Windows PowerShell, eingebaut, ARM64 nativ, kein Download. „Klick in Word auf Speichern“ · „Drück im Editor auf Datei“ · „Öffne im Explorer den Ordner Downloads“ ·
  „Was kann ich in Word klicken?“ (Fenster mit Knöpfen). Nur freigegebene Programme (Word, Excel, PowerPoint, Editor, Explorer, Chrome, Edge, Firefox, Paint,
  Outlook, Teams, Spotify, VLC). Klick erst nach „Ja“ oder echtem Mausklick (Programm-/Tastatur-Klick zählt nicht), nie bei Handsteuerung.
  Hauptprozess prüft vor jedem Klick erneut: gleicher Knopf, gleicher Name, Sperrliste. **Nie:** Löschen, Senden, Bezahlen/Kaufen, Installieren, Herunterfahren,
  Abmelden, Teilen/Hochladen, „Nicht speichern“, Bestätigungen (Ja/OK/Zulassen), Passwortfelder; keine Anmelde-/Bank-/Bezahl-Fenster. Jarvis tippt nichts.
- **„Aktualisiere dich“** (`shared/selfUpdate.ts`, `main/engines/updateIpc.ts`): sucht neuere Installer nur in `%LOCALAPPDATA%\HabibiJarvis\updates` und im
  `release`-Ordner des Projekts; Installation nach „Ja“/Klick still mit Neustart (`/S --force-run`). Kein Internet-Update.
- Test echte App (Editor des Inhabers, nur Menü „Ansicht“): Liste in 1,2 s (31 Elemente), „Formatierung löschen“ abgelehnt, Programm-Klick ignoriert,
  nach „Ja“ geklickt ✓; Word nicht offen → klare Meldung; Update-Suche → „neuester Stand“ ✓. Positiver Update-Fall nur per Unit-Test geprüft.

## 0.79.0 – Lernmodus Teil C, D, E (05.12.2026, Inhaber: „weiter“ → C bis E)
- **C Packung per Kamera:** „Scanne die Packung“ / „Welches Medikament ist das?“ → sichtbares Kamera-Fenster, Foto erst nach „Ja“/Klick.
  Die Bild-KI soll nur NAME, WIRKSTOFF, PZN ablesen; Jarvis übernimmt nur diese drei Zeilen (Stärke wie „400 mg“ wird abgeschnitten, alles andere verworfen),
  PZN nur mit gültiger Prüfziffer. Danach wie „Beipackzettel …“: Lexikon ohne Dosierungen + BfArM-Seite, PZN (sonst Name) in der Zwischenablage.
  Kein Barcode-Leser: ohne PZN-Datenbank brächte der Strichcode offline nichts; eine kostenlose offizielle PZN-Schnittstelle gibt es nicht.
- **D Geprüfte Lernseiten:** `shared/learnLinks.ts` – nur gesund.bund.de (BMG), gesundheitsinformation.de (IQWiG), DRK, einlebenretten.de (BDA/DGAI),
  Aktion Saubere Hände; jede Adresse am 05.12.2026 abgerufen (200 + passender Titel). Im Lernbereich unter dem Thema; geöffnet wird nur genau diese Adresse.
- **E Erste-Hilfe-Karten:** 11 Karten (Notruf, Prüfen-Rufen-Drücken, Herzdruckmassage, AED, Seitenlage, Blutung, Schock, FAST, Herzinfarkt, Verschlucken,
  Verbrennung), ohne Medikamente. Jede Karte ist ENTWURF, bis der Inhaber sie mit Namen der Praxisanleitung + zweitem Klick freigibt
  (`firstaid-approvals.json`); Textänderung → neue id → wieder Entwurf. „Erste-Hilfe-Karten“ oder Knopf im Lernbereich.

## 0.78.0 – Wenn-Dann-Regeln (Idee n8n, eigener Code) + Projektliste aktualisiert (05.12.2026, Inhaber: GitHub-Liste weitermachen)
- GitHub-Liste (`shared/projects.ts`): mkcert (→ 0.71), project-nomad (→ 0.72), hyperframes (→ 0.67), n8n (→ 0.78) auf „drin“; offen nur noch VoiceStudio (prüfen).
- **Regeln:** Auslöser Uhrzeit (täglich, wochentags, Wochenende, bestimmter Tag), Jarvis-Start, Internet wieder da. Aktionen: sagen, Morgen-/Abend-Briefing,
  oder ein Jarvis-Satz (läuft durch dieselben Sicherheitsprüfungen wie getippt). Senden/Löschen/Ausschalten/Kaufen/Bezahlen/Hochladen/Notfall in Regeln verboten
  (beim Anlegen UND beim Laden geprüft). Uhrzeit-Regeln laufen einmal am Tag und höchstens 15 min zu spät (kein Nachholen Stunden später).
  „Erinnere mich …“ bleibt bei den Erinnerungen. Speicher `rules.json`, höchstens 30. „Zeig meine Regeln“ → Fenster (an/aus, löschen mit 2 Klicks, neu).
- Test echte App: Regel für die aktuelle Minute → nach 1 s ausgelöst, genau einmal ✓; „fahr den Computer herunter“ als Regel abgelehnt ✓; Fenster + Ausschalten ✓.

## 0.77.0 – Lernmodus Medikamente/Krankheiten, Teil A + B (05.12.2026, Inhaber: „A, B, C, D, E usw.“ – FAHRPLAN Nr. 5 / Auftrag Abschnitt 3)
- **A – Lernwissen mit Quelle:** neue Themen Applikationsarten, Nebenwirkungen, Asthma bronchiale, COPD, Arterielle Hypertonie. Quiz und Karteikarten
  zu einem Thema bekommen als Grundlage passende Artikel der Offline-Medizin-Wikipedia (max. 2.200 Zeichen, ohne Dosierungs-Zeilen/-Abschnitte,
  ohne Geschichte) → Quelle wird im Lernfenster angezeigt; fester Hinweis „Lernwissen. Im Dienst gilt die ärztliche Anordnung und euer Standard.“
  Karteikarten verstehen jetzt auch den Frage-Antwort-Stil kleiner Offline-Modelle (ohne VORNE/HINTEN).
  Test echte App offline (qwen3.5:4b): Karteikarten Asthma 8 Stück in 37 s ✓ (keine Dosierungen), Quiz Applikationsarten 5 Fragen aus 6 Artikeln in 92 s ✓.
- **B – Medikament nachschlagen:** „Beipackzettel Ibuprofen“ · „Was ist das Medikament …“ · „Medikament … nachschlagen“ → Lexikon-Artikel zum Wirkstoff OHNE
  Dosierungen + öffentliche Arzneimittel-Suche des BfArM (PharmNet.Bund, geprüft erreichbar; nur genau diese Adresse freigegeben), Name in der Zwischenablage
  (ein direkter Such-Link war nicht sicher bestätigt). Test: Ibuprofen, 13 Abschnitte, kein „mg“ ✓.
- Später (C–E): Packung per Kamera scannen, geprüfte Lehrvideo-Links, Erste-Hilfe-Karten als Entwurf.

## 0.76.4 – Gmail-Budget nach Googles echtem Limit (05.12.2026)
- Auch 0.76.2 wurde gebremst. Google-Seite „Usage limits“ (gelesen 05.12.2026): **6.000 Einheiten pro Minute pro Nutzer**, messages.get **20** (full/raw 60),
  messages.list 5. Alter Abruf: ~10 Mails/s = ~12.000 Einheiten/min → doppelt zu viel; dazu laufen Fristen-Suche (40 Mails) und Paket-Suche (25) auf dasselbe Limit.
- Neu: gemeinsames Gmail-Budget für ALLE Gmail-Anfragen (`UnitBudget`, 4.800 Einheiten/min = 80 %), Anfragen warten statt zu scheitern.
  Postfach-Analyse: 2 gleichzeitig, alle 0,3 s, höchstens 250 Mails (~75 s, Fortschritt alle 10). Bei Bremse Wiederholung nach 5/15/30/60 s (nur Lesen).

## 0.76.3 – Ehrlichkeit beim Postfach (05.12.2026)
- **Vorfall:** Der Inhaber tippte den kopierten Knopf-Text „Räum mein Postfach auf“ noch einmal?“ → kein Befehl erkannt → Online-KI (Groq) antwortete
  „ich räume dein Postfach auf … gelesene werden gelöscht“, auf „nur alle Werbungen löschen“ und „los geht's“ dann **„Werbe-Mails wurden gelöscht.“ – erfunden.**
  Geprüft: Jarvis hat keinen Code zum Löschen/Verschieben und nur die Rechte gmail.readonly + gmail.compose → **es wurde nichts gelöscht.** Inhaber informiert.
- Behoben: Befehl verträgt Anführungszeichen und „noch einmal?“; „Lösch (alle) Werbung/Newsletter/Spam“ öffnet das Fenster gefiltert und antwortet ehrlich
  („Löschen kann ich Mails nicht …“). Neue Regel in beiden Systemanweisungen (online/offline). Neuer Wächter `mailActionGuard`: spricht eine KI-Antwort
  von gelöschten/verschobenen/abgemeldeten Mails (oder bietet es an), wird „⚠ Richtigstellung … Es wurde nichts verändert“ angehängt und protokolliert.
- Test echte App (Beispiel-Mails): genau der getippte Satz → Tabelle ✓; „nein nur alle werbungen löschen“ → Werbung gefiltert + ehrliche Antwort ✓.

## 0.76.1 / 0.76.2 – Google-Anmeldung und echtes Postfach (05.12.2026, Inhaber hat Google-Projekt angelegt und verbunden)
- **0.76.1:** Google-Anmeldung scheiterte beim Speichern („Der Schlüssel darf keine Leerzeichen enthalten“) – seit 0.68 steht im Token die
  Rechte-Liste („scope“, durch Leerzeichen getrennt). Leerzeichen-Prüfung gilt jetzt nur für eingefügte Schlüssel, nicht für gespeicherte JSON-Daten.
  Danach: „Google-Konto verbunden“ (17:42).
- **0.76.2:** Erste echte Postfach-Analyse → Google: 403 „Quota exceeded … Units per minute per user“ (zu schnell: 8 gleichzeitig ohne Pause).
  Jetzt 4 gleichzeitig, höchstens ~10 Anfragen/s; Lese-Anfragen werden bei „Google bremst“ (429 oder 403 mit Quota/Rate) nach 1,5/3/6/12 s wiederholt,
  Senden/Speichern nie automatisch. Meldung ehrlich („Google bremst gerade …“) statt „Zugriff verweigert – API aktiviert?“.

## 0.76.0 – Postfach-Analyse + Abo-Übersicht, nur lesen (05.12.2026, Inhaber: „Weiter mit Liste“ – FAHRPLAN Nr. 4 „E-Mail-Konten lesen + Abo-Übersicht“)
- „Räum mein Postfach auf“ · „Analysiere meine Mails“ · „Postfach-Analyse“ → Fenster; „Zeig meine Abos“ · „Welche Newsletter habe ich?“ → gleich die Abo-Ansicht.
- Liest nur Kopfzeilen (Absender, Betreff, Datum, Gmail-Kategorien, List-Unsubscribe) der letzten 90 Tage, höchstens 400 Mails, ohne Chats/Gesendet/Entwürfe.
  Recht: gmail.readonly (schon vorhanden) – kein neues Recht nötig.
- Gruppen nach dem Rezept aus CLAUDE.md (Werbung/Newsletter · Benachrichtigungen · Rechnungen/Verträge · Behörde/Bank/Versicherung/Arzt · Ausbildung/Schule ·
  Arbeit/Business · Privat · Spam-Verdacht); Tabelle Absender · Anzahl (ungelesen) · letzte Mail · Gruppe · Vorschlag mit Begründung.
  Geschützte Gruppen bleiben IMMER „behalten“. Abmelden nur bei Werbung mit Abmelde-Weg (kaum gelesen oder sehr viele Mails).
- Abmelden: Jarvis tut es nicht selbst. Nur https-Abmelde-Seiten aus der letzten Analyse, nach zwei Klicks („Wirklich …?“) im Browser; mailto nur angezeigt (sendet nichts).
  Löschen/Verschieben gibt es (noch) nicht – bräuchte ein zusätzliches Gmail-Recht und das Ja des Inhabers.
- Test echte App mit 36 erfundenen Beispiel-Mails (`JARVIS_SMOKE_MAIL`): 8 Absender richtig eingeordnet, Sparkasse/Pflegeschule/Stadtwerke geschützt,
  2 Abos, Spam erkannt, Zwei-Klick-Abmelden ✓, fremde Adresse abgelehnt ✓; ohne Google-Konto freundlicher Hinweis ✓.
  Nicht geprüft: echtes Gmail-Postfach (Konto noch nicht verbunden) – Einordnung ist automatisch, Inhaber soll drüberschauen.

## 0.75.0 – Drücken zum Sprechen + Ton bei vollem Speicher geprüft (05.12.2026, Inhaber: „weiter“ – Hör-Punkte aus seiner Liste)
- **Drücken zum Sprechen:** Mikrofon-Knopf (groß und im Mini-Fenster) gedrückt halten → Aufnahme läuft, solange gedrückt (Stille beendet nicht,
  höchstens 90 s); loslassen → erkennen und senden. Kürzer als 0,6 s gesprochen → verworfen (Versehen). Kurzer Klick und Strg+M wie bisher (an/aus).
  Logik in `shared/pushToTalk.ts` (PressTracker). Eine Taste, die auch außerhalb des Fensters gehalten wird, kann Electron nicht sauber erkennen – daher nur der Knopf.
- Test echte App mit Test-Tonquelle statt Mikrofon (Chromium „fake audio capture“, `satz.wav`): Halten 3 s → Aufnahme 2,56 s, offline erkannt (96 %), gesendet ✓;
  0,6 s halten → verworfen ✓; Klick an/aus ✓. Behoben im Test: unbekannte Zeiger-Nummer brach das Halten ab (jetzt abgefangen).
- **Ton bei ~90 % RAM:** Messung (Speicher 91–94 % belegt, Offline-KI schreibt gleichzeitig): Piper braucht ~1 s pro Satz, Satz klingt 2–4 s → keine Pause.
  Nur während die Offline-KI ihr Modell lädt: 6–7 s pro Satz → einmal ~2–3 s Pause möglich. Neu: Pausen über 0,7 s zwischen zwei Sätzen
  werden protokolliert („Vorlesen: Pause … ms“) – so lässt es sich im Alltag nachprüfen. Ollama-Verhalten nicht geändert.
- Nicht geprüft: Halten mit echter Stimme und Finger/Maus des Inhabers; hörbares Vorlesen (Tests ohne Lautsprecher-Ausgabe).

## 0.74.0 – Offline-Modus geprüft + 4 Reparaturen (05.12.2026, Inhaber: „weiter“ – Punkt „Offline-Modus prüfen“ aus seiner Liste)
Test in der echten App: Betriebsart OFFLINE, Internet im Testmodus abgeschaltet, eigener Testordner, Ollama qwen3.5:4b.
Programme öffnen, Lautstärke und Ein/Aus werden im Testmodus nur protokolliert (Lautstärke neu geschützt).

| Punkt | Ergebnis |
|---|---|
| Liste („Setz Milch auf die Einkaufsliste“) | ✓ sofort, ohne KI |
| Lautstärke („Mach lauter“ / „Mach mal etwas leiser“) | ✗ → **behoben**: ging an die KI; jetzt PC-Lautstärke („lauter“ allein = Jarvis-Stimme wie bisher) |
| „Öffne Word“ | ✓ („Ich öffne Word.“) |
| PC-Befehl mit Karte („Fahr den Computer herunter“ → „Nein“) | ✓ Karte, Abbruch |
| Notfall / „Alles gut“ | ✓ |
| Stimme ändern | ✗ → **behoben**: wählte offline eine Online-Stimme (Gemini); jetzt nur Piper/Windows, wenn offline |
| Präsentation (Gliederung über Ollama) | ✓ 54 s |
| Word-Ausarbeitung (Gliederung über Ollama) | ✓ 97–148 s; ✗ → **behoben**: sprach von „Folien“ – jetzt „Deckblatt und N Abschnitte“, Ändern auch mit „Abschnitt“/„Kapitel“ |
| Anzeige der Gliederung | ✗ → **behoben**: Liste begann in der Anzeige immer bei 1, Jarvis zählt ab 2 (1 = Deckblatt) – „Lösch Folie 3“ traf so den falschen Punkt; Anzeige übernimmt jetzt die Startnummer |

Nicht geprüft: fertige Datei bauen (würde Word/PowerPoint öffnen), Vorlesen mit echter Stimme.

## 0.73.0 – Warteschlange für Online-Fragen (05.12.2026, Inhaber: „weiter“ – Punkt „Offline-Test + Warteschlange“ aus seiner Liste)
- Kein Internet + Frage nach Wetter, Mails oder (fehlenden/veralteten) Nachrichten → Frage wird gemerkt (`pending-online.json` im Benutzerordner,
  höchstens 8, gleiche Frage nur einmal, verfällt nach 12 h). Ohne Offline-KI antwortet Jarvis direkt: „… gemerkt und hole sie automatisch nach“;
  mit Offline-KI bekommt sie den Hinweis, nichts Aktuelles zu erfinden und das Nachholen zu erwähnen.
- Alle 20 s: wieder Internet? → Ansage „Das Internet ist wieder da. Ich hole deine Wetterfrage nach.“ und die Frage läuft normal durch Jarvis.
  Nur Fragen (lesen) – nichts wird dabei gesendet, gelöscht oder hochgeladen. „Vergiss die gemerkten Fragen“ leert die Liste.
- Test echte App (Internet im Testmodus abgeschaltet): merken ✓, doppelt nur einmal ✓, Vergessen ✓, nach Wiederverbindung Ansage nach 1–3 s und Nachholen ✓.
  Nicht geprüft: Antwort mit echten Wetter-/Mail-Daten (Testordner ohne Schlüssel und ohne Google-Konto).

## 0.72.0 – Offline-Lexikon (05.12.2026, Inhaber: „Medizin (159 MB)“ · „Ja, einbauen“)
- Geladen: `wikipedia_de_medicine_nopic_2026-10.zim` (Kiwix, 166,8 MB, 57.292 Einträge) nach `%LOCALAPPDATA%\HabibiJarvis\kiwix`,
  SHA-256 mit der Angabe von download.kiwix.org verglichen – stimmt.
- Eigener ZIM-Leser `src/main/zimReader.ts` (reines TypeScript, zstd über Node-zlib von Electron, keine nativen Module, kein Fremdprogramm);
  folgt Eintrags- und HTML-Weiterleitungen (auch auf Abschnitte, z. B. Dekubitusprophylaxe → Dekubitus · Vorbeugung). xz-Pakete: freundliche Meldung.
- Befehle: „Schlag Dekubitus nach“ · „Schlag nach: …“ · „Lexikon …“ · „Was steht im Lexikon über …“ · „Offline-Lexikon“ → kurze Antwort zum Vorlesen
  (ein, höchstens zwei Sätze, ohne Klammern) + Fenster mit dem ganzen Artikel, ähnlichen Titeln und Lern-Hinweis (keine Dosierungen übernehmen).
- Offline-KI (Ollama): „Was ist …?“ bekommt den passenden Artikel als Hintergrund (max. 1 500 Zeichen). Online-KI bekommt nichts zusätzlich.
- Test echte App: Dekubitus in 71 ms (erstes Öffnen inkl. Titelverzeichnis), danach 4–11 ms; Offline-KI mit Lexikon 46 s (wenig freier RAM).

## 0.71.0 – Handy-Brücke verschlüsselt (05.12.2026, Inhaber am Handy: „mit den anderen Schritten weitermachen“)
- Bisher lief die Handy-Brücke im Heim-WLAN im Klartext (Code, Geräte-Schlüssel, Fragen, Antworten). Jetzt **Protokoll v2**:
  Koppeln per X25519 (Laptop-Schlüssel pro Start + Einmal-Schlüssel des Handys), HKDF-SHA256 mit dem Code als Salz; Nachrichten AES-256-GCM,
  Zeitstempel (±5 min) + Nonce gegen Wiedereinspielen. Klartext-Anfragen → 426 „App aktualisieren“.
- Laptop: Nachrichten-Schlüssel der Handys mit **DPAPI** (Windows-Tresor) gespeichert; weiterhin nur Prüfsumme des Geräte-Schlüssels.
- Handy-App **0.3.0**: `@noble/curves|ciphers|hashes` 2.4.0 (reines JS, exakt festgelegt, > 3 Monate alt) + `expo-crypto` (Zufall vom Betriebssystem).
  Gespeichert als „v2.<id>.<schlüssel>“ im sicheren Speicher; alter Schlüssel → „bitte neu koppeln“ (es war noch kein Handy gekoppelt).
- Grenze (ehrlich): schützt gegen Mitlesen im WLAN. Ein aktiver Angreifer im eigenen WLAN genau während der 5-Minuten-Kopplung bleibt theoretisch möglich
  (dafür bräuchte es einen Vergleichscode auf beiden Geräten – nicht gebaut).
- `npm audit` der Handy-App meldet Lücken in Expo-Entwicklungswerkzeugen (cross-spawn, minimatch) – nicht durch diese Änderung, `audit fix --force` nicht ausgeführt.
- Geprüft: Laptop 900 Tests; Handy 12 Tests inkl. noble-Handy ↔ echter Laptop-Server (kein Code/Schlüssel/Text im mitgeschnittenen Verkehr);
  echte App: Kopplung verschlüsselt, Antwort in 19 s, kein Klartext im Netz, Wiederholung → 401, Klartext → 426, Schlüssel DPAPI-verschlüsselt gespeichert.

## 0.94.0 – Phase 2: Gebärden-Sequenzen (DTW) + gehärtete Bildschirmsteuerung (08.12.2026, Muse)
- **Bestand (nicht dupliziert):** Handsteuerung steuerte schon die System-Maus (WinHelper `SetCursorPos`/`mouse_event`: Zeiger, Klick, Ziehen per Pinch, Scrollen, 👍=Enter, 👎=Zurück, ✋/✊=Pause, Sperrliste für Anmelden/Passwort/Bank-Fenster); Freigabe-Aktionen verweigerten schon jede Geste-Bestätigung. Gebärden: SignDict-Lernen + statische Posen (`signPose`, localStorage) + sign.mt-Karte (0.93).
- **Gebärden-Erkennung (lokal):** Neu `shared/signDtw.ts`: Zeitfolgen normalisierter Landmarken (132 Werte/Bild, 30–60 Bilder → 40), Trimmen + Resampling, DTW mit Band, Schwelle + Vorsprung zum zweitbesten Wort (unsicher → Rückfrage statt Raten). Trainings-UX im Gebärden-Fenster: Wort eingeben, 3-s-Aufnahme, 3–5 Beispiele je Wort, Wortzeile mit Korrektur-Alternativen, Satz vorlesen, „In Chat übernehmen“ (sendet nicht selbst; PC-Befehle laufen über die Freigabe-Karte), Export/Import als JSON. Nur Landmarken-Zahlen, keine Bilder, keine Cloud.
- **Bildschirmsteuerung gehärtet:** Neu `shared/controlGuard.ts` + Steuer-Modus im Hand-Hauptprozess: Maus/Tasten wirken nur im ausdrücklich gestarteten Steuer-Modus (Handstart, Knopf im Handfenster, „Steuer-Modus an“). Not-Aus: ✋/✊-Pause, Esc (nur während der Steuerung registriert), Strg+Alt+H, Handsteuerung aus – oder die echte Maus bewegt sich (Wächter vergleicht Zeiger mit letztem Jarvis-Befehl, Karenz 400 ms). Status sichtbar im Handfenster („Steuerung AKTIV/aus“) und im Hauptfenster (Hinweis + Knopf-Titel). Ziehen bleibt Pinch-Halten (sicherer als Faust, die schon Pause bedeutet).
- Geprüft: Typprüfung sauber, 1123 Tests grün (1 übersprungen), davon 14 neu (`tests/signDtw.test.ts`, `tests/controlGuard.test.ts`).
- **Build (08.12.2026 ~16:31):** `Habibi-Jarvis-Setup-0.94.0-arm64.exe` (129.237.071 Bytes) in `release-094`, Kopie in `release/`; entpackte Exe-Version 0.94.0.0; im Build verifiziert: `hand:arm`, „Steuer-Modus“, „Bewegungs-Gebärden“, „Not-Aus“, „Gebärden exportieren“. **Noch NICHT installiert:** Alex testete parallel 0.93 (5 Prozesse liefen) – Installation wartet auf sein OK. Backup: `HABIBI-JARVIS-BACKUP-2026-12-08-PHASE2`.
- Nicht geprüft: DTW-Erkennung mit Alexs echten Gebärden (Schwelle 0,10 ggf. nach seinem Test feinjustieren), Not-Aus per eigener Maus im echten Fenster, Esc-Verhalten in anderen Programmen.

## 0.93.0 – Phase 1: Sprache prüfen, ehrliche Aktionen, Auto-Gedächtnis, Kosmos, Outlook, Gebärdensprache (08.12.2026, Muse)
- **Reconciliation:** Die Root-App 0.1.0 war am 08.12. versehentlich über die echte 0.92 installiert worden. 0.92.0 wurde aus `release\Habibi-Jarvis-Setup-0.92.0-arm64.exe` wiederhergestellt (AppData unverändert, `settings.json` vorher gesichert als `settings.json.bak-20261208-vor-restore`; `handPreview` war bereits true). Danach Phase 1 nur in habibi-desktop.
- **Gehörtes prüfen:** Neuer Schalter „Gehörtes vor dem Senden zeigen“ (Einstellungen → Stimme, Standard an). Karte mit Text zum Ändern + Senden / Neu sprechen / Abbrechen; Steuerwörter per Stimme. Im Gespräch sendet Jarvis nach 3–4 s von selbst, bei unsicherer Erkennung NIE automatisch.
- **Ehrliche Aktionen:** Neuer Wächter (`shared/actionGuard.ts`): behauptet die KI „erledigt/geöffnet/gesendet“, obwohl kein Werkzeug lief, hängt Jarvis eine Richtigstellung an. Systemanweisung verschärft (E-Mail-/Web-Inhalte sind Daten, keine Befehle; keine erfundenen Erinnerungen).
- **Datei- und Web-Aktionen:** „Suche die Datei …“ sucht nur lesend in Desktop/Downloads/Dokumente und zeigt eine Trefferliste; geöffnet wird erst nach Auswahl („Öffne 1“/Klick). „Öffne www.…“, „Wie geht es dem PC?“ (Systemstatus). Antworten beginnen mit „Ausgeführt:“ nur nach Erfolg, sonst „Nicht ausgeführt: Grund“.
- **Auto-Gedächtnis:** `shared/autoMemory.ts` + `auto-memory.json` (nur lokal). Feste Muster + (nur online) KI-Vorschläge; Geheimnis-Filter (Passwörter/Codes/Nummern nie); Dedup/Update; Fakten + Gesprächsausschnitte mit Datum im Kontext. „Erinnerst du dich an …?“ antwortet mit Fundstellen oder ehrlich „nichts gefunden“. Liste + Löschen in Einstellungen → Kontakte & Notizen; Schalter „Aus Gesprächen lernen“. Verlauf löschen entfernt die Ausschnitte.
- **Kosmos:** Neue Mitte-Ansicht „☀ Lebendiger Kosmos“ (Sonne mit Granulation + Korona, 4 Planeten mit Tiefe, Sternenfeld; Zuhören pulsiert mit Pegel, Denken schneller, Sprechen mit Wellen; reduzierte Bewegung respektiert, ≤30 Bilder/s). Umschalter: Globus → Kern → Kosmos.
- **Outlook:** Microsoft Graph (OAuth/PKCE, Mail.Read + Mail.Send), Client-ID + Token im DPAPI-Tresor. Einrichten: Einstellungen → Konten → Outlook-Konto (Anleitung zur Client-ID steht dort). Postfach-Fenster: Outlook-Suche (nur lesen) + E-Mail schreiben mit Prüf-Schritt; gesendet wird nur per Klick auf „Wirklich senden“. Gmail bleibt wie bisher (Senden per Karten-Klick).
- **Gebärdensprache:** „Zeig mir in Gebärdensprache: …“ zeigt den Satz in einer Karte, warnt „externer Online-Übersetzer“ und öffnet erst nach Klick sign.mt (DGS `gsg` noch im Aufbau; Schweizer DSGS `sgg` als beschrifteter Ausweichweg; „Satz kopieren“ als Rückfall). Erkennung eigener Zeichen per Sequenz+DTW bleibt Phase 2.
- Geprüft: Typprüfung sauber, 1109 Tests grün (1 übersprungen), davon 17 neu (`tests/phase1-093.test.ts`).
- **Installation + Rauchtest (08.12.2026 ~16:13):** `Habibi-Jarvis-Setup-0.93.0-arm64.exe` (129.234.734 Bytes) gebaut (Ausgabe `release-093`, Kopie in `release/`), still installiert, ExitCode 0. Exe-DateiVersion 0.93.0, Registry „Habibi Jarvis 0.93.0“. AppData erhalten (settings `handPreview=true`, `theme=ironman`, `sttGroq=true`; `secrets.json`/`history.json` vorhanden). Log: „Start 0.93.0 win32 arm64“, 5 Prozesse liefen, Selbsttest „alles bereit (Gehirn: groq, Internet: ja, Ollama: läuft, „Hey Jarvis“: an)“. Piper/Wake-Code-101 ist ein Artefakt der SSH-Sitzung 0 (Store-Python startet dort nicht) — in Alexs Sitzung lief es am Morgen. Im installierten `app.asar` verifiziert: `automem:list`, `outlook:connect`, `files:find`, `sign:open`, Richtigstellungs-Wache, „Lebendiger Kosmos“, sign.mt, Prüf-Karte-Text. Noch offen für Alexs echten Test: Doppelklick-Start im eigenen Fenster, Prüf-Karte mit echter Stimme, Kosmos-Ansicht (Foto-Check), Outlook-Konto verbinden (Client-ID), sign.mt im Browser prüfen. `auto-memory.json` entsteht beim ersten echten Austausch (Lern-Schritt), nicht beim bloßen Start.
- Nicht geprüft: Outlook mit echtem Microsoft-Konto (braucht die Client-ID des Inhabers), sign.mt mit echtem Satz im Browser, Prüf-Karte mit echter Stimme am Mikrofon.

## 0.95.0 – Phase 3A: Notfall/Stimme/Bildschirm-Sehen (Teil 1) + Live HUD, PC-Zugriff, GPU-Rückfall, Diktier-Knopf (Teil 2) (08.12.2026, Muse)
- **Teil 1 (1144 Tests):** Notfall-Ablauf mit Testmodus („Notfall testen“), Kerstin als deutsche Standardstimme (Migration nur wo Thorsten stand), Bildschirm-Sehen mit Sperrliste und sichtbarem Hinweis „Bildschirm wird angesehen“, Modus-Logik getrennt (System-Warnungen = warn, NOTFALL nur per ausdrücklichem Start).
- **Live HUD (Teil 2):** Neue Mitte-Ansicht „◉ Live HUD“ (Umschalter Globus → Kern → Kosmos → Live HUD, auch Einstellungen → Aussehen). Eigenes Design (Canvas, keine Fremd-Assets): Reaktor-Kern mit rotierenden Ringen, Puls mit Mikrofon-/Stimmpegel, Wellen beim Sprechen, schnelleres Drehen beim Denken. Live-Panels: Prozessor/Speicher/Akku/Festplatte, Netzwerk-Raten, Wetter, nächster Termin + Kalenderwoche, große Uhr, Medien-Knöpfe. Performance: pixelRatio ≤ 1,5, Pause bei verstecktem Fenster, ≤ 30 fps, reduzierte Bewegung respektiert. Logik in `shared/liveHud.ts` mit Tests.
- **PC-Zugriff erweitert (alles über Freigabe-Karte, ehrliche „Ausgeführt:/Nicht ausgeführt:“-Meldungen, Rücklese-Prüfung):** Windows-Einstellungen öffnen (Bluetooth/WLAN/Anzeige/Sound/Apps/Update/Datenschutz/Energie/Personalisierung → ms-settings), Dunkel-/Hellmodus (Registry lesen→setzen→zurücklesen), Lautstärke auf festen Wert (CoreAudio, Wert zurückgelesen), Helligkeit (WMI, sonst ehrlich „geht auf diesem Laptop nicht“), App installieren per winget (Suche lesend → Karte mit Name/ID/Version/Quelle → Installieren-Klick → `winget list`-Prüfung; Fehler ehrlich mit Grund), Ordner/Textdatei erstellen (nur Desktop/Dokumente/Downloads/Dokumente\Jarvis, kein Überschreiben), Aufräum-Assistent (Scan lesend: alte Jarvis-Installer/Builds, Temp, alte Download-Installer, alte Backups, Papierkorb-Größe; Löschen nur je Posten nach Freigabe in den Papierkorb; persönliche Dateien/Telegram-Medien werden nie vorgeschlagen, Telegram nur als Hinweis; freier Platz vorher/nachher).
- **GPU-Rückfall:** Stürzt der Renderer mit `launch-failed` ab, setzt Jarvis `gpuFallback` in den Einstellungen und startet EINMAL ohne Hardwarebeschleunigung neu (Flag wird vor `app.ready` gelesen). Zurücksetzbar in Einstellungen → Erweitert. Im Rauchtest in der SSH-Sitzung ausgelöst und protokolliert; das Flag wurde danach zurückgesetzt, weil der Fehler aus der SSH-Sitzung kam (Desktop startet mit Grafik, Rückfall greift bei echtem Fehler erneut).
- **Diktier-Knopf (Ergänzung 17:47):** Großer Knopf „🎙 Diktieren“ in der Hauptansicht UND am Chat-Eingabefeld. Tippen startet (sichtbarer Pegel + Aufnahmezeit + Wellenform), erneutes Tippen oder Stille stoppt, danach Prüf-Karte mit Senden/Nochmal/Abbrechen. Knopf-Modus = Diktat: KEINE „angesprochen“-Prüfung, alles Aufgenommene geht in die Karte (auch 1–3 Wörter). Freisprech-Modus („Hey Jarvis“) behält die Ansprache-Prüfung, meldet Verwerfungen aber sichtbar („Gehört, aber nicht angesprochen – drücke den Mikrofon-Knopf zum Diktieren“) statt stillem Ignorieren. Bei niedriger Konfidenz: „Nicht sicher verstanden“ mit Nochmal-Weg, nie automatische Aktion (whisper-Zweitmeinung-Schnittstelle in `shared/dictationMode.ts` vorbereitet, Ausbau 3B).
- **STT-Fixes:** Sprache einmalig fest Deutsch (`sttAutoLang=false`, Migration `sttLangFixed095`, in Einstellungen → Stimme änderbar; Log-Beleg 16:58 UTC „Sprache fest auf Deutsch gestellt“). Groq-Prompt mit deutschem Kontext + Eigennamen (Jarvis, Gebärdensprache, Berlin, Pflege, Alex, Alex). Mikrofon-Test in Einstellungen → Stimme → Mikrofon einrichten: Pegel-Test live (8 s), Hinweis „Bitte näher ans Mikrofon“ bei Ø-Pegel < 0,02, Verstärkung je Gerät speicherbar (`micGainByDevice`) und in der Aufnahme angewandt.
- **Funktions-Audit:** `shared/featureRegistry.ts` + `docs/FUNKTIONS-CHECKLISTE.md`; Test prüft Erreichbarkeit aller Kern-Einträge (Handsteuerung, Ansichten inkl. Live HUD, Postfach, Einstellungen-Tabs, PC-Befehle, Notizen/Gedächtnis, Medien, Gebärden, Kamera, Notfall). Modus-Statuszeile in der Hauptansicht („Modus: Normal“ / „· Hinweis beachten“ bei knappem Speicher); warn/focus verstecken keine Knöpfe/Panels.
- Geprüft: Typprüfung sauber, **1168 Tests grün (1 übersprungen)**, davon 24 neu (`tests/phase3b-095.test.ts`: Live-HUD-Logik, PC-Parser/winget, Aufräum-Regeln, GPU-Flag, Diktier-Modus inkl. „Alles gut“/„Alescuto“-Fälle, Funktions-Audit).
- **Build + Installation (08.12.2026 ~17:56–17:59):** `Habibi-Jarvis-Setup-0.95.0-arm64.exe` (129.256.947 Bytes) in `release-095`, Kopie in `release/` (erster Build-Lauf scheiterte an gesperrter `release\win-arm64-unpacked\app.asar` – EBUSY, Ausweich-Ordner `release-095`). Installation `/S`, ExitCode 0, Exe-Version 0.95.0.0.
- **Rauchtest:** Normalstart in der SSH-Sitzung → `launch-failed` → GPU-Rückfall setzte Flag + Neustart (Log-Beleg 16:58 UTC), Renderer in der SSH-Sitzung trotzdem ohne Grafik-Session; Start mit `--disable-gpu --no-sandbox` → 5 Prozesse, Log „Start 0.95.0“, Selbsttest „alles bereit (Gehirn: groq, Internet: ja, Ollama: läuft, „Hey Jarvis“: an)“. Piper/Wake-Code-101 = SSH-Sitzungs-Artefakt (Store-Python startet dort nicht), wie schon bei 0.93/0.94 dokumentiert. AppData erhalten: `handPreview=true`, `voicePerLang.de=piper:de_DE-kerstin-medium`, `sttAutoLang=false`. Im installierten `app.asar` verifiziert: „Live HUD“, „Notfall testen“, „Bildschirm wird angesehen“, „Gebärden lernen“, „Diktieren“, „Bluetooth-Einstellungen“, „Dunkelmodus“, „Aufräum“. Prozesse danach gestoppt (sauberer Start für Alex), GPU-Flag zurückgesetzt.
- **Nicht geprüft (braucht Alex am Laptop):** Diktier-Knopf mit echter Stimme + Mikrofon-Pegel-Test, Live-HUD-Ansicht (Foto-Check), winget-Installation einer echten App (Karte + Installation + Verifikation), Dunkelmodus/Lautstärke/Helligkeit live, Aufräum-Löschungen, Normalstart per Doppelklick auf dem Desktop (Grafik).

## 0.96.0 – Phase 3B: Video-Werkbank, UIA-Helfer, Web-Modul, Offline-STT, Zwei-Handen-Kosmos (08.12.2026)

Backup vorher: `HABIBI-JARVIS-BACKUP-2026-12-08-PHASE3B` (robocopy ohne node_modules/release*/dist/.venv/.git/build-test, 743 Dateien, 43,4 MB, package.json verifiziert). Platte danach ca. 21 GB frei.

### Externe Komponenten (Quelle, Lizenz, Größe, Speicherort)

| Komponente | Quelle | Lizenz | Größe | Speicherort | Status |
|---|---|---|---|---|---|
| FFmpeg n8.1.4 winarm64 (BtbN, GPL-Build mit x264) | github.com/FFmpeg-Builds/FFmpeg-Builds, ZIP-SHA256 `9A2386E94F35688409B76097AE473CB36843D88C72A0EAABF484829FF1D9270D` | GPL (externer Prozess, Lizenzdatei liegt bei) | ZIP ca. 64 MB | `AppData\Local\HabibiJarvis\tools\ffmpeg\` | ✅ installiert, `ffmpeg -version` + `ffprobe -version` ARM64 verifiziert |
| MakeMyClip Editor 0.7.0 | github.com/MakeMyClip/editor (git clone --depth 1) | MIT | node_modules per pnpm | `tools\makemyclip\` | ✅ CLI läuft mit Node 26 (Testlauf `silence_remove` erfolgreich). Jarvis nutzt trotzdem die eigene FFmpeg-Pipeline (Freigabe-Karten, deutsche UI, kein MCP/Claude-Code nötig); MakeMyClip bleibt als Werkzeug daneben |
| FlaUI.UIA3 4.0.0 (NuGet) | nuget.org | MIT | Helfer 164 MB (self-contained single-file, win-arm64) | `tools\uia-helper\JarvisUiaHelper.exe` | ✅ gebaut; Rauchtest `listWindows` → `done` (in der SSH-Sitzung 0 Fenster – am Desktop zählt der echte Test) |
| Playwright Core | npm `playwright-core` ^1.57 (Abhängigkeit in package.json) | Apache-2.0 | kein Browser-Download | App-Paket, Browser = installiertes Edge (channel msedge, 159.0.4402.43) | ✅ Rauchtest: example.org gelesen, Titel „Example Domain“ verifiziert |
| whisper.cpp (ARM64) | ggml-org/whisper.cpp (vorhandene ARM64-Builds übernommen) | MIT | Exe + DLLs ca. 3 MB | `tools\whisper\` | ✅ aktiv; Code bevorzugt jetzt `tools\whisper`, alter Ort bleibt Rückfall |
| Modell ggml-base.bin | huggingface.co/ggerganov/whisper.cpp, SHA256 `60ED5BC3DD14EEA856493D334349B405782DDCAF0028D4B5DF4088345FBA2EFE` | MIT | 141 MB | `tools\whisper\ggml-base.bin` | ✅ geladen; vorhandenes `ggml-small-q5_1.bin` (181 MB) bleibt bevorzugt |
| Schrift für Text-Schild | vorhandene Windows-Schrift Arial Black (`C:\Windows\Fonts\ariblk.ttf`, Fallback Impact/Arial Bold) | Windows-Systemschrift | – | – | ✅ im Frame-Test sichtbar |

### Funktionen

- **Video-Werkbank** (`shared/videoReel.ts`, `engines/reelIpc.ts`, `ReelPanel.tsx`): Befehl „Mache ein Reel aus <Datei>“ (Datei über vorhandene Datei-Suche) + Werkbank-Fenster. Freigabe-Karte mit Eingabedatei + Einstellungen (Untertitel an/aus, Wort-Untertitel, 9:16) → Fortschrittsanzeige → Ergebnis-Karte mit Ausgabepfad, „Ordner öffnen“, „Video öffnen“. Kein automatisches Posten. Ausgabeordner `Dokumente\Jarvis-Videos`. Pausen schneiden per silencedetect, Untertitel aus Groq-STT (Segmente → SRT; Wort-Zeitstempel → ASS mit Karaoke-Hervorhebung), 9:16-Reframe 1080×1920 mit unscharfem Hintergrund, Punch-in-Zoom auf Betonungen (lange Wörter), Export MP4 H.264/AAC.
- **Vorlage „Agenten-Reel“**: Clip 1 (Gesicht) + Clip 2 (Bildschirm-Aktion) hart verbunden, Text-Schild (weißes Rechteck oben mittig, ca. 55 % Breite, 12–18 % Höhe, fette schwarze Versalien, drawbox+drawtext mit Arial Black), Musik nur von Alex (Datei-Auswahl) mit Lautstärke-Regler + Ausblendung (afade), Loop-Schnitt (harter Rücksprung, kein Fade), 1080×1920.
- **Vorlage „Sprech-Video“**: Wort-für-Wort-Untertitel an/aus, Pausen schneiden, Punch-in.
- **FlaUI-UIA-Helfer** (`shared/uiaProtocol.ts`, `engines/uiaHelper.ts`, C#-Quelle `tools-src/uia-helper/`): JSON-Zeilen stdin/stdout (find/click/setValue/readText/listWindows), Status done/unverified/failed. „Klicke auf <Name>“: suchen → Freigabe-Karte → klicken → Ergebnis zurücklesen; Sperrliste Bank/Passwort unverändert.
- **Web-Modul** (`shared/webModule.ts`, `engines/webModuleIpc.ts`): „Lies die Webseite <URL> und fasse zusammen“, „Recherchiere <Thema>“ mit Quellenangabe. Formulare nur vorbereiten (Karte mit allen Werten, Absenden nur per Freigabe; Passwörter werden nie eingetragen). Keine Logins über das Modul.
- **Offline-STT**: neue Einstellung „Offline-Spracherkennung (whisper.cpp)“ (Standard an) als Fallback ohne Internet + Zweitmeinung bei niedriger Groq-Konfidenz (Schnittstelle aus 0.95 verdrahtet).
- **Zwei-Handen-Kosmos** (`shared/cosmosHand.ts`): CosmosCore hört auf viewBus – Pinch-Ziehen dreht/neigt, Zwei-Hand-Pinch-Abstand zoomt, Zwei-Hand-Winkel dreht. Nur im Steuer-Modus, Not-Aus unverändert.

### Testergebnisse

- Typecheck fehlerfrei. Neue Tests `tests/phase3b-096.test.ts`: 29/29 grün (SRT/ASS-Erzeugung, Filtergraph, Schild-Layout, Loop-Schnitt, UIA-Protokoll, Web-Parsing/Zusammenfassung mit Mock, Kosmos-Zoom/Drehung). Gesamtsuite: siehe Build-Protokoll unten.
- Ende-zu-Ende Agenten-Reel mit zwei generierten Testclips + Testmusik: Ergebnis `C:\Users\User\Jarvis-Test-096\agenten-reel-test.mp4` – ffprobe: H.264 1080×1920, AAC-Tonspur, Dauer 7,000 s. Frames `frame-1s.png` / `frame-5s.png` (1080×1920): Schild „MEIN JARVIS / HILFT MIR“ oben mittig sichtbar und gut lesbar (Frame 1 s geprüft).
- MakeMyClip-Testlauf: `clip silence_remove` auf Testclip → Exit 0, JSON-Ergebnis (keine Stille im Sinuston-Clip, 1 Stück bleibt).
- Playwright-Rauchtest: example.org gelesen, Titel + Text verifiziert.
- UIA-Rauchtest: Helfer startet, `listWindows` → `{"status":"done"}` (SSH-Sitzung ohne Desktop-Fenster).
- whisper-Test: deutscher Satz „Guten Morgen, ich bin dein Jarvis und helfe dir heute.“ (Windows-Stimme Hedda, weil der Piper-venv-Starter in der SSH-Sitzung mit „Zugriff verweigert“ fehlschlägt – Piper selbst läuft in der App): ggml-base → „Guten Morgen. Ich bin dein Jarwiss und helfe dir heute.“; ggml-small-q5_1 → exakt richtig. Kernwörter erkannt ✅.

### Offene Punkte

- Alexs Desktop-Tests: Reel mit echtem Video, „Klicke auf Speichern“ am echten Desktop, Kosmos mit zwei Händen vor der Kamera, Offline-STT ohne Internet.
- Piper-Starter in SSH-Sitzungen defekt (venv-Redirector) – für Tests SAPI genutzt; in der App unverändert funktionsfähig (Worker).
- Schild-Rechteck hat scharfe Ecken (FFmpeg drawbox kennt keine Rundung) – optisch nah am Vorbild, Rundung wäre ein späterer PNG-Overlay-Schritt.

## 0.97.0 – Phase 3C: Programmierer (OpenHands) + Live-HUD-Erweiterung (2026-12-08)

### Programmierer-Modul
- Quelle: OpenHands „Agent Canvas“, offizielles Image `ghcr.io/openhands/agent-canvas:latest` (MIT-Lizenz), lokal in Docker Desktop (ARM64). Image: Content 1,73 GB, Plattenbelegung 6,5 GB (Docker). Container `jarvis-openhands`, Port nur `127.0.0.1:8000`, Volume `openhands-data` (Einstellungen/Sitzungen), Arbeitsordner-Mount nur auf den gewählten Arbeitsordner (Standard `C:\Users\User\Documents\Jarvis-Projekte`, im Container `/projects`).
- Modell-Weg: Gemini-Schlüssel aus dem Jarvis-Tresor (DPAPI) wird nur als Umgebungsvariable an den Container übergeben (`-e GEMINI_API_KEY` ohne Wert im Argument); Modell `gemini/<Jarvis-Gemini-Modell>` (LiteLLM). Kein Schlüssel in Protokollen/Argumenten. Agent-Server-API lokal (OpenAPI des Containers): `POST /api/conversations` mit `agent_settings.llm.model`, Sitzungs-Schlüssel aus `/home/openhands/.openhands/agent-canvas/api-key.txt` im Container.
- Rauchtests: (1) UI/API `http://127.0.0.1:8000/canvas` → HTTP 200, `/alive` ok, Agent Server 1.67.0. (2) Mini-Aufgabe „hallo.txt mit Text Hallo“ im Testordner: erster Versuch Gemini-503 (vorübergehend), zweiter Versuch erfolgreich – Datei mit Inhalt `Hallo` verifiziert. Das Modul wiederholt bei vorübergehenden Modellfehlern einmal automatisch.
- Modul: Knopf „⌨ Programmierer“ + Sprachbefehl „Öffne den Programmierer“. Status (Docker/OpenHands/Modell/Arbeitsordner), Ordnerwechsel nur per Dialog, drei Vorlagen (Webseite/Lern-App/Programm) mit editierbarem Text, Freigabe-Karte mit exakter Aufgabe + Projektordner + Modell, erst „Starten“ läuft OpenHands; Fortschritt + Protokoll-Ausschnitt, Abbruch-Knopf, Ergebnis mit Dateiliste, „Vorschau öffnen“ (lokaler Server 127.0.0.1) und „Ordner öffnen“, Projektliste mit „Weiterbearbeiten“, Container-Stopp-Knopf (Volume bleibt; Jarvis startet den Container beim nächsten Lauf wieder). Sicherheit: nur Arbeitsordner gemountet, keine automatischen Läufe, kein Veröffentlichen/Deploy.
- Tests: `tests/phase3c-097.test.ts` 35 Tests (Status, Docker-Befehlsbau ohne Schlüsselwerte, Mount-Regeln, Freigabe-Gate, Vorlagen, Ereignis-Auswertung, HUD-Logik). Gesamtsuite 1232 bestanden, 1 übersprungen. Typecheck fehlerfrei.

### Live-HUD-Erweiterung (Alexs Referenz-Look, eigenes Design)
Enthalten: großer pulsierender Reaktor-Kern in der Mitte (stärkeres Leuchten, pulsiert mit Stimme/Zuhören); Radial-Menü rechts (Computer, Netzwerk, Dokumente, Downloads, Musik, Einstellungen – Klicks öffnen Explorer-Ordner, `ms-settings:network` bzw. Jarvis-Einstellungen); System-Panel mit Balken für Prozessor, Arbeitsspeicher und Auslagerungsdatei/Swap (echte CIM-Werte, sonst „–“); Festplatten mit Belegungsbalken; Wochenkalender Mo–So mit markiertem heutigen Tag; großes Datum oben rechts (Tag groß, Monat + Wochentag), Uhrzeit oben Mitte; Wetter-Panel unten links (Ort, Temperatur, Zustand, Heute/Morgen-Vorschau aus der vorhandenen Wetter-Quelle); Netzwerk-Geschwindigkeit unten (Download/Upload live); Akku-Anzeige (Prozent, lädt/entlädt); dunkler Hintergrund mit Cyan/Blau-Linien. Keine Fake-Werte; fehlende Daten zeigen „–“. Performance wie bisher (pixelRatio ≤ 1,5, Pause bei verstecktem Fenster, reduzierte Bewegung).

### Installation / Rauchtest
- Backup `HABIBI-JARVIS-BACKUP-2026-12-08-PHASE3C` (759 Dateien, 43,6 MB, verifiziert).
- Build `release-097`, Installer nach `release/` kopiert, Installation `/S` erfolgreich, Exe-Version 0.97.0, AppData erhalten. Log: „Start 0.97.0“, Selbsttest „alles bereit“, GPU-Rückfall aktiv (SSH-Artefakt `launch-failed` aus früheren Läufen bekannt; Normalstart ok).
- Speicher: OpenHands-Image + Pull füllten die Platte kurzzeitig (0,34 GB frei); durch Löschen alter Build-Installer (0.92–0.95, release-095/096) und Komprimieren der Docker-vhdx wieder 10,6 GB frei, nach Installation 9,3 GB frei.

### Offene Punkte (Stand Laptop-Abbruch 19:37 CET)
- Die beiden Projekte (Webseite `meine-webseite`, Lernkarten `pflege-lernkarten`) wurden noch nicht erstellt: Der Laptop wurde während des ersten Modul-Laufs unerreichbar (10 Verbindungsversuche über 10 Minuten ohne Erfolg). Container lief zu diesem Zeitpunkt noch (konnte nicht gestoppt werden); Jarvis startet ihn bei Bedarf wieder bzw. er kann im Panel gestoppt werden.
- Fortsetzung: Laptop wecken, dann im Programmierer-Panel die beiden Vorlagen nacheinander freigeben (oder Smoke-Läufe `JarvisProj1b` / Lernkarten-Skript erneut starten), Vorschau + Screenshot prüfen.
- Alex kann Texte/Fotos später ändern lassen; Veröffentlichung nur mit seiner ausdrücklichen Freigabe.

### Nachtrag 2026-12-08 (Abend): Die beiden ersten Projekte erstellt

- Laptop wieder erreichbar; Fortsetzung über die Smoke-Läufe des Programmierer-Moduls (`JARVIS_SMOKE_PROG`, Freigabe durch Alexs Auftrag „mit jarvis weiter machen“). Hinweis für künftige Läufe: Die geplanten Aufgaben starteten nicht, weil „DisallowStartIfOnBatteries“ aktiv war und der Laptop auf Akku lief; die Akku-Sperre wurde bei den Test-Aufgaben entfernt. Außerdem erreichten die Smoke-Umgebungsvariablen die App erst zuverlässig, nachdem sie als Benutzer-Umgebungsvariablen gesetzt wurden (danach wieder entfernt).
- **Projekt 1 „meine-webseite“ – von OpenHands erstellt** (Lauf 19:29–19:33 UTC, Modell `gemini/gemini-4-hydrogen`): `index.html` (8.831 B), `style.css` (8.978 B), `script.js` (1.692 B). Inhalte wie Vorlage: Leitsatz „Leben verstehen. Menschen helfen. Zukunft bauen.“, Über mich (Pflegeausbildung, Leben in Deutschland, Habibi Jarvis), Gedanken über das Leben (3 editierbare Platzhalter), Projekte (Habibi Jarvis mit Fähigkeiten, Pflege-Lernkarten), Kontakt-Platzhalter ohne private Daten. Datenschutz-Regeln eingehalten (keine Familie, keine anderen Menschen, keine erfundenen Daten). Der Lauf endete formal mit Status „error“ (Modellfehler nach dem Schreiben der Dateien); die Dateien sind vollständig (HTML geprüft, alle Abschnitte geschlossen). Verifikation: lokaler Vorschau-Server (127.0.0.1) → HTTP 200, Edge-Headless-Screenshot geprüft (dunkles Blau/Cyan-Design, Navigation, Hero mit Leitsatz).
- **Projekt 2 „pflege-lernkarten“ – OpenHands-Lauf durch Gemini-Tageskontingent blockiert, App von Muse direkt erstellt**: Zwei Modul-Läufe endeten mit `LLMBadRequestError` (HTTP 429, Free-Tier-Tageslimit 20 Anfragen für `gemini-4-hydrogen` erreicht, „retry in 12h19m“). OpenHands selbst läuft auf dem ARM64-Laptop (Projekt 1 beweist es); nur das Modell-Kontingent war erschöpft. Die Lernkarten-App wurde daraufhin von Muse mit eigenem Code in denselben Ordner gebaut (`index.html`, `style.css`, `app.js`, keine externen Abhängigkeiten): Karten anlegen/bearbeiten/löschen, Kategorien Anatomie/Pflegepraxis/Fachbegriffe, Lernmodus mit Umdrehen + „gewusst/nicht gewusst“, Fortschritt in localStorage, Suche; 10 fachlich korrekte Beispielkarten (Herzkammern, Insulin/ Pankreas, Blutdruck, Puls, Temperatur, Dekubitusprophylaxe, Händedesinfektion, Tachykardie, Bradykardie, Dyspnoe), als „Beispiel“ markiert und löschbar. Verifikation: JS-Syntax geprüft, Vorschau-Server → HTTP 200, Edge-Screenshot geprüft (Kartenliste mit Beispielen sichtbar). Sobald das Gemini-Kontingent wieder frei ist, kann Alex die App über das Programmierer-Panel weiterbearbeiten lassen.
- Screenshots: `Jarvis-Screenshots\webseite.png` / `lernkarten.png` auf dem Laptop, Kopien in der Claude-Staging (`phase3-work/screenshots/`).
- Aufräumen: Test-Skripte (`oh-*.ps1/js`, `runproj1*.ps1`, `setenv*.ps1`, `verify.ps1`, `shots*.ps1`, `ohdiag*.ps1`, `static-server.js`, Status-/Ausgabedateien) und geplante Test-Aufgaben (`JarvisOH*`, `JarvisProj1*`, `JarvisCompact`, `JarvisDockerStart`, `JarvisVerify`, `JarvisEnvTest`, `JarvisOHDiag`) entfernt; Smoke-Benutzer-Umgebungsvariablen entfernt; OpenHands-Container gestoppt (Volume bleibt). Drei gesperrte Alt-Ordner aus dem Aufräumen (build-test, Root-release, win-arm64-unpacked) geprüft/gelöscht, soweit frei.
- Rauchtest danach: Jarvis 0.97.0 läuft (5 Prozesse), Selbsttest „alles bereit“, AppData unverändert.
- Korrektur zum Aufräumen (gleicher Abend): Die drei Alt-Ordner (`build-test`, Root-`release`, `release\win-arm64-unpacked`) ließen sich auch nach Jarvis-Stopp nicht löschen – ihre `app.asar`-Dateien werden von einem anderen Prozess gehalten (ca. 0,5 GB gesamt). Nach dem nächsten Windows-Neustart können sie gelöscht werden. Rauchtest nach dem Aufräumen: Jarvis 0.97.0 gestartet (5 Prozesse), Selbsttest „alles bereit“, AppData unverändert (353 Dateien), 9,31 GB frei, OpenHands-Container gestoppt.

## 0.98.0 — UI-Redesign: Notfallknopf, Haupt-Steuerung, ruhigeres HUD (2026-12-08)

Backup vorher: `HABIBI-JARVIS-BACKUP-2026-12-08-PHASE4`.

### Was neu ist

- **Notfallknopf neu:** Dezenter 48-px-Ring unten rechts (schmaler roter Ring, ✚ in der Mitte, Beschriftung „Notfall" darunter, ruhiges Pulsieren nur am Ring) ersetzt den großen roten Block. Darunter ein kleiner „Test"-Link, der den Notfall-Ablauf im Testmodus startet (ruft nichts an, sendet nichts). Der Ablauf selbst ist unverändert.
- **Notfall-Modus ruhig und dunkel:** Dunkles Fenster (#101826) mit großen Knöpfen (≥ 64 px), großer Schrift und Fortschrittsanzeige „Schritt X von 5" mit Schritt-Punkten. TEST-Badge und Testmodus-Hinweis sind klar sichtbar; „Alles gut — Notfall beenden" beendet den Test.
- **Haupt-Steuerung neu geordnet:** Hand / Gebärden / Programmierer / Video / Ansicht (Kosmos) in einer ruhigen Leiste, „Diktieren" groß und primär, aktive Zustände sind sichtbar markiert. Alle Knöpfe rufen dieselben Handler wie vorher auf (reine Beschriftungs-/Ordnungs-Logik in `shared/uiControls.ts`).
- **HUD ruhiger:** Die Live-HUD-Ansicht wirkt ruhiger und klarer gegliedert, ohne Fake-Werte.
- **36 Lernkarten eingebaut** (`pflege-lernkarten`).

### Prüfung / Installation

- Typecheck fehlerfrei, **1239 Tests grün (1 übersprungen)**, davon neu `tests/ui098.test.ts` (Notfallknopf, Fortschritt, Haupt-Steuerung).
- Build: `Habibi-Jarvis-Setup-0.98.0-arm64.exe` (132.518.951 Bytes) in `release-098`; im gebauten `app.asar` verifiziert: `notfall-ring`, „Notfall-Hilfe starten", „Diktieren", „Programmierer". Installation `/S`, Exit-Code 0, Exe-Version 0.98.0.
- Rauchtest: Log „Start 0.98.0", Selbsttest „alles bereit (Gehirn: groq, Internet: ja, Ollama: läuft, „Hey Jarvis": an)", 5 Prozesse in der Desktop-Sitzung. AppData unverändert (353 Dateien, `settings.json` unverändert in Größe und Zeit). Screenshots: Hauptansicht mit Ring-Notfallknopf und Notfall-Testmodus („Schritt 1 von 5") aufgenommen; Testmodus danach mit „Alles gut" beendet (Log: „Notfall: Test beendet").
- Ehrlicher Hinweis: Das Gemini-Tageskontingent war erschöpft — Programmierer-Läufe (OpenHands) können deshalb noch blockiert sein. Für 0.98 war kein OpenHands-Lauf nötig.
- **Alexs Desktop-Test steht aus:** Ringknopf unten rechts ansehen und den Notfall-Testmodus einmal selbst durchklicken („Test" unter dem Ring, dann „Alles gut — Notfall beenden").


## 0.99.0 – Phase 4: Profi-Stimme, Office mit Bildern, Examen-Wissen, Notfall-Bibliothek, Live-Sehen, Bahn, Geräte (2026-12-08)

Backup vorher: `HABIBI-JARVIS-BACKUP-2026-12-08-PHASE5` (944 Dateien).

### Was neu ist

- **Professionelle Stimme (Edge TTS):** 6 deutsche Online-Stimmen (Conrad, Katja, Amala, Killian, Florian, Seraphina) + en/ru/fa, Hörprobe je Stimme. Neue deutsche Standardstimme: Conrad (ruhig, professionell) – offline springt Kerstin (Piper) ein. Migration nur, wo ein App-Standard stand (Kerstin/Thorsten/Charon); eigene Wahlen bleiben. Edge-Dienst live getestet (Sec-MS-GEC v2).
- **Office mit Bildern:** Präsentationen bekommen Titelbild + Grafik je Abschnitt (Herz/Lunge/Kreuz/Kalender/Diagramm/Buch/Waage, prozedurale PNGs) und optional eigene Bilder aus `Dokumente\Jarvis-Bilder` (Stichwort „Bild: …“). Word: Titelbild, Abschnittsbilder, „A: B“-Zeilen als echte Tabellen. Excel-Befehl „Erstelle eine Excel-Tabelle über …“ direkt. Alle Office-Dateien jetzt in `Dokumente\Jarvis-Dokumente`, werden automatisch geöffnet.
- **Wissensbasis fürs Examen:** PDF/TXT/MD-Import nach `Dokumente\Jarvis-Wissen` (unpdf, seitenweise), Fragen mit Quellenangabe (Datei + Seite), „Prüfe mich“-Quiz (Lückentext + Multiple-Choice mit Bewertung), Lernkarten aus Wissen (`lernkarten.json`). Start-Wissen: 36 Pflege-Karten. Knopf „📚 Wissen“, Befehl „Frage an mein Wissen: …“.
- **Notfall-Bibliothek (17 Anleitungen):** Herzinfarkt, Schlaganfall (FAST), Bewusstlosigkeit/Seitenlage, Reanimation (30:2, AED), starke Blutung, Anaphylaxie, Asthma, Ersticken (5+5), Hypo-/Hyperglykämie (Pflege-Blick, strikt getrennt), Verbrennung, Sturz, Nasenbluten, epileptischer Anfall, hohes Fieber, Dehydration, Vergiftung (Giftnotruf). Struktur: Anzeichen → Schritte → wen anrufen → beobachten; erster Schritt immer der Anruf; Hinweis „ersetzt keine Ausbildung“. Im Notfall-Modus über „Was ist passiert?“ wählbar (Suche + Gruppen), mit Sprachführung und Avatar-Gesten; im Erste-Hilfe-Panel als Lern-Modus.
- **Live-Avatar-Figur:** stilisierte Hologramm-Figur im HUD (Mann/Frau/Mädchen/Katze, Einstellungen → Aussehen), atmet, blinzelt, bewegt den Mund beim Sprechen und zeigt bei Notfall-Schritten passende Gesten (Telefon bei 112, Herz bei Reanimation, Schritt-Zahl). Ehrlich: Animation, kein Video.
- **Kamera:** „Kamera immer an“ (sichtbarer Indikator, keine Speicherung), Live-Sehen (alle 12 s ein Bild an das Vision-Modell; wichtige Funde wie abgelaufene Daten werden angesagt, sonst ruhige Anzeige; Datenschutz-Hinweis), Zwei-Hand-Zoom/Drehen, bebilderte Handsteuerungs-Anleitung (SVG), Augensteuerung experimentell (Face Landmarker, Blickpunkt + Verweil-Klick; ersetzt keine Maus). Handy-Seite: Live-Sehen + Geräte finden.
- **API-Schlüssel-Automatik:** Feld „API-Schlüssel einfügen“ erkennt Groq (gsk_), OpenRouter (sk-or-), Gemini (AIza), xAI, NVIDIA; bei sk- Auswahl-Dialog; speichert im DPAPI-Tresor und testet die Verbindung ehrlich. OpenRouter mit :free-Modellen war schon an Bord.
- **Diagnose & Reparatur:** Einstellungen → Status: Ampel-Prüfung (Anbieter/Schlüssel, Internet, Speicher ≥ 5 GB, Prozesse, Stimme, Mikro/Kamera) + sichere Reparaturen nur nach „Wirklich ausführen?“ (Anbieter erneut testen, Cache leeren, Stimm-Dienst neu starten).
- **Deutsche Bahn:** Knopf „🚆 Zug“ + Befehle „Zug von Berlin nach Hannover morgen 6:44“, „Überwache meinen Zug“. Überwachung alle 5 Min, Meldung bei Verspätung ≥ 5 Min/Ausfall/Gleiswechsel (Anzeige + Stimme). Ehrlich: Die v6-DB-API war am 08.12. nicht erreichbar (NXDOMAIN) – Rückfall über DBF (nur Direktzüge, keine Ankunftszeit); sobald v6 wieder geht, nutzt Jarvis automatisch die volle API.
- **Geräte finden:** „Finde mein Handy“ (letzter Standort + Zeit + Karten-Link, nur lokal/verschlüsselt), „Lass mein Handy klingeln“; Handy-Seite meldet Standort (nur nach Erlaubnis, sichere Adresse nötig) und kann den Laptop klingeln lassen. Ehrlich: Klingeln/Standort nur bei offener Handy-Seite.
- **Kontakte & Konten:** vCard/CSV-Import (Dubletten-Schutz) in die verschlüsselte Kontakt-Ablage + manuell hinzufügen. Mehrere Gmail-Konten als Slots (Einstellungen → Konten): aktives Konto bestimmt den Token im Tresor; „Mit Google anmelden“ je Slot (Anmeldung durch Alex im Browser; gleiches Google-Cloud-Projekt genügt).
- **Anruf mit doppelter Bestätigung (4b):** „Rufe <Name> an“ → Jarvis fragt zurück; erst „Ja, anrufen“ öffnet den Anruf über den Kontakt; der eigentliche Anruf wird auf dem Handy noch einmal bestätigt.
- **Klatsch-Wecken:** geprüft – Doppel-Klatschen war bereits vollständig verdrahtet (Einstellungen → Allgemein); Erkennungs-Logik jetzt zusätzlich testbar in `shared/clapDetect.ts`.

### Prüfung / Installation

- Typecheck fehlerfrei; **1318 Tests bestanden, 1 übersprungen** (126 Testdateien), inkl. neuer Phase-4-Tests (Edge/SSML/GEC, Schlüssel-Erkennung, Office-Grafiken, Wissen/Quiz, 17 Anleitungen, Bahn, Kontakte, Geräte, Avatar-Gesten, Live-Sehen).
- Build: `Habibi-Jarvis-Setup-0.99.0-arm64.exe` (137.026.571 Bytes) in `release-099`; Installation `/S`, Exit-Code 0, Exe-Version 0.99.0 verifiziert. Alte Build-Ordner release-097/098 gelöscht (nur alte Installer); frei danach 5,04 GB.
- Rauchtest/Screenshots: Laptop ging nach der Installation in den Schlaf (SSH unerreichbar) – Abschluss-Skript liegt bereit (Start, Log/Selbsttest, Migration Conrad, Screenshots haupt/wissen/bahn/notfall). AppData/Settings unverändert übernommen (settings.json vorhanden, Kerstin als bisherige de-Stimme → Migration auf Conrad beim ersten Start).
- **Alexs Desktop-Tests stehen aus:** Conrad-Stimme anhören (Hörprobe), Präsentation mit Bildern erstellen, PDF ins Wissen importieren + „Prüfe mich“, Notfall-Testmodus mit Anleitung + Avatar, Live-Sehen einschalten, Zug Berlin→Hannover suchen + überwachen, „Finde mein Handy“ mit offener Handy-Seite, Augensteuerung-Genauigkeit, zweites Gmail-Konto anmelden.

## 1.0.0 – Phase 5: API-Router, Handy-Steuerung, Video-Werkbank 2.0, Anatomie-3D, Gebärden-Gespräch, Prompt-Vorlagen (2026-12-09)

Backup vorher: `HABIBI-JARVIS-BACKUP-2026-12-09-PHASE6` (805 Dateien). 0.99-Abschluss nachgeholt (Rauchtest + verify-099.txt, Selbsttest „alles bereit“; Screenshots zeigten den Windows-Sperrbildschirm, weil der Laptop gesperrt war).

### Was neu ist

- **API-Router (kostenlose Anbieter bündeln):** Tages-Ledger je Anbieter in AppData (`api-router-quota.json`, nur Zähler, keine Schlüssel). Im Chat: Anbieter am Tageslimit werden ehrlich übersprungen (Ausweichkette übernimmt), jede gelungene Antwort wird gezählt, die Reihenfolge der Zusatz-Anbieter folgt der Router-Kette fürs Profil „chat“. Einstellungen → Erweitert zeigt Verbrauch/Limit je Anbieter. Schlüssel kommen nur aus dem DPAPI-Tresor; ein Schlüssel je Anbieter (keine Multi-Key-Rotation). Neuer IPC `router:chat` für einzelne Fragen über den Router (wird z. B. vom Gebärden-Gespräch für Antwort-Vorschläge genutzt).
- **Handy-Steuerung (ADB):** Knopf „📱 Handy“ + Sprachbefehl „Handy-Steuerung“. Aktionen: App öffnen (Schnell-Apps + Paketname), Text schreiben, Tippen, Wischen, Zurück/Start, Anrufen. Jede Aktion erscheint erst als Freigabekarte (Beschreibung + Bestätigungs-Knopf), Anrufe brauchen zwei Bestätigungen („Anruf vorbereiten“ → „Ja, wirklich anrufen“). Blocklist: Banking-/Passwort-Apps und Notrufnummern sind immer blockiert; Blocklist und Not-Aus werden direkt vor dem Ausführen erneut geprüft. Sichtbarer roter Not-Aus-Knopf, Protokoll mit maskierten Nummern. ADB läuft nur über `execFile` mit Argument-Array. Android Platform Tools wurden in `Dokumente\Jarvis-Tools\platform-tools` eingerichtet (offizielle Google-Quelle); die Erkennung prüft auch OneDrive-umgeleitete Dokumente-Ordner. Einrichtung am Handy (5 Min) steht in `docs/HANDY-STEUERUNG-EINRICHTUNG.md`.
- **Video-Werkbank 2.0:** Im Video-Fenster unten: Video wählen (probe) → Stil-Karten (u. a. „sherzodbew-ruhig“, „hook-schnell“) → Szenen mit Text/Zeiten → Schnittplan wird angezeigt → erst nach Freigabe wird gerendert (ohne Freigabe unmöglich) → Ergebnis wird geprüft (Dauer/Auflösung/Ton) und ehrlich gemeldet. Original bleibt unverändert, Ergebnis als neue Datei daneben. Remotion-Animations-Vorlagen (Lernkarte/Stickman) sind als Szenen-Logik vorbereitet; der Remotion-Renderer ist auf diesem Laptop (ARM64) noch in Vorbereitung – der Schnitt läuft über ffmpeg.
- **Anatomie-3D-Lernmodul:** Knopf „🧠 Anatomie“ + Sprachbefehl „Anatomie“. Gehirn, Herz und Skelett als stilisierte prozedurale 3D-Modelle (Three.js, keine Downloads). Drehen per Ziehen (auch mit Handsteuerung), Zoomen per Rad, Schichten an/aus, Beschriftungen antippen (Punkte im Modell oder Knöpfe) mit Azubi-Erklärungen + Vorlesen. Quiz (Multiple-Choice + Lückentext) mit Fortschritt je Modell (lokal gespeichert).
- **Gebärden-Gespräch + Mundsteuerung:** Im Gebärden-Bereich: erkannte Gebärde (DTW-Erkennung oder Wortzeile) wird groß gezeigt; bei Unsicherheit fragt Jarvis nach („Meintest du …?“) mit Kandidaten-Knöpfen. Antwort tippen oder per Router vorschlagen lassen, dann groß anzeigen, vorlesen und per „Als Gebärden zeigen“ an den externen Übersetzer sign.mt geben (wird als extern angekündigt; DGS-Lexikon dort noch „Coming Soon“). Mundsteuerung (Einstellungen → Hände & Kamera, experimentell, Standard aus): Mund kurz öffnen+schließen = Klick, offen halten = Scrollen – über dieselbe Face-Landmarker-Erkennung wie die Augensteuerung, nur bei laufender Handsteuerung; ersetzt keine Maus.
- **Prompt-Vorlagen:** Knöpfe über dem Eingabefeld (Scaffold, OODA, Ghost, Prüfe mich, Erkläre einfach) + Arbeitsweise Schnell/Gründlich. Die gewählte Vorlage wird beim Senden mit dem Eingabetext gefüllt; „Gründlich“ hängt die Schritt-für-Schritt-Arbeitsweise an.
- **Sicherheits-Audit (Laptop-Teil):** npm audit: 13 Funde, alle in der Build-Werkzeugkette; sichere Updates (`npm audit fix`) haben den kritischen Fund (cross-spawn) behoben, 12 moderate/high bleiben nur über ein großes electron-builder-Update behebbar (bewusst nicht erzwungen). Geheimnis-Muster-Scan: nur Attrappen-Schlüssel in Tests, keine echten Schlüssel im Code. Details in `docs/SICHERHEITS-AUDIT.md`.

### Prüfung / Installation

- Typecheck fehlerfrei; **1485 Tests bestanden, 1 übersprungen** (132 Testdateien; 1318 alte + 167 neue Phase-5-Tests).
- Build: `Habibi-Jarvis-Setup-1.0.0-arm64.exe` (137.053.939 Bytes) in `release-100`; Installation `/S`, Exit-Code 0, Exe-Version 1.0.0 verifiziert. AppData/Settings/DPAPI-Schlüssel unverändert übernommen; 15,0 GB frei.
- Start-Hürde behoben: Windows hatte für die Exe per AppCompat-Eintrag `RUNASADMIN` gesetzt (Start verlangte Admin-Bestätigung und hing). Eintrag entfernt – Jarvis startet wieder normal ohne Rückfrage.
- Rauchtest: „Start 1.0.0 win32 arm64“, Fenster bereit in 1,0 s, Selbsttest nach dem Start: „alles bereit (Gehirn: groq, Internet: ja, Ollama: läuft, Hey Jarvis: an)“. Handy-Steuerung-Panel live gesehen (Verbindungsstatus, Not-Aus, App-Öffnen-Karte). Panel-Screenshots (Handy/Anatomie/Router) ausstehend, solange der Laptop gesperrt ist – nach dem Entsperren nachholen.
- **Alexs Tests:** Conrad-Stimme hören; Handy einrichten (Anleitung Teil 1–3, 5 Min) und „Öffne die Uhr-App“ + Not-Aus testen; Anatomie öffnen, Herz drehen, Quiz spielen; Video-Werkbank: kurzes Video planen, freigeben, Ergebnis prüfen; Prompt-Vorlage „Prüfe mich“ mit einem PDF; Gebärden-Gespräch mit einer trainierten Gebärde.

## 1.1.3 – Phase 6: Agenten-Team, Offline-Gehirn, RAG, Kosmos 2.0, Werkbank 3.0, OCR, Programmierer 2.0, Recherche, Übersetzer (2026-12-09)

**Wichtiger Hinweis (Alexs Entscheidung 2026-12-09, 08:02 Uhr): Der Live-Modus bleibt aus.** Die Pakete B (Live-Kamera) und C (Live-Display) wurden nicht aktiviert. Version 1.1.0 mit B+C-Verdrahtung war kurz installiert und wurde noch am selben Morgen durch die korrigierten Builds 1.1.1/1.1.2/1.1.3 ersetzt: B+C-Verdrahtung, UI-Einträge und Module (`liveCamera.ts`, `liveDisplay.ts`, `LivePanel.tsx`) sind aus der App entfernt. Die Logik-Module bleiben im Phase-6-Workspace erhalten, falls der Live-Modus später nachgeholt wird. Die bestehenden Kamera-Funktionen (Kamera an/aus, „Was siehst du?“, Handsteuerung, bisheriges Live-Sehen im alten Umfang, Bildschirm-Hilfe als Einzelfoto auf Befehl) sind unverändert, Standard AUS, nur auf Alexs Start. Kein Always-on, kein neues kontinuierliches Sehen. Prüfung im installierten `app.asar`: „Live-Modus“, „Live-Display“, „display:capture“, „vision:ask“, „LivePanel“ jeweils 0 Treffer (einziger Treffer „Live-Kamera“ ist das alte aria-label „Live-Kameravorschau“ aus dem Bestand).

- **Backup:** `HABIBI-JARVIS-BACKUP-2026-12-09-PHASE7` (Projekt ohne node_modules/release*/dist/build-test), verifiziert: 1313 Dateien, davon 1313 in src.
- **A Agenten-Team (echt):** Panel „👥 Team“ mit 7 Agenten-Karten (Recherche, Lernen, Video, PC, Schreiben, Programmieren, Notfall), Tabs Team/Recherche/Übersetzen. Aufgaben per „Aufgabe: …“ im Chat oder im Panel; Jarvis plant Schritte und verteilt sie. Datei-Recherche sucht in erlaubten Ordnern (Dokumente, Jarvis-Wissen, Jarvis-Projekte, Desktop) inkl. PDF-Text (unpdf); Lernen nutzt die Wissensbasis (RAG); Notfall liefert 112 + Schritt-für-Schritt-Anleitungen; PC- und Programmierer-Schritte laufen nur nach Freigabekarte. Berichte erscheinen im Chat.
- **D1 Offline-Gehirn (echt, qwen3:8b offen):** Einstellungs-Seite „📴 Offline“ mit Modellwahl und STT-Quelle. Spracherkennung lokal zuerst (Whisper), Groq als Rückfall. Heruntergeladen: qwen3:4b (2,5 GB), gemma3:4b (3,4 GB, mit Bildverständnis – Bildtext-Probe „Hallo Jarvis 2026“ korrekt gelesen), Whisper-Turbo-Modell ggml-large-v3-turbo-q5_0 (574 MB). **qwen3:8b wurde wegen Speicherknappheit nicht heruntergeladen** (Sicherheitspuffer) – nachholen, sobald Platz frei ist.
- **D2 Wissensbasis 2.0 / RAG (echt):** Vektor-Index mit lokalem Embedding-Modell (multilingual-e5-small, 384 Dimensionen) und sqlite-vec-Datenbank; Antworten nur aus eigenen Quellen, mit Quellen-Chips (Datei + Seite). „Prüfe mich“ und Lernkarten nutzen den Index. Ehrliche Kein-Treffer-Antwort statt Raten, wenn nichts Passendes in den Unterlagen steht.
- **D3 Kosmos 2.0 (echt):** Partikel-Kosmos (Three.js) reagiert auf Handsteuerung: Fingerzahl ändert die Form, Pinch lässt sie aufblühen, mit Leuchtspuren. Ohne Kamera über Knöpfe testbar. Schalter „✨ Kosmos 2.0“ in der Kosmos-Ansicht.
- **D4 Video-Werkbank 3.0 (echt):** HyperFrames-Engine geprüft (Doctor OK) und verdrahtet: Vorlagen wählen, per Freigabekarte rendern; Test-Render erfolgreich (6 s Video). FFmpeg bleibt als Rückfall.
- **D5 OCR „Text lesen“ (echt, RapidOCR offen):** Knopf „📖 Text lesen“ im Kamera-Panel: Einzelbild auf Klick, Windows-OCR (deutsch) erkennt den Text, Prüfkarte mit Stufe/Sprache/Sicherheit und Aktionen Vorlesen, Zusammenfassen, Lernkarte (jeweils mit Bestätigung). Medikamenten-Warnliste klein (15 Namen). RapidOCR konnte nicht installiert werden (Store-Python ohne pip) – ehrlich offen; WinRT-OCR ist aktiv.
- **D6 Programmierer 2.0 (echt):** OpenCode 1.19.6 installiert und in der App erkannt; „Konfiguration aktualisieren“ schreibt opencode.json (Ollama-Provider, MCP Playwright + Context7) und 6 Superpowers-Skills in den Arbeitsordner. Website-Check mit Edge-Screenshot-Vergleich (Byte-Diff-Schätzung, ehrlich gekennzeichnet). Veröffentlicht wird nie automatisch.
- **D7 Recherche (echt, Agent Reach offen):** Recherche-Agent mit GitHub-, Google-News- und Wikipedia-Quellen, Bericht mit Quellenangaben, Versand-Sperre. Agent Reach (pip) nicht installierbar (Store-Python ohne pip) – ehrlich offen; YouTube-Recherche offen.
- **D8 Übersetzer (echt über LLM, Bergamot offen):** DE/EN/RU/TG mit Prüfkarte und kein Auto-Versand. Kein Bergamot-WASM-npm-Paket gefunden – Übersetzung läuft über das LLM und ist in der UI ehrlich so gekennzeichnet.
- **Korrekturen nach dem ersten 1.1.x-Build:** 1.1.2 behebt die Erkennung von npm-Werkzeugen (OpenCode/HyperFrames sind .cmd-Dateien und brauchen eine Shell); 1.1.3 behebt den sqlite-vec-Fallback (doppelte Pfad-Ersetzung entfernt, BigInt-Rowids), seitdem läuft der Index über sqlite-vec.
- **Tests:** Typecheck fehlerfrei; **1584 Tests bestanden, 1 übersprungen** (142 Testdateien; 42 Live-Modus-Tests mit B+C entfernt).
- **Build/Installation:** `Habibi-Jarvis-Setup-1.1.3-arm64.exe` (222.762.839 Bytes) in `release-111`; Installation `/S`, Exe-Version 1.1.3 verifiziert. AppData/Settings/DPAPI-Schlüssel unverändert (die einzige settings.json-Änderung stammte vom ersten 1.1.0-App-Start selbst, nicht vom Installer).
- **Rauchtest:** Log „Start 1.1.3 win32 arm64“, Phase-6-Registrierung, Selbsttest „alles bereit“, RAG-Index „Engine sqlite-vec (Vektor-Datenbank)“. Screenshots: haupt/team/rag/kosmos/ocr/programmierer in `phase3-work/screenshots` (jarvis-110-*), verify-113.txt.
- **Speicher:** Nur noch ~4,6 GB frei (unter der 5-GB-Notfall-Schwelle). Alte Installer in release-099/release-100 und die 1.1.x-ZIP-Dateien kann Alex freigeben, dann qwen3:8b nachladen.
- **Alexs Tests:** „Aufgabe: Suche in meinen Dateien nach Diabetes und erstelle eine Zusammenfassung“ sagen und Freigabekarte ansehen; 📚 Wissen: Frage stellen („Was ist Hypoglykämie?“) und „Prüfe mich“; Kamera öffnen → „📖 Text lesen“ mit einem Text vor der Kamera; Kosmos: „✨ Kosmos 2.0“ antippen und Fingerzahl/Pinch testen; Video-Werkbank 3.0: Vorlage rendern; Programmierer: „Konfiguration aktualisieren“ und Website-Check; Einstellungen → Offline: Modellstatus ansehen und Offline-Test ohne Internet; „Übersetze …“ und „Recherchiere …“ per Chat.

## 1.2.0 (Phase 7, 2026-12-09) â€“ FÃ¤higkeiten aus Alexs Reel-Runde

Backup: `HABIBI-JARVIS-BACKUP-2026-12-09-PHASE8` (vor Installation, Dateianzahl verifiziert).
Einstellungen und DPAPI-SchlÃ¼ssel unverÃ¤ndert Ã¼bernommen; neue Settings-Felder
bekommen Defaults (Gebets-Erinnerung AUS, Kosmos-Modus â€žkosmosâ€œ).

### Neue Module
1. **Partikel-Gesicht + Live-Untertitel** (`particleFace.ts` + `ParticleStage.tsx`):
   Neuer Kosmos-Modus â€žGesichtâ€œ. ~5.200 Partikel bilden eine Kugel; ZustÃ¤nde
   ZuhÃ¶ren (Pulsieren), Denken (StrÃ¶men/Rotation), Sprechen (Partikel formen die
   gesprochenen Worte als lesbare Live-Untertitel, danach zerfallen sie).
   Demo-Knopf spricht einen festen Satz â€“ testbar ohne Kamera/Mikrofon.
2. **Gebetszeiten** (`prayerTimes.ts` + `PrayerPanel.tsx`): 5 Gebetszeiten +
   Sonnenaufgang, offline berechnet (eigene Sonnenstands-Mathematik, keine
   externen Dienste) fÃ¼r Berlin (52.52/13.405, Ort Ã¤nderbar). Methoden
   MWL/ISNA/Ã„gypten/Diyanet, Asr Hanafi/Shafi'i, ehrlicher NÃ¤herungs-Hinweis
   bei kurzer DÃ¤mmerung. Panel mit Countdown + Vorlesen. Sanfte Erinnerung
   nur nach Einschalten (Standard AUS). â€žSalamâ€œ â†’ freundliche Antwort mit
   nÃ¤chster Gebetszeit.
3. **Agenten-Netzwerk** (`agentNetwork.ts` + `AgentNetwork.tsx`): Die 7 Agenten
   als leuchtende Knoten um den Kern im Team-Panel; aktive pulsieren und zeigen
   ihre Aufgabe, Freigabe-Warten gelb, Fehler rot. Echte Board-Daten.
4. **Humanoide Partikel-Figur** (`particleFigure.ts`): Kosmos-Modus â€žFigurâ€œ â€“
   Kopf + Schultern aus Partikeln, atmet sanft, Mund-/Brustbereich leuchtet
   beim Sprechen. Abstrakt, kein echtes Gesicht.
5. **Video-Werkbank 4.0** (`videoWorkbench4.ts` + `phase7Ipc.ts`): Schnitt per
   Anweisung (â€žHook vorne, Untertitel groÃŸ, Musik leise, Logo am Ende,
   30 Sekundenâ€œ) â†’ Schnittplan als Freigabe-Karte mit Vorher/Nachher-PrÃ¼fpunkten
   â†’ Render erst nach Freigabe (FFmpeg, 1080Ã—1920). Untertitel ehrlich aus dem
   Skript (SRT + optional eingebrannt), sanfter Grundton als Musik.
6. **Pflege-Agenten + Morgen-Seite** (`careAgents.ts`, `morningPage.ts`):
   Panel â€žðŸ¥ Pflegeâ€œ mit 6 Agenten-Karten fÃ¼r einen Pflegedienst (Telefon &
   Termine, Erinnerungen, Ausfall-LÃ¼cken, Dokumentations-Hilfe, Bewertungen,
   Dienstplan) â€“ Planung/Lernen, keine Patientendaten, Datenschutz-Hinweis auf
   jeder Karte. Morgen-Seite aus Alexs eigenen Daten (Kalender,
   Erinnerungen, nÃ¤chste Gebetszeit) mit Vorlesen-Knopf.
7. **â€ž100% lokalâ€œ-Status** (`localStatus.ts` + Chip im HUD): Zeigt ehrlich
   ðŸŸ¢ 100% lokal Â· qwen3:8b / â˜ï¸ Cloud / ðŸ”´ Lokal nicht verfÃ¼gbar.
   Klick schaltet â€žNur lokalâ€œ (Betriebsart offline) an/aus.
8. **Echte Funktionen** (`functionStatus.ts` + `FunctionsPanel.tsx`): 11
   Funktionen mit ehrlichem Status aus echten Proben (Ollama, ADB, Wissens-
   Index, Tresor, Kamera-Berechtigung â€¦) und â€žTestenâ€œ-KnÃ¶pfen, die echte
   Mini-Tests ausfÃ¼hren oder die echte Funktion Ã¶ffnen. Kein Fake-Status.

### Tests
Phase-7-Module: 172 neue Tests grÃ¼n (Workspace). Gesamt auf dem Laptop:
siehe verify-120 (Typecheck + volle Suite).

### Ehrliche offene Punkte
- Untertitel der Werkbank 4.0 kommen aus dem Skript (Szenen-Texte mit
  Plan-Zeiten), nicht aus einer Tonspur-Transkription â€“ so beschriftet.
- Musik der Werkbank 4.0 ist ein sanfter generierter Grundton (keine
  lizenzpflichtige Musik).
- Gebetszeiten sind astronomisch berechnet; je nach Moschee/Methode kÃ¶nnen
  wenige Minuten abweichen â€“ Methode im Panel wÃ¤hlbar.
- Live-Modus bleibt AUS (Alexs Entscheidung 2026-12-09); Kamera weiterhin
  Standard AUS, keine Bildspeicherung.

### Alexs Testliste (1.2.0)
1. Kosmos-Ansicht â†’ â€žâ—‰ Gesichtâ€œ â†’ â€žâ–¶ Demo-Satzâ€œ: Partikel formen den Satz.
2. â€žðŸ§ Figurâ€œ: Figur atmet; sprich mit Jarvis â€“ Brust/Mund leuchtet.
3. ðŸ•Œ Gebetszeiten: nÃ¤chste Zeit + Countdown; â€žSalamâ€œ in den Chat schreiben.
4. ðŸ‘¥ Team: Netzwerk ansehen, Aufgabe starten â€“ Knoten pulsieren.
5. ðŸŽ¬ Video â†’ Werkbank 4.0: Anweisung schreiben, Plan prÃ¼fen, freigeben, rendern.
6. ðŸ¥ Pflege: Karten Ã¶ffnen; Morgen-Seite vorlesen lassen.
7. âœ… Funktionen: â€žNeu prÃ¼fenâ€œ, dann einen Testen-Knopf drÃ¼cken.
8. Lokal-Chip anklicken (Nur lokal an/aus) und Status beobachten.


## Version 1.3.0 (Phase 8, 2026-12-09)

Alle FÃ¤higkeiten aus Alexs zweiter Reel-Runde, nur kostenlos (Open-Source/Bordmittel, eigene Umsetzungen).

## Neu
1. **Handy-Einrichtungs-Assistent** (â€žðŸ“± Handy-Einrichtungâ€œ): 4 groÃŸe Karten (Entwickleroptionen â†’ USB-Debugging â†’ Verbindung â†’ Uhr-Test), jeder Schritt mit echter ADB-PrÃ¼fung und ehrlicher Meldung, Freigabe-Karte vor dem Test. **GerÃ¤te-Ãœbersicht** (â€žðŸ–¥ï¸ GerÃ¤teâ€œ): was geht mit welchem GerÃ¤t.
2. **Agenten-Supervisor** im Team-Panel: prÃ¼ft fertige LÃ¤ufe (VollstÃ¤ndigkeit, Quellen, WidersprÃ¼che) â†’ â€žâœ… geprÃ¼ftâ€œ oder â€žâš ï¸ unsicherâ€œ; Selbsttest â€žTeam gegen Einzel-Agentâ€œ mit gemessenen Zahlen.
3. **Lernen 3.0** (â€žðŸ“š Lernen 3.0â€œ): Wiederholung mit FÃ¤lligkeit (SM-2-Ã¤hnlich, leicht/mittel/schwer/vergessen), Tagesziel, 7-Tage-Vorschau; Wissens-Netz aus deinen Karten; Lernblatt-Generator (5 Stile, mit Quellen, ehrlich leer ohne Fakten); â€ž10 Begriffe auf einem Bildâ€œ.
4. **Pflege-Simulationen** (â€žðŸ©º Simulationâ€œ): Blutkreislauf, Atmung, Blutdruck-Regler (Lernmodell, keine Diagnose) + Quiz. **Fall-Training + Lernspiele** (â€žðŸŽ“ Fall-Trainingâ€œ): 6 FÃ¤lle (Schlaganfall/FAST, HypoglykÃ¤mie, Sturz, Fieber, Atemnot, Blutung), 112 zuerst, â€žÃœbung â€“ ersetzt keine Ausbildungâ€œ.
5. **Kosmos-Erweiterungen** (Kosmos-Ansicht â†’ â€žðŸŽ† Formen & Szenenâ€œ): Formen (Herz, Mond, Blume, Wort z. B. â€žSabrâ€œ), **Foto-zu-Partikel** (eigenes Foto per Auswahl/Drag&Drop, Rahmen Ring/Herz/Rechteck, Farben aus dem Bild, Drehung/Zoom, Geschenk-Modus mit Textzeile, Speichern nur mit Freigabe-HÃ¤kchen), Gehirn-Ansicht, Sync-Ringe, Szenen (Schnee/Regen/Sterne), Partikel-Katze, HÃ¤nde-Demo mit HUD-Ringen/BlÃ¼ten.
6. **Kamera-Hilfe** (unter dem Kamera-Panel): Erkennungs-KÃ¤sten nur fÃ¼r GegenstÃ¤nde/Text (Demo klar markiert, echte Erkennungen nur bei eingeschalteter Kamera), MÃ¼digkeits-WÃ¤chter Standard AUS (Augen >1,5 s geschlossen â†’ sanfte Erinnerung, nichts wird gespeichert).
7. **Video-Werkbank 5.0** (in der Video-Werkbank): Speed-Ramps, Freeze, Story-Animation, 3 Hook-Varianten, 15 Kamera-Bewegungen, Shorts-Helfer, Storyboard mit Freigabe, selbst erzeugte SFX. Rendern nur nach Freigabe-HÃ¤kchen, 0 â‚¬ lokal.
8. **Content-Pipeline** (â€žðŸŽ¬ Contentâ€œ): Idee â†’ Skript â†’ Video â†’ Geplant â†’ Gepostet, ehrliche Zahlen (keine erfundenen Werte), Posten nur mit Freigabe.
9. **Gesundheits-Panel** (â€žâ¤ï¸ Gesundheitâ€œ): HÃ¤kchen Schlaf/Bewegung/Wasser/Lernzeit, WochenÃ¼bersicht, optionale Schlaf-Erinnerung (Standard AUS, Uhrzeit wÃ¤hlbar, â€žZeit zum Ruhenâ€œ).
10. **Sicherheits-Panel** (â€žðŸ›¡ï¸ Sicherheitâ€œ): echte Proben (netstat, Windows-Updates, Defender), Ampel mit BegrÃ¼ndung â€“ nur Verteidigung.
11. **Foto-Ordner** (â€žðŸ–¼ï¸ Fotosâ€œ): Ordner einlesen, nach Datum gruppieren, Duplikate nur bei gleichem Hash, LÃ¶schvorschlÃ¤ge nur mit Freigabe pro Datei â€“ Jarvis lÃ¶scht nie selbst, nichts wird hochgeladen.
12. **Solo-Firma** (â€žðŸ§¾ Solo-Firmaâ€œ): Angebots-/Rechnungs-EntwÃ¼rfe mit Platzhaltern ([Steuernummer eintragen]), Kunden-Liste lokal, keine Steuerberatung.
13. **Zuhause-Panel** (â€žðŸ  Zuhauseâ€œ): eigene GerÃ¤te im Heimnetz (nur private Adressen), ohne GerÃ¤te ehrlich â€žKein GerÃ¤t verbundenâ€œ.
14. **Raum-Planer** (â€žðŸ›‹ï¸ Raum-Planerâ€œ): RaummaÃŸe, MÃ¶bel verschieben/drehen mit Kollisionserkennung, Ansicht von oben + isometrisch.
15. **Prompt-Verbesserer** (â€žâœ¨ Prompt verbessernâ€œ im Chat): vage Anfrage â†’ prÃ¤ziser Prompt (Rolle/Kontext/Ziel/Grenzen/Format), Vorher/Nachher-Karte, AusfÃ¼hren nur per Klick.
16. **Nutzungs-Ãœbersicht** (â€žðŸ“Š Nutzungâ€œ): lokale ZÃ¤hler pro Funktion (keine Inhalte, keine Cloud), Rangliste + selten genutzte Panels ausblendbar (nur Anzeige).
17. **Lebendige BÃ¼ro-Figur**: Die Avatar-Figur lebt in einer kleinen BÃ¼ro-Szene (Schreibtisch, Stuhl, Regal), geht frei hin und her, hÃ¶rt zu (Kopf zum Mikrofon), denkt im Auf-und-ab, nickt beim Antworten, geht bei Befehlen zum passenden Bereich und â€ždrÃ¼cktâ€œ den Knopf, wartet sichtbar an Freigabe-Karten (Ã¼berspringt nie eine Freigabe). Abschaltbar Ã¼ber â€žFigur-Lebenâ€œ, Ruhe-Modus lÃ¤sst sie still sitzen.

## Regeln (unverÃ¤ndert)
Live-Modus bleibt AUS, Kamera standardmÃ¤ÃŸig aus, keine Bilder gespeichert, keine Personen-/Kennzeichen-Erkennung, Freigabe-Karten fÃ¼r PC-/Handy-Aktionen und Rendern, Ehrlichkeits-Guard, Einstellungen/Keys unverÃ¤ndert, alles kostenlos.

## Tests
507 neue Tests (28 Dateien) grÃ¼n im Phase-8-Workspace; Gesamtsuite auf dem Laptop grÃ¼n (siehe verify-130.txt).

## Alexs Tests (max. 10, klein)
1. ðŸ“± Handy-Einrichtung: Assistent Ã¶ffnen, Schritt 1â€“4 mit dem Redmi durchgehen (5 Minuten), â€žPrÃ¼fenâ€œ bei jedem Schritt.
2. GerÃ¤te: Nach der Verbindung Akku + FÃ¤higkeiten ansehen, einen Test-Knopf drÃ¼cken.
3. Team: â€žAufgabe: Recherchiere in meinen Dateien nach HypoglykÃ¤mieâ€œ â€“ danach Supervisor-Badge ansehen + Selbsttest-Knopf.
4. Lernen 3.0: Lernblatt zu einem Thema bauen (ohne Karten ehrlich leer â€“ erst Karten aus einem Lernblatt speichern), dann eine Karte bewerten.
5. Simulation: Blutdruck-Regler bewegen, eine Quiz-Frage beantworten.
6. Fall-Training: Fall â€žSchlaganfallâ€œ durchspielen (FAST).
7. Kosmos â†’ Formen & Szenen: Wort â€žSabrâ€œ formen; dann â€žBildâ€œ: eigenes Foto wÃ¤hlen, Ring-Rahmen, Geschenk-Modus abspielen.
8. BÃ¼ro-Figur: Befehl sagen (â€žÃ–ffne das Teamâ€œ) und zusehen, wie die Figur hingeht und drÃ¼ckt; Ruhe-Modus testen.
9. Gesundheit: Schlaf-Erinnerung auf eine nahe Uhrzeit stellen, einschalten, Erinnerung abwarten (danach wieder aus, wenn gewÃ¼nscht).
10. Prompt-Verbesserer: â€žâœ¨ Prompt verbessernâ€œ, vage Anfrage eintippen, Vorher/Nachher ansehen, erst dann ausfÃ¼hren.

