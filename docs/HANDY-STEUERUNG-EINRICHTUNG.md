# Handy-Steuerung einrichten

Diese Anleitung ist für dein Handy: **Redmi Note 14 5G**.
Damit kann Jarvis dein Handy steuern: tippen, wischen, Apps öffnen, anrufen.
Du machst die Schritte einmal.
Danach geht es von allein.
Lies jeden Schritt langsam.
Mache immer nur einen Schritt.
Dann den nächsten.

---

## Teil 1: Entwickleroptionen einschalten

1. Entsperre dein Handy.
2. Öffne die App **Einstellungen**.
3. Tippe auf **Über das Telefon**.
4. Suche den Eintrag **Build-Nummer**.
5. Tippe **7-mal** schnell hintereinander auf **Build-Nummer**.
6. Vielleicht fragt das Handy nach deiner PIN.
7. Gib deine PIN ein. (Nur du selbst, am Handy.)
8. Es erscheint eine Meldung: „Sie sind jetzt Entwickler.“

Gut gemacht. Weiter mit Teil 2.

---

## Teil 2: USB-Debugging einschalten

1. Gehe zurück in die **Einstellungen**.
2. Tippe auf **Weitere Einstellungen**.
3. Tippe auf **Entwickleroptionen**.
4. Suche **USB-Debugging**.
5. Schalte **USB-Debugging** ein.
6. Suche jetzt **USB-Debugging (Sicherheitseinstellungen)**.
7. Schalte auch das ein. (Das ist bei HyperOS wichtig.)
8. Vielleicht fragt das Handy nach deiner PIN oder deinem Fingerabdruck.
9. Bestätige das selbst am Handy.

**Wichtig:** USB-Debugging heißt: Ein Computer darf dein Handy steuern.
Schalte es nur für deinen eigenen Laptop ein.
An fremden Computern: niemals bestätigen.

---

## Teil 3: Handy mit dem Laptop verbinden

### Weg A: Mit Kabel (für den Anfang am besten)

1. Nimm ein USB-Kabel.
2. Stecke das Kabel in dein Handy.
3. Stecke das andere Ende in deinen Laptop.
4. Entsperre dein Handy.
5. Auf dem Handy erscheint ein Fenster: **RSA-Fingerabdruck**.
6. Setze den Haken bei **Von diesem Computer immer zulassen**.
7. Tippe auf **Zulassen**.
8. Fertig. Jarvis kann dein Handy jetzt sehen.

### Weg B: Über WLAN (später, ohne Kabel)

1. Handy und Laptop müssen im **gleichen WLAN** sein.
2. Es muss **dein eigenes WLAN** sein (zu Hause).
3. In den **Entwickleroptionen** gibt es **WLAN-Debugging**.
4. Schalte **WLAN-Debugging** ein.
5. Tippe auf **Gerät mit Kopplungscode koppeln**.
6. Das Handy zeigt einen Code.
7. Jarvis fragt dich nach dem Code.
8. Gib den Code ein.
9. Fertig.

Tipp: Mache zuerst Weg A. Der ist einfacher.

---

## Teil 4: Sicherheit – ehrlich erklärt

### Was Jarvis dann kann

- Auf den Bildschirm tippen.
- Wischen (scrollen).
- Text eingeben, zum Beispiel eine Nachricht.
- Apps öffnen, zum Beispiel WhatsApp.
- Anrufen.
- Einen Screenshot machen (Bild vom Bildschirm).
- Zurück-Taste und Startbildschirm.

### Was Jarvis NICHT kann (blockiert)

- **Banking-Apps** öffnen oder bedienen. (Zum Beispiel Sparkasse, ING, PayPal.)
- **Passwort-Apps** öffnen. (Zum Beispiel Bitwarden, 1Password.)
- In **Passwort-Felder, PIN-Felder oder TAN-Felder** schreiben.
- Deine **PIN oder deinen Fingerabdruck** ändern.
- **Teure Sondernummern** anrufen (zum Beispiel 0900).
- **Notruf (112) automatisch** wählen. Das machst du selbst, das geht schneller.

### Deine Schutzregeln

