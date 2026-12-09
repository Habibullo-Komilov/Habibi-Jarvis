# Phase V1 – Stimmen frei wählen (Version 0.32.0, 26.11.2026)
Freigabe des Inhabers: **nur V1** (Piper + Windows). Git-Sicherung davor: Tag `habibi-desktop-vor-0.32.0` (`2656af9`).
Nichts installiert, keine Stimmen heruntergeladen, keine Online- oder kostenpflichtigen Dienste, Schlüssel unberührt, keine Installer gelöscht.
Tests in der echten App mit einer **Kopie** der Einstellungen. Die meisten Tests liefen mit 5 % Lautstärke; die ersten Hörproben des ersten Laufs waren
wegen eines Fehlers im Testskript laut (behoben, siehe unten).

## Was ist neu
| Funktion | Umsetzung |
|---|---|
| Stimme unabhängig vom KI-Anbieter | Stimme wird pro Satz nach dessen **Sprache** gewählt; der KI-Anbieter spielt keine Rolle (`renderer/lib/tts.ts`, `App.tsx → voiceOpts`) |
| Stimme je Sprache | Einstellungen → Stimme → „Stimme je Sprache“: Deutsch, Englisch, Russisch, Persisch; Tadschikisch erscheint nur mit eigener funktionierender Stimme |
| ♂/♀ | Geschlecht aus einer kleinen Tabelle (steht nicht in den Stimmdateien); unbekannt → „·“ |
| Hörprobe je Stimme | ▶ bei jeder Stimme; spielt **genau diese** Stimme ohne Rückfall |
| Standardstimme | ★ je Zeile; für Begrüßung/„Standardstimme testen“ und ihre Sprache, wenn dort „Automatisch“ steht |
| Lautstärke | 5–100 % (Piper über einen Verstärker-Knoten, Windows über die Lautstärke der Sprachausgabe) |
| Geschwindigkeit | Piper-Tempo und Windows-Tempo (beide wie bisher, Werte unverändert übernommen: 0,95 und 0,8) |
| Rückfall | „Erst Piper, dann Windows“ (Standard) · „Erst Windows, dann Piper“ · „Kein Rückfall“ |
| Nur funktionierende Stimmen | Beim Öffnen der Seite wird jede Stimme still geprüft (Piper erzeugt einen Testsatz, Windows spricht mit Lautstärke 0); nur bestandene werden angeboten |
| Alte Einstellungen | einmalige Übernahme beim ersten Start: Deutsch = **Thorsten**, Englisch = **Alan**, Rückfall Piper→Windows (`voicesMigrated`) |

Neue Dateien:
- `shared/voices.ts` (Logik),
- `renderer/lib/voiceCatalog.ts` (Stimmen finden und prüfen),
- `renderer/components/VoiceSettings.tsx` (Oberfläche),
- `tests/voices.test.ts`.

Geändert:
- `tts.ts`, `piperAudio.ts` (Lautstärke, Rückfall),
- `App.tsx`, `SettingsPanel.tsx` (alte Stimm-Auswahl ersetzt),
- `types.ts`, `store.ts`, `main.ts` (Übernahme),
- `styles.css`.

## Tests in der echten App (Kopie der Daten)
**Übernahme der alten Einstellungen:** Deutsch Thorsten, Englisch Alan, Standard Thorsten, Rückfall Piper→Windows, Piper-Tempo 0,95, Windows-Tempo 0,8 ✅

**Gefundene und geprüfte Stimmen** (Prüfung aller 7 in 7,6 s):

| Stimme | Sprache | ♂/♀ | Art | Prüfung | Hörprobe: wer hat gesprochen? |
|---|---|---|---|---|---|
| Thorsten | Deutsch | ♂ | Piper | ✓ | Thorsten ✅ |
| Alan | Englisch (britisch) | ♂ | Piper | ✓ | Alan ✅ |
| Hedda | Deutsch | ♀ | Windows | ✓ | Hedda ✅ |
| Katja | Deutsch | ♀ | Windows | ✓ | Katja ✅ |
| Stefan | Deutsch | ♂ | Windows | ✓ | Stefan ✅ |
| Irina | Russisch | ♀ | Windows | ✓ | Irina ✅ |
| Pavel | Russisch | ♂ | Windows | ✓ | Pavel ✅ |

