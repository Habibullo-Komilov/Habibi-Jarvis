# Testbericht HABIBI JARVIS 0.29.1 – vollständiger Funktionstest (25.11.2026)

**Wie getestet:** echte installierte App (0.29.1) mit einer **Kopie** Ihrer Daten · Ihr Protokoll (`jarvis.log`, 1 191 Zeilen) ausgewertet ·
Spracherkennung mit Testsätzen (Windows-Stimmen → whisper) · Messung CPU/RAM Ihrer laufenden App · Code untersucht.
**Nicht verändert:** kein Code, nichts installiert, nichts gelöscht, nichts gesendet, keine Bildschirmfotos.

Legende: ✅ funktioniert (getestet) · 🟡 teilweise / mit Einschränkung · ❌ Fehler · ⬜ fehlt (gibt es noch nicht) · ❔ nicht live prüfbar

## Übersicht
| Bereich | ✅ | 🟡 | ❌ | ⬜ |
|---|---|---|---|---|
| 1 KI & Kommunikation | Gespräch, Kontext, Rückfragen | Unterbrechen (repariert 0.29.1, nicht mit Ihrer Stimme geprüft) | – | – |
| 2 Sprache & Stimme | Erkennung de/en/ru, „Hey Jarvis“, Piper de/en | Russisch nur Windows-Stimme, Tadschikisch → russische Stimme | Piper-Zeitüberschreitungen (31×) | Tadschikische Stimme |
| 3 Online/Offline | Online, automatische Umschaltung | Offline-KI sehr langsam | Ausweichkette endet zu oft bei Ollama | – |
| 4 Hand & Kamera | Laptop-Kamera, Erkennung startet, Zeiger/Klick (simuliert) | Gesten mit echter Hand ❔ | – | – |
| 5 3D-Oberfläche | Globus, Kern, 6 Zustände, Leistung | – | Globus zeichnet 144 Bilder/s auch in Ruhe | – |
| 6 Assistenz | Einkaufsliste, Dateisuche | Erinnerung/E-Mail nur online | Offline-KI behauptet „festgehalten“, speichert aber nichts | Kalender/Gmail nicht verbunden |
| 7 PC-Steuerung | Programme öffnen | Dateien suchen (nur Windows-Index) | – | Fenster wechseln, Löschen |
| 8 Sicherheit | Schlüssel verschlüsselt, Senden nur nach Klick | Kamera/Mikro-Fehlertexte vorhanden ❔ | Schlüssel-Reste im Protokoll | – |

## 1 KI und Kommunikation
| Test | Ergebnis | Zeit |
|---|---|---|
| Normales Gespräch („Hauptstadt von Frankreich?“) | ✅ „Paris“ | 0,9 s (Groq) |
| Kontext: „Mein Lieblingsessen ist Plov“ → „Was ist mein Lieblingsessen?“ | ✅ „Plov“ | 0,9 s |
| Rückfrage: „Einwohner Berlin?“ → „Und Hamburg?“ | ✅ „Hamburg hat ungefähr 1,9 Millionen“ | 0,9 s |
| Unterbrechen während Jarvis spricht | 🟡 in 0.29.1 repariert (Selbst-Unterbrechung), Echo-Test ✅, mit Ihrer Stimme ❔ | – |

## 2 Sprache und Stimme
| Test | Ergebnis |
|---|---|
| Spracherkennung (whisper, offline) Deutsch | ✅ wortgenau: „setz Milch und Brot auf die Einkaufsliste und erinnere mich morgen um 9 Uhr an den Zahnarzt“ (8,3 s) |
| Englisch | ✅ wortgenau (5,7 s) |
| Russisch | ✅ wortgenau (5,4 s) |
| Tadschikisch | ❔ keine tadschikische Test-Stimme vorhanden; whisper kann Tadschikisch, Qualität beim kleinen Modell unbekannt |
| Antworten der KI auf Englisch / Russisch / Tadschikisch | ✅ „The capital of Japan is Tokyo.“ · „Столицей России является Москва.“ · „Пойтахти Тоҷикистон Душанбе аст.“ |
| „Hey Jarvis“ | ✅ laut Protokoll 21× erkannt (lokal) |
| Piper Deutsch (Thorsten) / Englisch (Alan) | ✅ 2,7 s bzw. 2,4 s für einen Satz |
| Russisch / Tadschikisch sprechen | 🟡 nur Windows-Stimmen Irina/Pavel; Tadschikisch wird mit **russischer** Stimme gelesen ⬜ keine tadschikische Stimme |
| Englische Windows-Stimme | 🟡 keine in der App sichtbar → Englisch nur über Piper |
| **Fehler:** „Piper antwortet nicht (Zeitüberschreitung)“ | ❌ **31×** im Protokoll, gehäuft gleichzeitig → wahrscheinlich, wenn der Laptop ausgelastet ist (wenig RAM). Dann spricht die Windows-Stimme. |

