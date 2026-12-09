# GitHub-Projekte vom Inhaber (04.12.2026) – was taugt für Jarvis?

Gelesen wurden nur die Beschreibungen (README) auf GitHub – nichts heruntergeladen, nichts ausgeführt.
Grundsatz (Regel des Inhabers + Sicherheit): **Ideen übernehmen, in eigenem Code nachbauen** – fremde Agenten-Programme nicht
installieren (brauchen meist Docker/Server, viel RAM, ARM64 unklar, teils Vollzugriff auf PC und Konten).

| Projekt | Was es ist | Lizenz | Läuft als | Für Jarvis |
|---|---|---|---|---|
| openclaw | Persönlicher KI-Assistent, erreichbar über Chat-Apps | MIT | Node, Windows-Installer | **Idee: Jarvis per Telegram/WhatsApp vom Handy** (Handy ↔ Laptop) |
| hermes-agent (Nous) | Agent mit Gedächtnis, Fähigkeiten, Zeitplänen, Messenger-Brücke | MIT | Python + Node | **Ideen: Langzeit-Gedächtnis, gelernte Fähigkeiten, Zeitpläne** |
| firecrawl | Webseiten sauber als Text lesen, durchsuchen | AGPL-3.0 | Rust/Docker oder Cloud | **Idee: Webseiten sauber lesen & zusammenfassen** (eigener Code, keine Cloud) |
| n8n | Automationen („wenn X, dann Y“) mit 1.500 Anbindungen | Sustainable Use (nicht frei) | Docker-Server | Idee: **Routinen/Automationen** in Jarvis – nicht installieren |
| AutoGPT | Plattform für KI-„Experten“ | teils Polyform Shield | Docker | nur Idee (mehrstufige Aufgaben mit Freigabe) |
| SuperAGI | Agenten-Baukasten mit Oberfläche | MIT | Docker | nur Idee |
| AgentGPT | Agenten im Browser | GPL-3.0 | Docker | **archiviert (seit 28.01.2026, keine Updates)** – nein |
| screenpipe | Zeichnet Bildschirm + Ton dauerhaft auf, durchsuchbar | eigene Lizenz (privat erlaubt) | Desktop-App | Idee für **Bildschirm-Hilfe auf Befehl** – dauerndes Mitschneiden nein (Datenschutz) |
| prompts.chat | Große Sammlung guter Anweisungen („Prompts“) | MIT, Daten CC0 | Website/Docker | **Idee: Rollen für Jarvis** (Übersetzer, Lehrer, Schreib-Profi …) – Texte frei nutzbar |
| awesome-chatgpt-zh | Chinesische Linksammlung zu KI | MIT | nur Text | kaum Nutzen |
| superpowers | Arbeitsweise für Programmier-KIs (planen, testen) | MIT | Plugin für Claude Code u. a. | für Jarvis selbst nicht – höchstens für den Umbau |
| ponytail | „Weniger Code“-Regeln für Programmier-KIs | MIT | Plugin | für Jarvis selbst nicht |
| rea | Werkzeuge zum Zerlegen von Programmen (Reverse Engineering) | MIT | Node/MCP | nein – nicht nötig, sicherheitlich heikel |
| casdoor | Anmelde-/Login-Server für Firmen | Apache-2.0 | Go/Docker | nein – Jarvis hat nur einen Benutzer |

## Vorschlag: Reihenfolge (eigener Code, 0 €)
1. ~~Telegram~~ (geht beim Inhaber nicht) → **erledigt in 0.56: eigene Handy-App + Handy-Brücke im Heim-WLAN** (Idee openclaw/hermes); Freigaben bleiben auf dem Laptop.
2. **Gedächtnis + Routinen** (Idee hermes/n8n) – „Merk dir …“, „Jeden Morgen um 7 …“.
3. **Webseiten sauber lesen** (Idee firecrawl) – „Fass mir diese Seite zusammen“.
4. **Rollen aus prompts.chat** (CC0-Texte) – „Sei mein Dolmetscher / Lehrer / Bewerbungs-Coach“.
5. **Bildschirm-Hilfe auf Befehl** (Idee screenpipe, aber nur auf Knopfdruck, nichts dauerhaft aufnehmen).

## Nachtrag: zweite Liste (über 60 Links, 04.12. spät)
Nur nach Namen und bekanntem Inhalt eingeordnet (nicht einzeln geprüft). Nichts davon wurde installiert.
- **Schon in Jarvis / gleiche Technik:** Leaflet (Karte), Electron, TypeScript, Ant Design / Material-UI (Oberflächen-Bausteine).
- **Gute Ideen für später:** Playwright/Puppeteer/chrome-devtools-mcp (Webseiten bedienen → „Chrome-Suche“), rclone (Dateien in die Cloud/auf Speicherkarte übertragen → Speicher-Wunsch), mkcert (sichere Verbindung im Heimnetz), linux-command / llm-course (Lern-Wissen), VoiceStudio (Stimmen – erst prüfen), dawarich (eigener Standort-Verlauf – nur lokal, Datenschutz).
- **Nur mit großer Vorsicht:** Gesichtserkennung (face_recognition, deepface, face-api.js, openface, facenet) – Gesichter anderer Menschen zu erkennen ist rechtlich heikel (DSGVO); höchstens „ist der Inhaber vor der Kamera?“, nie heimlich.
- **Zu groß/kein Nutzen für Jarvis:** Programmiersprachen und Werkzeuge (rust, go, guava, protobuf, redisson, lo, gon), Spiele/Mods (GTA-FusionFix, games, baritone), Android-Teile (GmsCore, SlidingUpPanel, FBI-NH), Bildgenerierung (InvokeAI – braucht starke Grafikkarte), Sammlungen (90DaysOfDevOps, You-Dont-Know-JS, funNLP).
- **Nicht verwenden:** „geleakte“ System-Anweisungen und Umgehungs-Anleitungen (system_prompts_leaks, CL4R1T4S), FBI-tools, Waffen-Statistik (nics-firearm…), google-maps-scraper (verstößt gegen Google-Regeln).
