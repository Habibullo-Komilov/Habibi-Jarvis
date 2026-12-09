# Prüfliste HABIBI JARVIS – Stand 28.11.2026, Version 0.38.3 (installiert)

Geprüft gegen: FAHRPLAN.md · docs/design-referenz/soll/SOLL-VORLAGE.md · docs/AUFTRAG-PROFI-UMBAU.md · docs/AUFTRAG-HOEREN.md ·
docs/AUFTRAG-NOTFALL-UND-REIHENFOLGE.md · docs/design-referenz/VIDEO-GESTEN-3D.md.
Tests mit der **installierten** Version: Sätze über die Laptop-Lautsprecher (Windows-Stimme Hedda), Tasten per Tastendruck, Ergebnis aus `jarvis.log`.
Herunterfahren/Neustart nur im Testmodus der installierten Version (Ein/Aus-Befehle werden dort nur protokolliert).

## ⚠ Vorfall 28.11.2026, 18:59
Beim Test hat das Tastenkürzel mit **Leertaste** (Strg+Alt+Umschalt+Leertaste) den markierten Knopf „Bestätigen“ der Herunterfahren-Karte ausgelöst –
der Laptop wurde heruntergefahren (Neustart 19:01). Behoben in 0.38.2: Bestätigen nur noch per echtem Maus-/Fingerklick (`shared/realClick.ts`,
Tastatur/Programm-Klick zählen nie), Knöpfe nicht per Tab erreichbar, Leertaste/Enter in Jarvis-Kürzeln verboten, gespeicherte Kürzel mit Leertaste
werden auf Strg+Alt+Umschalt+J umgestellt. Nachgeprüft: Tastatur-/Programm-Klick löst die Karte nicht mehr aus.

## FERTIG UND GETESTET (mit Beleg)
| Punkt | Beleg |
|---|---|
| Sprech-Taste ohne „Hey Jarvis“ (**Strg+Alt+Umschalt+J**), änderbar in Einstellungen → Allgemein mit Prüfung | Protokoll „Tastenkürzel … sprechen ohne Hey Jarvis“; Unit-Tests; Word-Abfrage: Strg+Alt+Leertaste = „Vorlesen“ (deshalb nicht genommen) |
| Taste + „Öffne Word“ öffnet Word | Ende-zu-Ende-Test: Text „Öffne Word.“, „Aktion: programm_oeffnen → ausgefuehrt“, Word-Prozess gestartet |
| Fernsehsatz im Gespräch wird ignoriert | „Hey Jarvis“ erkannt, danach „Gespräch: nicht angesprochen – ignoriert“ |
| Präsentation: erst Gliederung, dann „Ja“, dann Folien | „Erstelle eine Präsentation über Diabetes“ → Gliederung → gebaut; 8 Folien, PowerPoint-Prüfung: kein abgeschnittener Text, keine Überlappung, Notizen auf allen Folien |
| Quellen nur mit erreichbarem Link, sonst „Quellen bitte ergänzen“ | Diabetes: „Quellen: 4 von 5 mit erreichbarem Link“; Unit-Test: Buch ohne Link fällt weg |
| Notfall-Taktgeber 110/min | Gemessen in der installierten Version: 168 Schläge in 91,4 s = **110 pro Minute** |
| „Notiere …“ + „Alles gut“ + Protokoll ohne Namen | notfall-protokoll.txt: „Atmung wieder da.“, „Notfall beendet“; Namen-Filter per Unit-Test |
| 30-Sekunden-Countdown vor Herunterfahren/Neustart/Abmelden (0.38.3) | Testmodus: Zähler läuft, „Stopp“ und Klick auf ABBRECHEN brechen ab (Protokoll); Ablauf nach 30 s per Unit-Test |
| PC-Befehl mit Bestätigungskarte | Testmodus der installierten Version: Karte „Herunterfahren“ erscheint, Tastatur-/Programm-Klick löst nicht aus, „Abbrechen“ schließt |
| Strenger Hör-Modus, Rückspeicher, eigener Pegel-Ausgleich, Protokoll pro Äußerung | Protokollzeilen „Äußerung …“, „Aufnahme-Format …“, „Rohtext …“ bei jeder Aufnahme |
| Sprechen: Umlaute richtig (UTF-8-Reparatur), deutsche Aufbereitung | Rücktest echte Piper-Stimme → Erkennung 9/10 (0.36) |
| Profi-Umbau: Anbieter automatisch, schnelle Antwort | erstes Wort 0,4–0,5 s gemessen (0.35) |
| Jarvis-Desktop im Soll-Stil + 4 Farbmodi | Fotos 0.35; Notfall-Modus rot beim Takt-Start (Protokoll „Modus: alarm“) |
| Einstellungen „Stimme“ und Mini-Fenster nach Soll-Bild | Fotos 28.11. (view-p-stimme, view-p-mini) |

## TEILWEISE (was fehlt)
- **„Jarvis, Notfall“ per Sprache:** Verhörer „JARVIS neutral“ und weitere Varianten werden seit 0.38.3 erkannt (Unit-Test). Mit echter Stimme noch prüfen; Rückkehr mit „Alles gut“ ✓.
- **„Jarvis, Wiederbelebung“:** Test-Stimme verhört („WIEDERBELIEBUNG“) → seit 0.38.2 erkannt, aber nicht erneut akustisch geprüft.
- **Hören mit echter Stimme:** Vorlese-Runde im Mikrofon-Assistenten seit 0.37.1 nicht wiederholt (letzte: 4/8, Ursache behoben).
- **Hintergrund-Gespräche im Raum** werden weiter mit aufgenommen; Befehle werden herausgefiltert, „Ja/Nein“ aus Gemisch zählt nicht mehr.
- **Taste in Word/PowerPoint/Edge echt gedrückt:** Windows ließ die Fenster nicht nach vorne; nur Word-Belegungsabfrage möglich.
- **Ansagetexte Taktgeber:** ENTWURF, Freigabe durch Inhaber mit Praxisanleitung fehlt.
- **Gesichts-Hologramm:** Platzhalter Drahtgitter-Kugel; Foto fehlt.
- **Handsteuerung zwei Hände/Rückfall unter 12 fps:** eingebaut, nicht mit echter Kamera getestet.

## OFFEN (noch nicht angefangen)
1. Handy-Jarvis mit Notfall-Hilfe (eigene APK; Downloads JDK, NDK/CMake nach Freigabe).
2. Drücken-zum-Sprechen (Taste gedrückt halten), RAM-90-%-Prüfung / Ollama nur bei Bedarf.
3. Offline-Modus-Test (Präsentation/Word über Ollama) und Warteschlange für Online-Aufträge.
4. E-Mail-Konten + Abo-Übersicht.
5. Lernmodus Medikamente/Krankheiten (Beipackzettel mit Quelle).
6. Programme selbst bedienen (UI Automation), „Jarvis, aktualisiere dich“.
7. Gemini Live (Option), 3D-Lernmodelle (.glb), Gesten-Effekte, Gesten-Anzeige und -Regler (VIDEO-GESTEN-3D Punkte 1–5).