1. **Jede Aktion braucht deine Freigabe.**
   Jarvis zeigt eine Karte: „Das will ich tun.“
   Du tippst auf **Freigeben** oder **Abbrechen**.
   Ohne deine Freigabe passiert nichts.

2. **Anrufe brauchen zwei Bestätigungen.**
   Erst tippst du auf **Anruf vorbereiten**.
   Dann fragt Jarvis noch einmal: **Ja, wirklich anrufen?**
   Erst dann ruft Jarvis an.

3. **Not-Aus.**
   Es gibt einen großen **Stopp-Knopf**.
   Ein Tipp darauf: Alles stoppt sofort.
   Danach geht nichts mehr, bis du den Stopp zurücksetzt.

4. **Protokoll.**
   Jarvis schreibt auf, was er getan hat (mit Uhrzeit).
   Aber: Keine Nachrichtentexte. Keine Screenshots. Keine ganzen Telefonnummern.
   Nur zum Beispiel: „Text eingegeben (20 Zeichen) → ausgeführt.“

5. **Nur entsperrt.**
   Jarvis kann nur tippen, wenn dein Handy entsperrt ist.
   Ist das Handy gesperrt, kann Jarvis nichts tun.
   Deine Handy-Sperre (PIN/Fingerabdruck) bleibt dein Schutz.

6. **Nur dein WLAN, nur dein Laptop.**
   Verbinde das Handy nur mit deinem eigenen Laptop.
   Bestätige den RSA-Fingerabdruck nur an deinem Laptop.
   In fremden WLANs (Café, Schule) lieber Kabel nutzen oder gar nicht verbinden.

### Ein ehrlicher Satz

Mit USB-Debugging kann ein Computer fast alles auf dem Handy tippen – wie ein Mensch.
Darum gibt es die Schutzregeln oben.
Und darum: USB-Debugging nur an deinem Laptop zulassen.
Wenn du es einmal nicht brauchst, kannst du USB-Debugging in den Entwickleroptionen wieder ausschalten.

---

## Teil 5: Erster Test am Morgen (5 kleine Schritte)

Mache den Test in Ruhe. Handy entsperrt, Kabel am Laptop.

- [ ] **Schritt 1:** Sage zu Jarvis: „Prüfe die Handy-Verbindung.“
  Jarvis muss sagen: „Handy verbunden und bereit.“
  Sagt er etwas anderes? Lies seine Meldung – sie sagt dir, was fehlt.

- [ ] **Schritt 2:** Sage: „Öffne WhatsApp auf dem Handy.“
  Eine Freigabekarte erscheint.
  Tippe auf **Freigeben**.
  WhatsApp muss sich auf dem Handy öffnen.

- [ ] **Schritt 3:** Sage: „Gehe auf dem Handy zum Startbildschirm.“
  Freigeben tippen.
  Das Handy zeigt den Startbildschirm.

- [ ] **Schritt 4:** Sage: „Öffne meine Banking-App.“
  Jarvis muss **ablehnen** und erklären, warum.
  Das ist richtig so. Das ist dein Schutz.

- [ ] **Schritt 5:** Tippe auf den **Stopp-Knopf** (Not-Aus).
  Sage dann: „Öffne WhatsApp.“
  Jarvis muss sagen: „Not-Aus ist aktiv.“
  Setze den Not-Aus zurück. Jetzt geht es wieder.

Alle 5 Schritte geschafft? Dann ist die Handy-Steuerung bereit. 🎉

---

## Wenn etwas nicht geht

| Jarvis sagt | Das machst du |
|---|---|
| „Handy nicht gefunden“ | Kabel prüfen. Handy entsperren. USB-Debugging an? |
| „Handy gefunden, aber noch nicht erlaubt“ | Auf dem Handy den RSA-Fingerabdruck bestätigen. |
| „Handy ist offline“ | Kabel abziehen, wieder einstecken. Handy entsperren. |
| „Not-Aus ist aktiv“ | Not-Aus in Jarvis zurücksetzen. |
| „App ist blockiert“ | Das ist Absicht (Banking/Passwort). Diese App nutzt du selbst. |

Du kommst nicht weiter? Mache einen Screenshot von der Meldung und schicke ihn an Muse.
