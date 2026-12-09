# Funktions-Checkliste 0.95.0

Erzeugt aus `src/shared/featureRegistry.ts` (Funktions-Audit, Phase 3A). Jede Funktion ist per Knopf, Menü oder Sprachbefehl erreichbar. System-Warnungen verstecken keine Einträge; Notfall nur per ausdrücklichem Start.

| Funktion | Erreichbar über | Beispiel |
|---|---|---|
| Großer Mikrofon-Knopf (Diktieren) | button | 🎙 Diktieren |
| Handsteuerung | button, voice | ✋ Hand |
| Gebärden lernen | button | 🤟 Gebärden lernen |
| Ansicht Globus | button, menu | 🌍 Globus |
| Ansicht Kern | button, menu | ✦ KERN |
| Ansicht Kosmos | button, menu | ☀ KOSMOS |
| Ansicht Live HUD | button, menu | ◉ Live HUD |
| Jarvis-Desktop | button, voice | ⬢ Desktop |
| Mini-Fenster | button | ▣ Mini |
| Einstellungen | button, menu | ⚙ Einstellungen |
| Einstellungs-Tabs (Allgemein/Stimme/Aussehen/Hände/Kontakte/Konten/Status/Erweitert) | menu | Einstellungen → Tabs |
| Mikrofon-Test | menu | Einstellungen → Stimme → Mikrofon einrichten |
| E-Mail / Postfach | menu, voice | Postfach-Panel links |
| Kalender | menu | Kalender-Panel links |
| Wetter Berlin | menu | Wetter-Panel links |
| Notizen & Gedächtnis | menu, voice | Einstellungen → Kontakte & Notizen |
| PC-Befehle (Herunterfahren/Sperren/Papierkorb) | voice | Fahr den PC herunter |
| Windows-Einstellungen öffnen | voice | Öffne die Bluetooth-Einstellungen |
| Dunkel-/Hellmodus | voice | Mach den Dunkelmodus an |
| App installieren (winget) | voice | Installiere Spotify |
| Ordner/Datei erstellen | voice | Erstelle einen Ordner Test auf dem Desktop |
| Aufräum-Assistent | voice | Räume auf |
| Medien (Play/Pause/Lautstärke) | voice, button | Mach lauter |
| Notfall-Ablauf | voice, button | Notfall |
| Kamera / Sehen | button, voice | Kamera an |
| Bildschirm-Sehen | voice | Was siehst du auf dem Bildschirm? |
| Speicher-Assistent | voice | Was belegt meinen Speicher? |
| Lernen (Pflege) | voice, menu | Frag mich ab zu Dekubitus |

## Modus-Logik

- System-Warnungen (Platte/RAM/Akku) = ruhiger Hinweis + Statuszeile „Modus: Normal · Hinweis beachten“ – keine Panels/Knöpfe werden versteckt.
- NOTFALL nur per NOTFALL-Knopf oder „Notfall“; Rückkehr zu Normal, sobald die Ursache weg ist (decideMode).

## Mikrofon

- Großer Knopf „🎙 Diktieren“ in der Hauptansicht und am Chat-Eingabefeld: tippen → sprechen → tippen → Prüf-Karte (Senden/Nochmal/Abbrechen).
- Mikrofon-Test: Einstellungen → Stimme → Mikrofon einrichten (Pegel-Test + Verstärkung).
