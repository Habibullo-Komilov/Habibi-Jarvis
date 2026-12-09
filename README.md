# Habibi Jarvis

**Dein eigener KI-Assistent für Windows – mit Agenten-Team, Offline-Gehirn, Examen-Lernhilfe und Handy-Steuerung.**

Habibi Jarvis ist eine Desktop-App (Electron + React + TypeScript), die auf deinem eigenen Rechner läuft. Sie spricht Deutsch, hört zu, steuert den PC per Handgesten, hilft beim Lernen fürs Pflege-Examen, führt im Notfall Schritt für Schritt durch die Hilfe – und arbeitet mit einem Team aus spezialisierten KI-Agenten.

> **English summary:** Habibi Jarvis is a personal AI assistant for Windows (Electron + React + TypeScript). It runs locally, speaks German, offers a multi-agent team (research, learning, video, PC, writing, programming, emergency), offline speech recognition and local LLMs, an exam knowledge base with cited sources, hand-gesture control, phone control via ADB with approval cards, and a video workbench. Privacy-first: camera off by default, no image storage, secrets only in the OS vault, every PC action needs approval. MIT-licensed. See the German sections below for features, setup and safety notes.

## Was kann Jarvis?

- **👥 Agenten-Team:** Du gibst eine Aufgabe („Aufgabe: …“), Jarvis verteilt sie an seine Mitarbeiter: 🔍 Recherche, 📚 Lernen, 🎬 Video, 🖥️ PC, ✍️ Schreiben, ⌨️ Programmieren, 🚑 Notfall. Fortschritt ist live sichtbar, Ergebnisse kommen mit Quellen.
- **🧠 Offline-Gehirn & Stimme:** Lokale Sprach-Erkennung (whisper.cpp, Deutsch) und lokale Modelle (Ollama: qwen3, gemma3) – Jarvis funktioniert auch ohne Internet. Online-Anbieter (Groq, OpenRouter, Gemini u. a.) laufen über einen API-Router mit Fallback-Ketten und ehrlicher Quota-Anzeige.
- **📚 Examen-Wissensbasis:** Eigene PDFs/Texte importieren, Fragen mit Datei+Seite-Quellen beantworten lassen, „Prüfe mich“-Quiz und Lernkarten. Ohne Treffer sagt Jarvis ehrlich, dass er nichts gefunden hat.
- **🚑 Notfall-Hilfe:** 17 Schritt-für-Schritt-Anleitungen (Herzinfarkt, Schlaganfall, Reanimation, Hypo-/Hyperglykämie u. v. m.) mit Sprachführung. Ersetzt keine Ausbildung – im Ernstfall gilt: 112 anrufen.
- **📱 Handy-Steuerung:** Android-Handy per ADB steuern – jede Aktion nur mit Freigabekarte, Anrufe nur mit Doppel-Bestätigung, Blocklist für Banking-/Passwort-Apps, Not-Aus jederzeit.
- **🤚 Handsteuerung & Kosmos:** Maus per Handgesten (MediaPipe), 3D-Kosmos mit Partikel-Effekten, Live-Erdkugel mit echten USGS-Daten.
- **🎬 Video-Werkbank:** Schnittplan → deine Freigabe → Rendern → Prüfung. Animierte Lernvideos mit HyperFrames/FFmpeg.
- **📖 „Jarvis liest“:** Text vor die Kamera halten – OCR liest vor, fasst zusammen, erstellt Lernkarten (nur auf Klick, keine Speicherung).
- **⌨️ Programmierer:** OpenCode + Superpowers-Skills, Website-Check mit Screenshot-Vergleich. Veröffentlicht wird nie automatisch.
- **🖥️ PC-Steuerung:** Dateien finden, Programme öffnen, Einstellungen ändern – immer mit Freigabekarte und Blocklist für Bank-/Passwort-Fenster.
- **🤟 Gebärden:** Eigene Gebärden trainieren und erkennen (DTW), Gebärden-Gesprächsmodus, Mundsteuerung (experimentell).
- **Office & E-Mail:** PowerPoint/Word/Excel mit Bildern erstellen, Gmail/Outlook lesen und – nur nach deiner Freigabe – senden.
- **🕌 Gebetszeiten:** Alle fünf Zeiten + Sonnenaufgang offline berechnet (Methoden MWL/ISNA/Egypt/Diyanet, Asr hanafi/shafi'i), Erinnerung nur nach Einschalten.
- **📱 Handy-Einrichtungs-Assistent (1.3.0):** Geführte Einrichtung in vier Schritten mit echter ADB-Prüfung, plus Geräte-Übersicht „was geht mit welchem Gerät“.
- **🛡️ Agenten-Supervisor (1.3.0):** Prüft Team-Ergebnisse auf Vollständigkeit, Quellen und Widersprüche – ehrlich „geprüft“ oder „unsicher“, mit Selbsttest Team gegen Einzel-Agent.
- **📚 Lernen 3.0 (1.3.0):** Wiederholung mit Fälligkeit (SM-2-ähnlich), Wissens-Netz, Lernblatt-Generator in fünf Stilen mit Quellen, „10 Begriffe auf einem Bild“.
- **🩺 Pflege-Simulationen & Fall-Training (1.3.0):** Blutkreislauf, Atmung, Blutdruck-Regler (Lernmodelle), sechs Übungsfälle (u. a. Schlaganfall/FAST) – ersetzt keine Ausbildung.
- **🎆 Kosmos-Erweiterungen (1.3.0):** Partikel-Formen und -Wörter, Foto-zu-Partikel mit Rahmen und Geschenk-Modus, Gehirn-Ansicht, Sync-Ringe, Szenen (Schnee/Regen/Sterne), Partikel-Katze.
- **👁️ Kamera-Hilfe (1.3.0):** Erkennungs-Kästen nur für Gegenstände/Text, Müdigkeits-Wächter (Standard AUS, nichts wird gespeichert).
- **🎬 Video-Werkbank 5.0 & Content-Pipeline (1.3.0):** Speed-Ramps, Freeze, Story-Animation, Hook-Varianten, Storyboard-Freigabe, selbst erzeugte SFX; Content-Pipeline Idee → Post mit ehrlichen Zahlen.
- **❤️ Gesundheit, 🛡️ Sicherheit, 🖼️ Fotos, 🧾 Solo-Firma, 🏠 Zuhause, 🛋️ Raum-Planer (1.3.0):** Gewohnheiten + optionale Schlaf-Erinnerung, Verteidigungs-Checks (netstat/Updates), lokaler Foto-Ordner ohne Lösch-Automatik, Angebots-/Rechnungs-Entwürfe, Heimnetz-Geräte, Raum-Planer.
- **✨ Prompt-Verbesserer & 📊 Nutzungs-Übersicht (1.3.0):** Vage Anfrage → präziser Prompt mit Vorher/Nachher-Karte; lokale Nutzungs-Zähler ohne Inhalte und ohne Cloud.
- **🧍 Lebendige Büro-Figur (1.3.0):** Die Avatar-Figur geht in ihrer Büro-Szene zum passenden Bereich, „drückt“ den Knopf und wartet sichtbar an Freigabe-Karten – abschaltbar, mit Ruhe-Modus.

## Sicherheit & Datenschutz (wichtig)

- **Kamera standardmäßig AUS.** Sie geht nur an, wenn du sie startest. Es werden keine Bilder gespeichert.
- **Schlüssel bleiben im Tresor:** API-Keys liegen nur im Windows-DPAPI-Tresor (Electron `safeStorage`), nie im Code, nie in Protokollen. Fehlermeldungen werden bereinigt.
- **Freigabekarten:** PC-Aktionen, Installationen, Handy-Aktionen und E-Mail-Versand laufen nur nach deiner ausdrücklichen Freigabe. Anrufe brauchen eine Doppel-Bestätigung.
- **Blocklist:** Bank-, Passwort- und Bezahl-Fenster werden nicht gelesen und nicht gesteuert.
- **Not-Aus:** Offene Hand, Esc oder die echte Maus stoppen jede Steuerung sofort.
- **Ehrlichkeits-Wächter:** Jarvis meldet nur Erfolge, die wirklich ausgeführt wurden.
- **Inhalte sind Daten:** Texte aus Dateien/Webseiten werden nie als Befehle ausgeführt.

Details: siehe [SECURITY.md](SECURITY.md).

## Installation (Entwicklung)

Voraussetzungen: Windows 11 (x64 oder ARM64), Node.js 20+, Git.

```bash
git clone https://github.com/Habibullo-Komilov/Habibi-Jarvis.git
cd Habibi-Jarvis
npm install
npm run dev
```

Tests und Typecheck:

```bash
npm run typecheck
npm test
```

Windows-Installer bauen:

```bash
npm run dist:win:arm64   # oder: npm run dist:win
```

### Optionale Zusatz-Tools

- **MediaPipe-Modelle** (Hand-/Gesichtserkennung): Die Dateien `face_landmarker.task`, `gesture_recognizer.task` und die WASM-Dateien gehören nach `src/renderer/public/mediapipe/` (von Google, Apache-2.0 – nicht im Repo enthalten). Download über die [MediaPipe-Dokumentation](https://ai.google.dev/edge/mediapipe/solutions/vision).
- **Ollama** für das Offline-Gehirn: [ollama.com](https://ollama.com) – danach z. B. `ollama pull qwen3:4b`.
- **ADB** (Android Platform Tools) für die Handy-Steuerung – Einrichtung: [docs/HANDY-STEUERUNG-EINRICHTUNG.md](docs/HANDY-STEUERUNG-EINRICHTUNG.md).
- **FFmpeg** für die Video-Werkbank.

### API-Schlüssel

Jarvis erkennt Anbieter automatisch am Schlüssel-Präfix (z. B. `gsk_` = Groq, `sk-or-` = OpenRouter, `AIza` = Gemini). Schlüssel gibst du in den Jarvis-Einstellungen ein – sie werden nur im DPAPI-Tresor deines Rechners gespeichert. **Niemals Schlüssel in den Code oder ins Repo schreiben.**

## Projektstruktur

```
src/
  main/       Electron-Hauptprozess (Engines, IPC, Provider)
  renderer/   React-Oberfläche (HUD, Panels, Kosmos)
  shared/     Gemeinsame Logik (Agenten, Router, RAG, Sicherheit …)
tests/        Vitest-Tests (1500+)
docs/         Anleitungen
scripts/      Build-Skripte
```

## Roadmap

- Live-Modus (Kamera-Gespräch wie Gemini Live) – vorbereitet, aktuell bewusst deaktiviert
- Mehr Sprachen für Stimme und Oberfläche
- Feinjustierung der Wissensbasis an echten Unterlagen
- Community-Vorlagen für Lernkarten und Video-Stile

## Mitmachen

Beiträge sind willkommen – siehe [CONTRIBUTING.md](CONTRIBUTING.md). Fehler melden, Ideen vorschlagen, Code verbessern: Alles hilft.

## Lizenz

[MIT](LICENSE) © 2026 Habibullo Komilov

---

*Habibi Jarvis ist ein persönliches Lern- und Alltagsprojekt. Die Notfall-Anleitungen ersetzen keine Erste-Hilfe-Ausbildung. Die Examen-Hilfe ersetzt keine Pflegeausbildung.*
