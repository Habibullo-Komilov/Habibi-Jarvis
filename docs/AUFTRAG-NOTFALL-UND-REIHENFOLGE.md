# Notfall-Hilfe im Pflegedienst + Reihenfolge bis nächste Woche

Stand: 28.11.2026. Der Inhaber macht die Ausbildung zur Pflegefachkraft und arbeitet im Pflegedienst.
Dieses Dokument legt fest, **was** gebaut wird und **in welcher Reihenfolge**, damit es auch mit
knappem Claude-Limit planbar weitergeht. Es ersetzt keine Anweisung des Arbeitgebers.

---

## 1. Notfall-Hilfe: Grundsätze (nicht verhandelbar)

1. **112 zuerst.** Jarvis darf einen Notruf nie verzögern. Bei Lebensgefahr: sofort 112.
   Den Notarzt schickt die Leitstelle über 112, er wird nicht selbst gesucht.
   Für Nicht-Notfälle außerhalb der Praxiszeiten gilt 116117.
2. **Jarvis entscheidet nichts Medizinisches.** Keine Diagnosen, keine Dosierungen, keine Anweisung,
   ein Medikament zu geben. Medikamente gibt es nur nach ärztlicher Anordnung, nach Medikamentenplan
   und Standard des Pflegedienstes. Bei Unsicherheit: Pflegefachkraft, Büro oder Arzt anrufen.
3. **Erste-Hilfe-Anleitungen sind feste, geprüfte Texte** aus offiziellen Quellen (z. B. aktuelle
   ERC-Leitlinien, DRK). Sie werden **nicht** von der KI erzeugt, mit Quelle und Stand versehen und
   vom Inhaber oder seiner Praxisanleitung freigegeben, bevor sie aktiv werden.
4. **Datenschutz und Schweigepflicht im Dienst:** Im „Dienstmodus“ läuft nichts online (keine
   Online-Erkennung, keine Cloud-KI), nichts wird aufgenommen oder gespeichert, keine Patientennamen.
   Vor dem Einsatz im Dienst muss der Inhaber die Nutzung mit seiner Pflegedienstleitung klären.
5. Anrufe, SMS und Standort-Weitergabe **nur an Kontakte, die der Inhaber selbst angelegt hat.**

## 2. Was Jarvis im Notfall tun soll (Handy-Jarvis, Fahrplan p)

| Befehl (Beispiel) | Aktion |
|---|---|
| „Jarvis, Notfall“ | Notfall-Modus rot, große Knöpfe: 112 · Büro · PDL · Standort senden |
| „Ruf den Rettungsdienst“ | 112 wählen, Lautsprecher an. Falls Android Notrufe aus Apps nicht direkt erlaubt: Wählfeld mit 112 öffnen und laut ansagen „Bitte auf Anrufen tippen“. Vorher prüfen, was Android hier zulässt. |
| „Ruf das Büro“ / „Ruf die PDL“ | gespeicherten Kontakt anrufen, Lautsprecher an |
| „Schick dem Büro meinen Standort“ | SMS mit Standort an das Büro, nur nach gesprochenem „Ja“ |
| „Wiederbelebung“ | Takt-Geber 100–120 pro Minute (Ton und Anzeige), Zähler, Zeit seit Beginn, geprüfter Ablauf laut ansagen. Hinweis: Die Leitstelle leitet am Telefon zusätzlich an. |
| „Notfall-Protokoll“ | Uhrzeit von Ereignissen notieren („Notruf 14:02“, „Rettungsdienst da 14:11“), nur lokal, ohne Namen |
| „Alles gut“ | zurück zu Normal |

- Alles per Stimme, ohne das Handy anzufassen. Eine falsche Erkennung darf nie einen Anruf an
  fremde Nummern auslösen. Unsichere Erkennung → nachfragen.
- Funktioniert auch ohne Internet (Anrufe gehen über das Telefonnetz).

## 3. Medikamente und Lernen (Lernmodus, nicht im Notfall)

- **Packung scannen** (Barcode/PZN) oder Namen sagen → Jarvis zeigt die offizielle Gebrauchsinformation
  (Beipackzettel) aus einer seriösen Quelle mit Link. Keine Erkennung von losen Tabletten per Kamera
  (zu unzuverlässig).
- **Lernwissen** zu Applikationsarten (oral, sublingual, rektal, subkutan, intramuskulär usw.),
  Krankheitsbildern (z. B. Asthma) und Nebenwirkungen als Karteikarten und Quiz – immer mit dem Hinweis:
  „Lernwissen. Im Dienst gilt die ärztliche Anordnung und euer Standard.“
- **Lehrvideos:** nur Links zu seriösen Quellen (z. B. DRK, Fachverlage), keine KI-erzeugten Anleitungen.

## 4. Alltag: Präsentationen, Apps, E-Mail

- **Präsentationen besser:** erst Gliederung zeigen, dann Folien; Vorlagen (Schule/Pflege, Business);
  Quellen auf der letzten Folie; Inhalte zum Gegenprüfen markieren.
- **Andere KI-Webseiten (Copilot, Gemini) nicht per Browser fernsteuern** – das ist unzuverlässig und
  oft gegen deren Nutzungsbedingungen. Jarvis nutzt Gemini bereits direkt über die Schnittstelle.
- **Mehrere E-Mail-Konten:** erst nur lesen. Neu: **Abo-Übersicht** – welche Abos/Verträge an welcher
  Adresse hängen (Name, Preis falls erkennbar, Kündigungslink). Kündigen oder antworten nur nach Ja.

## 5. Reihenfolge (realistisch mit knappem Limit)

**Sofort, ohne Claude Code (macht der Inhaber selbst):**
Notfall-SOS am Handy einschalten, Notfallkontakte und Kontakte „Büro“/„PDL“ anlegen, freihändiges
Anrufen mit Gemini am Handy testen, Notfallplan des Pflegedienstes erfragen.

**Diese Woche (Rest-Limit):**
1. Hören fertig machen (läuft gerade, Grundlage für alles).

**Nächste Woche (nach dem Zurücksetzen des Limits), je ungefähr eine Sitzung:**
2. Handy-Jarvis Grundgerüst (Fahrplan p) mit den Notfall-Funktionen aus Abschnitt 2 und Dienstmodus.
3. Präsentationen und Word verbessern (Abschnitt 4).
4. E-Mail-Konten lesen + Abo-Übersicht (Fahrplan d, erweitert).
5. Lernmodus Medikamente/Krankheiten (Abschnitt 3) + Erste-Hilfe-Karten nach Freigabe.
6. Danach: Programme bedienen (o), Ideen aus ZEHEN (q), Gemini Live (r), 3D-Lernmodelle (s), Gesten (u).

Nach jedem Schritt: sichern, `docs\UMBAU-STAND.md` aktualisieren, kurzer Bericht, nichts installieren
ohne OK.
