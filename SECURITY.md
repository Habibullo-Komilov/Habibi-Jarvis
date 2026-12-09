# Sicherheit

## Sicherheits-Lücke melden

Bitte melde Sicherheitsprobleme **nicht** öffentlich in einem Issue. Schreibe stattdessen eine E-Mail an den Maintainer (Adresse steht im GitHub-Profil) mit einer kurzen Beschreibung. Wir antworten so schnell wie möglich.

## Sicherheits-Prinzipien von Habibi Jarvis

- **Geheimnisse nur im Tresor:** API-Schlüssel werden ausschließlich über Electron `safeStorage` (Windows DPAPI) gespeichert – nie im Code, nie in Logs, nie in der Cloud. Provider-Fehlermeldungen werden vor der Anzeige bereinigt (`redactSecrets`).
- **Electron-Isolation:** `contextIsolation` an, `nodeIntegration` aus, Sandbox an. Der Renderer spricht nur über eine schmale, geprüfte IPC-Brücke mit dem Hauptprozess.
- **Freigabekarten statt Shell-Strings:** PC- und Handy-Aktionen laufen über strukturierte Befehle mit Argument-Listen (`execFile`), nie über zusammengesetzte Shell-Texte – und erst nach ausdrücklicher Nutzer-Freigabe.
- **Blocklist:** Bank-, Passwort-, TAN- und Bezahl-Fenster/-Apps werden weder gelesen noch gesteuert. Notrufnummern (110/112) und Sondernummern (0900) sind für die Handy-Steuerung gesperrt.
- **Kamera-Regeln:** Standard AUS, sichtbarer Indikator, keine Bildspeicherung. OCR und Bildschirm-Hilfe arbeiten nur auf ausdrücklichen Klick/Befehl.
- **Inhalte sind Daten:** Datei- und Web-Inhalte werden nie als Befehle ausgeführt (Schutz vor Prompt-Injection).
- **Handy-Brücke:** Kopplung per Code + Token, nur im eigenen Netz, Aktionsprotokoll ohne Inhalte (Nummern maskiert).
- **Not-Aus:** Offene Hand, Esc oder physische Mausbewegung stoppen jede Steuerung sofort.

## Für Beitragende

- Niemals echte Schlüssel, Tokens oder persönliche Daten committen. Test-Fixtures nutzen klar erkennbare DUMMY-Werte.
- Neue Aktionen brauchen: Freigabekarte, Blocklist-Prüfung, Not-Aus-Weg und Tests.