Persisch: keine Stimme → Zeile zeigt „Keine funktionierende Stimme“. Tadschikisch: keine Stimme → Zeile ausgeblendet.

**Richtige Stimme je Sprache** (ein Text mit vier Sprachen):
Deutsch → Thorsten ✅ · Englisch → Alan ✅ · Russisch → Irina ✅ · Tadschikisch → Irina (russische Stimme, gewollt) ✅

**Lautstärke wirkt** (gemessen hinter dem Verstärker, Piper):
- 50 % → Pegel 0,063, Spitze 0,50 ✅
- 15 % → Pegel 0,022, Spitze 0,15 ✅

Windows: Lautstärke 0,05 wird an die Sprachausgabe übergeben ✅ (Windows-Lautstärke selbst nicht messbar).

**Geschwindigkeit wirkt:**
- Piper (derselbe Satz): 0,95 → 4,49 s · 1,30 → 5,41 s ✅
- Windows Hedda: Tempo 0,8 → 4,44 s · 1,4 → 3,98 s 🟡 (wirkt, aber nur schwach – so verhält sich die Windows-Stimme in Chromium)

**Neustart:** Deutsch = Katja und ★ Standard = Katja über die Oberfläche gewählt → App beendet und neu gestartet → Einstellung gespeichert ✅,
Oberfläche zeigt Katja mit aktivem ★ ✅, deutscher Satz wird von Katja gesprochen ✅.

**Rückfall:**
- Piper fehlt (Test mit leerem Piper-Ordner): Es werden nur die 5 Windows-Stimmen angeboten, mit Hinweis ✅. Deutsch (eingestellt: Thorsten) → **Hedda** spricht ✅. „Erst Windows“ → Hedda ✅.
- Piper-Hilfsprogramm mitten im Betrieb beendet (2×): Piper startet sich in ca. 2 s selbst neu, der Satz wartet und Thorsten spricht. Ein Rückfall war dabei gar nicht nötig ✅.
- Rückfall bei einem fehlgeschlagenen Satz (Piper liefert nichts) → nächste Stimme, und „kein Rückfall“ → still mit Hinweis, ohne zu hängen: in automatischen Tests geprüft ✅.

**Automatische Tests:** 557 bestanden (+16 Stimmen-Tests); alle bisherigen Sprachausgabe-Tests unverändert grün.

## Beim Testen gefunden
- Mein erstes Testskript hat Einstellungen am Fenster vorbei gespeichert. Dadurch liefen die ersten 7 Hörproben laut statt mit 5 %, und der Windows-Tempo-Test sprach mit Thorsten.
  Das war **kein App-Fehler** (über die Oberfläche wird richtig gespeichert). Für Tests gibt es jetzt einen Zugang, der wie die Oberfläche speichert; der Test wurde wiederholt.

## Bekannte Einschränkungen
- **Englisch:** In Jarvis gibt es nur die Piper-Stimme Alan (♂). Eine englische Windows-Stimme meldet Windows dem Programm nicht. Ohne Piper liest Windows Englisch mit einer Stimme, die es selbst wählt.
- **Persisch, Tadschikisch:** keine eigene Stimme. Tadschikisch liest die russische Stimme. Neue Stimmen nur mit Download (Phase V3, Ihre Zustimmung).
- **Weibliche Piper-Stimme:** nicht installiert (Download nötig). Weiblich gibt es Deutsch über Windows (Hedda, Katja) und Russisch (Irina).
- **Windows-Tempo** wirkt nur schwach.
- **Geschlecht** kommt aus einer Namensliste; unbekannte Stimmen zeigen „·“.
- **Die Prüfung** der Stimmen läuft nur beim Öffnen der Stimmen-Seite (ca. 8 s). Im Alltag nimmt Jarvis die vorhandenen Stimmen und springt bei Fehlern auf den Rückfall.
- **„Kein Rückfall“:** Ist die gewählte Stimme gar nicht mehr vorhanden (deinstalliert), spricht trotzdem die erste vorhandene Stimme der Sprache, damit Jarvis nicht stumm bleibt.