## 3 Online und Offline
| Test | Ergebnis |
|---|---|
| Online-KI (Groq) | ✅ 0,2–0,5 s bis zum ersten Wort |
| Automatische Umschaltung | ✅ funktioniert: Groq → Gemini → Ollama |
| **Fehler:** Ausweichen endet zu oft bei Ollama | ❌ Nach ~10 schnellen Fragen meldet **Groq „zu viele Anfragen“**, **Gemini-Tageskontingent ist aufgebraucht** (86× im Protokoll) → Antwort kommt von der Offline-KI und dauert **60–65 s** |
| Offline-KI (Ollama qwen3.5:4b) | 🟡 richtig („5“), aber **67 s** für „2 plus 3“; nur **1,1–1,4 GB RAM frei** (das Modell braucht ~3,6 GB) |
| Internetausfall | ❔ nicht live getestet (Ihr Internet wurde nicht abgeschaltet). Code: wartet auf Netz nach dem Aufwachen und weicht auf Ollama aus (seit 0.23.1) |

## 4 Hand- und Kamerasteuerung
| Test | Ergebnis |
|---|---|
| Laptop-Kamera | ✅ „ASUS FHD webcam“, eingebaut, Standard; kein Handy nötig |
| Handerkennung startet | ✅ MediaPipe läuft, 30 Bilder/s (bei Last 15) |
| Zeiger, Klick, Ziehen, Scrollen, Pause | ✅ mit künstlichen Handdaten 8/8; mit echter Hand ❔ |
| 👍 Bestätigen / 👎 Zurück | 🟡 neu in 0.29.1, Sperrliste geprüft ✅, mit echter Hand ❔ |
| Ihr echter Test (Protokoll 12:24) | 🟡 Hand wurde einmal erkannt („pausiert“), danach 60 s keine Hand → automatisch aus |

## 5 3D-Oberfläche
| Test | Ergebnis |
|---|---|
| Globus / Holo-Kern, Umschalten | ✅ (Knopf oben, seit 0.29.1) |
| 6 Zustände, Sprachreaktion | ✅ verschiedene Farben; Mikrofon/Piper-Reaktion 24–52 ms |
| Leistung Kern | ✅ 0,2 ms Prozessor pro Bild, 30/60 Bilder/s |
| **Fehler:** Globus | ❌ zeichnet immer mit Bildschirm-Takt (**144 Bilder/s**), auch in Ruhe → Ihre App braucht im Leerlauf **5 % des ganzen Prozessors** (gemessen 20 s). Globe.tsx darf nicht verändert werden → Lösung nur mit Ihrer Zustimmung |

## 6 Persönliche Assistenz
| Test | Ergebnis |
|---|---|
| Einkaufsliste („Setz Milch auf die Einkaufsliste“) | ✅ sofort, ohne KI, gespeichert |
| Dateien suchen („Suche in meinen Dokumenten nach Rechnung“) | 🟡 1 Treffer gefunden, aber Suchwort wurde zu „Dokumenten Rechnung“ (Füllwort nicht entfernt) |
| Dateien zusammenfassen | ❔ nicht getestet – dafür würde ein Dokument an Gemini geschickt (Datenschutz) |
| **Fehler:** Erinnerung („morgen 9 Uhr Zahnarzt“) | ❌ kam über die **Offline-KI** (Groq/Gemini gesperrt): Antwort „das habe ich für dich festgehalten“, **aber keine Karte, nichts gespeichert** (0 Erinnerungen) – falsche Behauptung |
| E-Mail vorbereiten | ❌ im Test keine Antwort in 60 s (Offline-KI noch beschäftigt); Senden ginge nur über Gmail – **nicht verbunden** |
| Kalender | ⬜ nicht verbunden (keine Kalender-Adresse, kein Google-Konto) |

