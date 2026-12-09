# Phase F1a – Fähigkeiten-Register und Sicherheit (Version 0.33.0, 26.11.2026)
Freigabe des Inhabers: **nur F1a**. Git-Sicherung davor: Tag `habibi-desktop-vor-0.33.0` (`1a092b8`).
Nichts installiert oder heruntergeladen, keine kostenpflichtigen Dienste, Schlüssel unberührt, keine Installer gelöscht. F1b, F1c, D1 nicht begonnen.

## Entscheidungen des Inhabers (umgesetzt)
1. 🟢 harmlose Aktionen ohne Rückfrage – Jarvis sagt, was er tut („Ich öffne Editor.“)
2. 🟡 Klick oder gesprochenes „Ja“ – nur für die angezeigte Karte
3. 🔴 nur per Klick – ein „Ja“ reicht nie

## Was neu ist
| Teil | Datei | Inhalt |
|---|---|---|
| Regeln (reine Logik) | `src/shared/skills.ts` | Beschreibung einer Fähigkeit, strenge Eingabe-Prüfung, **Sicherheits-Tor** (🟢/🟡/🔴, fremde Inhalte ≥ 🟡), Sperre gegen verbotene Arten (Shell, PowerShell, Löschen, Installieren, Registry, Bezahlen), Protokoll-Filter, ⚠-Markierung für Fehler |
| Register | `src/main/skills.ts` | führt **nur registrierte** Fähigkeiten aus · prüft Eingaben und Stufe · Abbruch (Esc/„Stopp“) · Aktionsprotokoll `aktionen.jsonl` (nur anhängen) |
| Fähigkeiten | `main.ts` | `programm_oeffnen`, `pakete`, `dateien_suchen`, `fristen_in_mails`, `wort_des_tages`, `liste` (🟢) · `erinnerung_speichern`, `termin_eintragen`, `mail_entwurf` (🟡) · `mail_senden` (🔴) |
| Programme | `apps.ts` | `handleDetailed` unterscheidet geöffnet / nicht gefunden / Rückfrage / Fehler; `handle()` liefert dieselben Texte wie vorher |
| Bestätigung | `ActionCard.tsx`, `App.tsx`, `preload.ts` | Karte meldet „Klick“, gesprochenes „Ja“ meldet „Stimme“; Esc und „Stopp“ brechen laufende Aktionen ab |

**Reihenfolge der Satzbefehle unverändert:** Programm → Pakete → Dateisuche → Fristen → Wort des Tages → Liste → sonst KI.

**Aktionsprotokoll** (`%APPDATA%\Habibi Jarvis\aktionen.jsonl`): Zeit, Fähigkeit, Stufe, Herkunft, Bestätigung, Status, Dauer.
Dazu nur unkritische Angaben (Programmname, Anzahl Treffer, Listen-Art).
**Nicht** gespeichert werden:
- der Satz, Suchwörter, Dateinamen, Listeneinträge, Erinnerungs- und Mailtexte, Empfänger;
- Meldungen bei Erfolg;
- bei Fehlern Zitate („…“) und Adressen (…@…);
- Schlüssel (werden gefiltert).

## Tests
**Automatisch:** 575 bestanden (+18: Sicherheits-Tor, Eingaben, verbotene Arten, Protokoll ohne Inhalte, Fehler mit ⚠, Abbruch, Reihenfolge, Programme).

**Echte App (Kopie der Daten), jede bisherige Aktion:**

| # | Eingabe | Ergebnis | Protokoll |
|---|---|---|---|
| 1 | „Öffne den Editor“ | „Ich öffne Editor.“ – Editor ging auf (danach vom Test geschlossen) ✅ | programm_oeffnen 🟢 ausgeführt |
| 2 | „Öffne Zauberprogramm“ | „⚠ Ich habe kein Programm … gefunden.“ ✅ (als Fehler markiert) | fehler |
| 3 | „Öffne Visual Studio“ | Rückfrage mit 3 Programmen ✅ | ausgeführt (Rückfrage) |
| 4 | „Nein“ | „Okay, ich öffne nichts.“ ✅ | ausgeführt (abgebrochen) |
| 5 | „Such meinen Mietvertrag“ | 2 Treffer ✅ | dateien_suchen, Treffer 2 (ohne Suchwort) |
| 6–7 | Einkaufsliste hinzufügen / zeigen | ✅ wie bisher | liste add / show (ohne Eintrag) |
| 8 | „Wo ist mein Paket?“ | ✅ wie bisher | pakete show |
| 9 | Fristen in Mails | „⚠ Dafür muss dein Google-Konto verbunden sein …“ ✅ | fehler |
| 10 | Wort des Tages | ✅ | ausgeführt |
| 11 | Erinnerung → Klick auf „Erinnerung speichern“ | gespeichert ✅ | erinnerung_speichern 🟡 **klick** |
| 12 | Erinnerung → „Ja“ | „Erinnerung gespeichert: Sa., 28.11.2026 10:00.“ ✅ | erinnerung_speichern 🟡 **stimme** |
| 13 | E-Mail **senden** per „Ja“ (und ohne Angabe) | **abgelehnt**: „… ein gesprochenes ‚Ja‘ reicht dafür nicht.“ – nichts gesendet ✅ | mail_senden 🔴 abgelehnt |
| 14 | ungültige Aktion („loeschen C:\\“) | „Ungültige Aktion – nichts ausgeführt.“ ✅ | – |
| 15 | Dateisuche, sofort Esc | „⚠ Abgebrochen – das Ergebnis habe ich verworfen.“ ✅ | abgebrochen |
| 16 | normale Frage („Wie viele Tage hat eine Woche?“) | KI antwortet „7“ ✅ | – (keine Fähigkeit) |

Prüfung des Protokolls auf Inhalte: Testmilch, Mietvertrag, Dateinamen, Testtermin, Mailadresse, Schlüssel → **alle nicht enthalten** ✅

## Beim Testen gefunden und behoben
- Die erste Fassung speicherte die **Antworttexte** im Protokoll (darin Dateinamen, Listeneinträge, Erinnerungszeiten). Jetzt gibt es bei Erfolg keine Meldung mehr, und Fehlermeldungen werden ohne Zitate gespeichert. Danach wurde der ganze Test wiederholt.

## Bewusst (noch) nicht im Register (F1a-Umfang)
- **Handsteuerung per Satz** und die **Text-Karten** (Einfügen/Ersetzen): unverändert, sie haben eigene Bestätigungen. Sie kommen mit F1b ins Register.
- **Knöpfe** (Kamera, Brief erklären, Datei aus der Liste öffnen): unverändert.
- **KI-Pläne mit mehreren Schritten, Vorschläge, Einstellungen-Ansicht des Protokolls:** F1b und F1c (gesperrt).
- **„Fremde Inhalte“:** Die Regel ist eingebaut und getestet (automatisch). In F1a gibt es aber noch keine KI-Aktion, die ohne Bestätigung läuft. Wirksam wird sie mit F1b.

## Kleine sichtbare Änderungen
- Fehlermeldungen von Satzbefehlen beginnen jetzt mit **⚠** (z. B. „Programm nicht gefunden“, „Google nicht verbunden“).
- Fehlertext einer Karte: „Erinnerung speichern hat nicht geklappt: …“ statt nur „…“.
