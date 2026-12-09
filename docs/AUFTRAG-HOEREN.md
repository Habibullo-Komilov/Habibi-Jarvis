# Auftrag: Jarvis hört und versteht richtig – mit dem echten Mikrofon

## Ausgangslage (28.11.2026)

- Test mit künstlichen Audio-Dateien: 20 von 20 richtig.
- Test des Inhabers mit echter Stimme und echtem Mikrofon: **Jarvis versteht ihn weiterhin schlecht.**
- Folgerung: Die Logik ist nicht das Problem. Das Problem liegt **im echten Mikrofon-Weg**
  (Gerät, Abtastrate, Pegel, Pausen, Echo, Wake-Word). Künstliche Dateien umgehen genau diesen Weg.

## Arbeitsweise

- Am Stück arbeiten. Nur anhalten für: die Vorlese-Runde mit dem Inhaber (Schritt 5),
  Installieren, Löschen, Downloads.
- Testaufnahmen bleiben lokal und werden nach der Auswertung gelöscht. Ausnahme: Die
  Online-Erkennung über Groq ist eingeschaltet, dem hat der Inhaber zugestimmt.
- Nach jedem Schritt sichern und `docs\UMBAU-STAND.md` aktualisieren.

## Schritt 1: Bestandsaufnahme

- Welche Version ist installiert und läuft? Läuft nur eine?
- Ist in den **echten** Einstellungen des Inhabers die Groq-Erkennung an und der Schlüssel gültig?
- Protokoll der letzten Äußerungen des Inhabers: Welche Erkennung wurde benutzt, wie lang war
  die Aufnahme, wie laut, welcher Text kam heraus, was wurde verworfen?
- Ab jetzt für **jede** Äußerung protokollieren: Gerät, Dauer, Pegel, Erkennung (online/offline),
  erkannter Text, verworfen ja/nein und warum. Ohne Schlüssel, ohne Ton zu speichern.

## Schritt 2: Die Mikrofon-Kette prüfen

- Welches Mikrofon nutzt Jarvis? Das Windows-Standardgerät oder ein anderes?
  Alle vorhandenen Mikrofone auflisten.
- Abtastrate und Kanäle der Aufnahme. Stimmt die Umrechnung auf 16 kHz?
  **Test:** 5 Sekunden aufnehmen, dann muss die Datei genau 5 Sekunden lang sein.
  Ist sie kürzer oder länger, ist der Ton verzerrt.
- Pegel: Durchschnitt und Spitze. Zu leise? Übersteuert?
- Windows-Effekte prüfen (Sprachfokus, Studio-Effekte, Rauschunterdrückung) und
  nur berichten, nicht selbst umstellen.

## Schritt 3: Akustischer Selbsttest – echte Kette, ohne den Inhaber

- 20 Testsätze (dieselben wie im letzten Test) über die **Laptop-Lautsprecher** abspielen
  (Lautstärke etwa 60 %), über das **echte Mikrofon** aufnehmen und durch die echte App schicken.
- Genauso 10 Antworten von **Jarvis' eigener Stimme** über die Lautsprecher abspielen, über das
  Mikrofon aufnehmen und erkennen lassen. So zeigt sich, ob man seine Stimme in echt versteht.
- Tabelle: Satz → verstanden als → ✓/✗. **Ziel: mindestens 18 von 20.**

## Schritt 4: Typische Ursachen beheben

- **Echo:** Jarvis hört sich selbst. Mikrofon stumm schalten, solange Jarvis spricht,
  oder Echo-Unterdrückung einbauen.
- **Wake-Word schneidet den Anfang ab:** „Hey Jarvis, öffne Word“ muss in einem Atemzug klappen.
  Die Aufnahme beginnt schon beim Wake-Word, nicht erst danach.
- **Pausen:** Ein Satz darf nicht mitten im Sprechen enden. Die Länge der Pause prüfen.
- **Zu leise oder zu laut:** automatischer Pegel-Ausgleich mit Grenzen.
- **Zu kurze Aufnahmen** nicht verwerfen, wenn es ein bekannter Befehl ist.
- **Wortliste** für die Erkennung (Jarvis, Alex, Word, PowerPoint, Berlin, Pflege,
  Präsentation, Dekubitus …) und eine Korrektur-Liste für bekannte Verhörer.
- Bei unsicherer Erkennung **nachfragen** („Meintest du: Öffne Word?“) statt falsch handeln.

## Schritt 5: Neu – Assistent „Mikrofon einrichten“

- Zu finden in den Einstellungen unter Stimme. Aufruf auch per „Jarvis, richte das Mikrofon ein“.
- Jarvis zeigt nacheinander 8 kurze Sätze, der Inhaber liest sie vor.
- Jarvis misst Pegel und Erkennung, probiert die vorhandenen Mikrofone und Einstellungen
  durch, **wählt automatisch die beste** und speichert sie.
- Ergebnis groß anzeigen: „7 von 8 verstanden – eingestellt.“
- Die Aufnahmen werden danach gelöscht.

## Schritt 6: Mit dem Inhaber prüfen

- Testbuild bauen. Vorher die installierte Version beenden.
- Den Inhaber **einmal** bitten, in der Testversion „Mikrofon einrichten“ zu machen (etwa 2 Minuten).
- Ergebnis aus dem Protokoll auswerten, Ursachen beheben, wiederholen, bis
  **mindestens 7 von 8** verstanden werden.
- Dann fragen, ob installiert werden soll.

## Abnahme

- Akustischer Selbsttest (Schritt 3): mindestens 18 von 20.
- Vorlese-Runde des Inhabers: mindestens 7 von 8.
- Protokoll pro Äußerung vorhanden, ohne Schlüssel und ohne gespeicherten Ton.
- Bericht in 10 Zeilen plus Tabellen.
