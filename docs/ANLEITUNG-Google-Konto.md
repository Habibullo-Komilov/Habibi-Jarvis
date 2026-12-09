# Anleitung: Google-Konto mit HABIBI JARVIS verbinden (Gmail, Termine eintragen, YouTube)

Dauer: ca. 10 Minuten · kostenlos · nur einmal nötig.
Du legst ein **eigenes kleines Google-Projekt** an. Damit darf **nur deine** Jarvis-App auf **dein** Konto zugreifen – kein fremder Dienst dazwischen.
Jarvis sieht dabei nie dein Google-Passwort.

## Nur Termine ansehen? Der einfache Weg
Für den reinen Lesezugriff auf deinen Google Kalender brauchst du **keine Client-ID und keinen Client-Schlüssel**:
In Jarvis unter **Einstellungen → Konten** die „Privatadresse im iCal-Format“ einfügen. Google Kalender zeigt sie unter
**Einstellungen und Freigabe → Kalender integrieren** an. Behandle diese Adresse wie ein Passwort. Jarvis kann über diesen Weg Termine nur lesen.

Die folgenden Schritte sind nur nötig, wenn du zusätzlich Gmail verbinden oder Termine nach deiner Bestätigung in Google Kalender eintragen möchtest.

> Die Bezeichnungen in der Google-Cloud-Konsole ändern sich gelegentlich. Wenn ein Menüpunkt anders heißt, nimm den mit der gleichen Bedeutung.

## 1. Projekt anlegen
1. Im Browser **https://console.cloud.google.com** öffnen und mit deinem Gmail-Konto anmelden.
2. Oben auf die Projektauswahl → **„Neues Projekt“** → Name: `Habibi Jarvis` → **Erstellen**. Danach das Projekt oben auswählen.
   (Es wird **keine** Kreditkarte benötigt.)

## 2. Gmail, Kalender und YouTube einschalten
1. Menü ☰ → **„APIs und Dienste“ → „Bibliothek“**.
2. **„Gmail API“** suchen → **Aktivieren**.
3. Zurück zur Bibliothek → **„Google Calendar API“** suchen → **Aktivieren**.
4. Zurück zur Bibliothek → **„YouTube Data API v3“** suchen → **Aktivieren** (für „Mein Kanal“ und Videos hochladen).

## 3. Zustimmungsbildschirm („OAuth-Zustimmung“ bzw. „Google Auth Platform“)
1. Menü ☰ → **„APIs und Dienste“ → „OAuth-Zustimmungsbildschirm“** (oder „Google Auth Platform“) → **Jetzt starten / Konfigurieren**.
2. App-Name: `Habibi Jarvis` · Support-E-Mail: deine Gmail-Adresse.
3. Zielgruppe / Nutzertyp: **Extern**.
4. Kontakt-E-Mail: deine Gmail-Adresse → Speichern.
5. Bei **„Zielgruppe“ → „Testnutzer“**: **deine eigene Gmail-Adresse hinzufügen**.

## 4. Zugangsdaten für Jarvis erstellen
1. **„Clients“** (bzw. „Anmeldedaten“ → „Anmeldedaten erstellen“ → „OAuth-Client-ID“).
2. Anwendungstyp: **„Desktop-App“** · Name: `Jarvis Laptop` → **Erstellen**.
3. Es erscheinen **Client-ID** (endet auf `.apps.googleusercontent.com`) und **Clientschlüssel**.
   → Beide gleich in Jarvis einfügen (nächster Schritt). **Nicht in Chats oder Mails kopieren.**

## 5. In Jarvis eintragen und anmelden
1. Jarvis → ⚙ **Einstellungen → Allgemein → „Google-Konto (Gmail & Termine eintragen)“**.
2. **Client-ID** und **Client-Schlüssel** einfügen → **Speichern**.
3. **„Mit Google anmelden“** → dein Browser öffnet sich → Konto wählen.
4. Hinweis **„Google hat diese App nicht überprüft“** ist normal (es ist deine eigene App):
   **„Erweitert“** bzw. **„Weiter“** klicken.
5. Die Rechte (Mails lesen · Entwürfe/Senden · Kalendertermine · YouTube-Videos hochladen · YouTube-Konto ansehen) **erlauben** – bei Google evtl. jedes Häkchen einzeln setzen → „Anmeldung erfolgreich“ → Fenster schließen.
6. In Jarvis steht jetzt **„verbunden · deine@gmail.com“**, links erscheint **„POSTEINGANG“**.

## 6. Ausprobieren
- „Jarvis, habe ich neue Mails?“
- „Lies mir die Mail von sim.de vor.“
- „Antworte sim.de, dass ich die Rechnung prüfe.“ → Karte erscheint → **Senden** / **Als Entwurf speichern** / **Verwerfen**
- „Trag mir Zahnarzt am Donnerstag um 14 Uhr ein.“ → Karte → **In Google Kalender eintragen**

## YouTube (ab Jarvis 0.68)
- Kachel **„Mein Kanal“** oder „Jarvis, wie läuft mein YouTube?“ → Abonnenten, Aufrufe und deine letzten Videos.
- „Lade das Video auf YouTube hoch“ → Video wählen, Titel, Beschreibung, Sichtbarkeit, „für Kinder gemacht?“ (Pflichtangabe) →
  **Hochladen nur nach Klick und zweiter Bestätigung.** Voreingestellt ist **„privat“** – freischalten kannst du in YouTube Studio.
- Warst du schon **vor 0.68** mit Google verbunden, fehlen die YouTube-Rechte: einmal **„Trennen“** und neu **„Mit Google anmelden“**.
- Google erlaubt pro Projekt eine begrenzte Zahl Uploads pro Tag; Jarvis sagt Bescheid, wenn das Tageslimit erreicht ist.

## Gut zu wissen
- **Nichts passiert ohne deinen Klick.** Jarvis schlägt nur vor. Beim Senden fragt die App noch einmal nach. Mails werden nie gelöscht.
- **Testmodus:** Solange dein Projekt im Status „Test“ ist, kann Google die Anmeldung nach einiger Zeit (laut Google-Dokumentation
  bei Test-Apps nach 7 Tagen) ablaufen lassen. Jarvis meldet das dann („bitte neu anmelden“) – einfach erneut „Mit Google anmelden“.
  Wer das vermeiden will, kann im Zustimmungsbildschirm „App veröffentlichen“ wählen; für eine nur privat genutzte App ist das ohne Google-Prüfung
  möglich, es bleibt aber der Hinweis „nicht überprüft“ (bitte vorher die aktuellen Google-Regeln lesen).
- **Datenschutz:** Fragst du **online** nach Mails, gehen Absender, Betreff und Vorschau (bei „lies vor“ auch der Mailtext) an Gemini bzw. Groq.
  Im **OFFLINE**-Modus bleibt alles auf dem Laptop.
- **Zugriff beenden:** In Jarvis **„Trennen“** – das widerruft den Zugriff auch bei Google. Zusätzlich jederzeit unter
  **myaccount.google.com → Sicherheit → Drittanbieter-Apps** möglich.
- Der **iCal-Lesezugriff** (Kalender nur lesen) funktioniert unabhängig davon weiter.