## 7 PC-Steuerung
| Test | Ergebnis |
|---|---|
| Programme öffnen | ✅ (Teil A, 24.11. getestet) – **öffnet sofort ohne Rückfrage** (bei unklaren Namen fragt Jarvis nach) |
| Text einfügen / bearbeiten in anderen Programmen | ✅ (Teil B, 25.11. getestet), gesperrte Fenster werden verweigert |
| Fenster wechseln („wechsle zu Word“) | ⬜ gibt es nicht |
| Dateien suchen | 🟡 über Windows-Suchindex (s. o.) |
| Dateien löschen | ⬜ gibt es nicht (Jarvis kann keine Dateien löschen – daher auch keine Lösch-Rückfrage nötig) |

## 8 Sicherheit und Stabilität
| Test | Ergebnis |
|---|---|
| API-Schlüssel | ✅ verschlüsselt (Windows-DPAPI), **nicht** in settings.json, nicht im Code |
| **Fehler:** Schlüssel-Reste im Protokoll | ❌ 4 Zeilen (24.11.): OpenAI-Fehlermeldung enthält Anfang + Ende des Gemini-Schlüssels („AQ.Ab8…4chA“) |
| Falscher Schlüssel | ❌ Feld „OpenAI-kompatibel“ enthält den **Gemini-Schlüssel** (Systemprüfung meldet es) |
| E-Mail senden | ✅ nur nach Klick auf „Senden“ **plus** Rückfrage (Code geprüft) |
| Termine / Erinnerungen | ✅ nur nach Klick (Code geprüft) |
| Mikrofon / Kamera erlaubt | ✅ beide „granted“; Fehlertexte bei fehlendem Zugriff vorhanden ❔ (nicht abgeschaltet) |
| CPU im Leerlauf | 🟡 5,1 % des ganzen Prozessors (Ursache: Globus 144 Bilder/s + „Hey Jarvis“-Zuhören) |
| RAM Jarvis | ✅ 275 MB im Leerlauf (443 MB beim Start, ~1 GB mit Kern/Hand) |
| **RAM des Laptops** | ❌ nur **0,9–1,4 GB frei** von 15,6 GB (Windows-Speicherkomprimierung 4,9 GB, Edge-WebView ~1,3 GB) → Hauptgrund für langsame Offline-KI und Piper-Zeitüberschreitungen |

## Fehler – Ursache – Vorschlag (nach Wichtigkeit)
| # | Fehler | Ursache | Vorschlag |
|---|---|---|---|
| 1 | Antworten dauern plötzlich 60+ s | Groq-Limit + Gemini-Tageskontingent leer → Offline-KI bei wenig RAM | Groq-Limit abfangen (kurz warten statt sofort Ollama), Hinweis „Online-Kontingent leer“, kleineres Offline-Modell (Phase 5, Download nur mit Zustimmung) |
| 2 | Erinnerung „festgehalten“, aber nicht gespeichert | Offline-KI liefert keine Aktions-Karte | Erinnerungen/Termine **ohne KI** erkennen (wie die Einkaufsliste) und ehrliche Meldung, wenn nichts gespeichert wurde |
| 3 | Piper-Zeitüberschreitung (31×) | wenig freier RAM / Last | Zeitgrenze und Neustart von Piper prüfen, Satz-Warteschlange begrenzen |
| 4 | Schlüssel-Reste im Protokoll | Fehlermeldungen der Anbieter werden ungefiltert gespeichert | Schlüssel in allen Protokollzeilen unkenntlich machen; alte Zeilen bereinigen (nur mit Zustimmung) |
| 5 | Globus 144 Bilder/s im Leerlauf | Globe.tsx ohne Bildraten-Grenze | Nur mit Ihrer Zustimmung: Grenze außerhalb von Globe.tsx (z. B. umgebende Komponente) oder in Globe.tsx |
| 6 | Dateisuche mit Füllwort | Suchwort-Erkennung | „in meinen Dokumenten“ entfernen |
| 7 | Fenster wechseln fehlt | nicht gebaut | „Wechsle zu Word“ über den vorhandenen Windows-Helfer |
| 8 | Tadschikische Stimme fehlt | keine Stimme verfügbar | prüfen, ob es eine freie tadschikische Piper-Stimme gibt (Download nur mit Zustimmung) |

## Was nur Sie erledigen können
- „OpenAI-kompatibel“-Schlüssel **löschen** (⚙ Einstellungen → Schlüssel) · Groq-Schlüssel erneuern
- Google-Konto verbinden (Kalender, Gmail), falls gewünscht
- Echte Tests: Hand vor der Kamera, Gespräch mit Unterbrechen, 3D-Kern ansehen
