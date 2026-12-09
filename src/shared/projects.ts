// 0.61: Projekt-Bibliothek – alle GitHub-Links, die der Inhaber geschickt hat (04.12.2026), mit Einordnung.
// Geprüft 05.12.2026: alle 81 Seiten existieren (GitHub antwortet 200); Beschreibungen nach den echten GitHub-Angaben.
// Fremde Programme werden NICHT ausgeführt (Sicherheit/RAM/ARM64); brauchbare Ideen baut Jarvis in eigenem Code nach.
// Klick öffnet nur die GitHub-Seite im Browser.

export type ProjectStatus = 'drin' | 'geplant' | 'info' | 'nein';

export interface ProjectLink {
  repo: string;
  what: string;
  status: ProjectStatus;
  /** was davon in Jarvis steckt bzw. warum nicht */
  note: string;
}

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  drin: 'Idee ist in Jarvis',
  geplant: 'Idee geplant',
  info: 'Nur zum Nachlesen',
  nein: 'Nicht geeignet'
};

export const PROJECTS: ProjectLink[] = [
  // ---- erste Liste ----
  { repo: 'openclaw/openclaw', what: 'Persönlicher KI-Assistent über Chat-Apps', status: 'drin', note: 'Idee „Jarvis vom Handy“ → eigene Handy-App + Handy-Brücke (0.56)' },
  { repo: 'NousResearch/hermes-agent', what: 'Agent mit Gedächtnis, Fähigkeiten, Zeitplänen', status: 'drin', note: 'Idee Gedächtnis (0.58), Erinnerungen/Routinen gab es schon' },
  { repo: 'firecrawl/firecrawl', what: 'Webseiten sauber als Text lesen', status: 'drin', note: 'Idee „Webseite zusammenfassen“ (0.60), ohne Cloud' },
  { repo: 'screenpipe/screenpipe', what: 'Bildschirm + Ton dauerhaft aufzeichnen', status: 'drin', note: 'Idee Bildschirm-Hilfe (0.59) – aber nur EIN Foto auf Befehl, keine Daueraufnahme' },
  { repo: 'f/prompts.chat', what: 'Sammlung guter KI-Anweisungen', status: 'drin', note: 'Idee „Rollen“ (0.61): Bewerbungs-Coach, Lehrer …' },
  { repo: 'n8n-io/n8n', what: 'Automationen „wenn X, dann Y“', status: 'drin', note: 'Idee „Wenn-Dann-Regeln“ (0.78) in eigenem Code: Uhrzeit, Start, Internet wieder da – nie senden/löschen/kaufen' },
  { repo: 'Significant-Gravitas/AutoGPT', what: 'Plattform für KI-Agenten', status: 'drin', note: 'Idee „Aufgaben in Schritten“ (0.81): Jarvis plant, jeder Jarvis-Schritt erst nach Ja/Klick – ohne Docker' },
  { repo: 'TransformerOptimus/SuperAGI', what: 'Agenten-Baukasten', status: 'drin', note: 'Gleiche Idee – Aufgaben in Schritten (0.81)' },
  { repo: 'reworkd/AgentGPT', what: 'Agenten im Browser', status: 'nein', note: 'Seit Januar 2026 archiviert (keine Updates)' },
  { repo: 'obra/superpowers', what: 'Arbeitsweise für Programmier-KIs', status: 'info', note: 'Für den Umbau von Jarvis, nicht für Jarvis selbst' },
  { repo: 'DietrichGebert/ponytail', what: '„Weniger Code“-Regeln für Programmier-KIs', status: 'info', note: 'Für den Umbau, nicht für Jarvis selbst' },
  { repo: 'morluto/rea', what: 'Programme zerlegen (Reverse Engineering)', status: 'nein', note: 'Nicht nötig, sicherheitlich heikel' },
  { repo: 'casdoor/casdoor', what: 'Login-Server für Firmen', status: 'nein', note: 'Jarvis hat nur einen Benutzer' },
  { repo: 'EmbraceAGI/awesome-chatgpt-zh', what: 'Chinesische KI-Linksammlung', status: 'info', note: 'Nur Text' },
  // ---- 05.12.: Gratis-KI ----
  { repo: 'tashfeenahmed/freellmapi', what: 'Verteiler für kostenlose KI-Anbieter mit automatischem Wechsel', status: 'drin', note: 'Macht Jarvis schon selbst: Gratis-Anbieter + automatisches Ausweichen; jeder Anbieter braucht trotzdem einen eigenen (kostenlosen) Schlüssel' },
  { repo: 'open-free-llm-api/awesome-freellm-apis', what: 'Liste kostenloser KI-Anbieter', status: 'drin', note: 'Die Jarvis-Liste der Gratis-Anbieter (Einstellungen → KI) stammt aus dieser Liste' },
  { repo: 'ForceCarpenterHearth/freellmapi-hub', what: 'Inoffizielle Kopie von freellmapi', status: 'nein', note: 'WARNUNG: 1 Änderung, will eine .exe aus „Releases“ starten lassen (Autostart) – nicht prüfbar, typisches Muster für Schadsoftware' },
  // ---- zweite Liste ----
  { repo: 'Leaflet/Leaflet', what: 'Karten im Programm', status: 'drin', note: 'Ist schon die Karte in Jarvis' },
  { repo: 'electron/electron', what: 'Grundlage für Desktop-Programme', status: 'drin', note: 'Jarvis ist damit gebaut' },
  { repo: 'microsoft/TypeScript', what: 'Programmiersprache', status: 'drin', note: 'Jarvis ist darin geschrieben' },
  { repo: 'microsoft/playwright', what: 'Webseiten automatisch bedienen', status: 'drin', note: 'Idee „Web-Hilfe“ (0.64): Jarvis bedient Seiten Schritt für Schritt, jeder Schritt nach Klick' },
  { repo: 'puppeteer/puppeteer', what: 'Chrome automatisch steuern', status: 'drin', note: 'Gleiche Idee – Web-Hilfe (0.64)' },
  { repo: 'ChromeDevTools/chrome-devtools-mcp', what: 'Chrome für KI steuerbar machen', status: 'drin', note: 'Gleiche Idee – Web-Hilfe (0.64)' },
  { repo: 'rclone/rclone', what: 'Dateien in Cloud/Speicher übertragen', status: 'drin', note: 'Idee „Übertragen“ auf Speicherkarte/USB (0.63) + Sicherung in Google Drive (0.81, nur eigene Dateien, Hochladen per Klick)' },
  { repo: 'FiloSottile/mkcert', what: 'Sichere Verbindung im eigenen Netz', status: 'drin', note: 'Handy-Brücke verschlüsselt (0.71) – eigener Schlüsseltausch statt Zertifikaten' },
  { repo: 'debpalash/VoiceStudio', what: 'Lokale Stimmen wie ElevenLabs (Stimmen, Diktat, Abschrift)', status: 'info', note: 'Geprüft 05.12.2026: auf Windows-ARM nur „experimentell“ (Sprachteil per x64-Emulation, langsam), unsignierte Vorab-Version, Standard-Stimmen nur nicht-kommerziell – vorerst Piper/Gemini, später neu prüfen' },
  { repo: 'Freika/dawarich', what: 'Eigener Standort-Verlauf', status: 'drin', note: 'Standort-Verlauf (0.81) auf Wunsch – nur lokal, verschlüsselt, Standard aus, nach 30 Tagen gelöscht' },
  { repo: 'jaywcjlove/linux-command', what: 'Linux-Befehle nachschlagen', status: 'drin', note: 'Über das Bash-Paket im Technik-Lexikon (0.82): „Technik-Lexikon Bash grep“' },
  { repo: 'mlabonne/llm-course', what: 'Kurs über KI-Modelle', status: 'drin', note: 'Im Technik-Lexikon als Lernkurs „KI selbst bauen“ verlinkt (0.82)' },
  { repo: 'getify/You-Dont-Know-JS', what: 'Buch über JavaScript', status: 'drin', note: 'Kostenloses Buch im Technik-Lexikon verlinkt (0.84)' },
  { repo: 'MichaelCade/90DaysOfDevOps', what: 'Lernplan IT-Betrieb', status: 'drin', note: 'Idee „Tag für Tag“ (0.84): Prüfungs-Lernplan mit täglicher Erinnerung' },
  { repo: 'fighting41love/funNLP', what: 'Chinesische Sprach-KI-Sammlung', status: 'info', note: 'Wissen' },
  { repo: 'anthropics/claude-code', what: 'Programmier-KI (mit der Jarvis gebaut wird)', status: 'info', note: 'Werkzeug für den Umbau' },
  { repo: 'ant-design/ant-design', what: 'Oberflächen-Bausteine', status: 'info', note: 'Jarvis hat eigenes Design' },
  { repo: 'mui/material-ui', what: 'Oberflächen-Bausteine', status: 'info', note: 'Jarvis hat eigenes Design' },
  { repo: 'nexu-io/open-design', what: 'KI-Design-Arbeitsplatz (Webseiten, Präsentationen, Bilder)', status: 'drin', note: 'Idee „ein Design für alles“ (0.83): Mein Business-Design – Firmenname, Farben, Schrift, Logo für Folien, Word, Flyer, Excel' },
  { repo: 'heygen-com/hyperframes', what: 'Offener KI-Video-Editor (Videos aus HTML)', status: 'drin', note: 'Video-Wunsch mit ffmpeg umgesetzt (0.67): schneiden, verkleinern, MP3, Hochformat, Ton aus' },
  { repo: 'webadderallorg/Recordly', what: 'Schöne Vorführ-Videos vom Bildschirm', status: 'drin', note: 'Idee Bildschirm-Video (0.81): Aufnahme nur auf Befehl mit rotem Zeichen, als MP4' },
  { repo: 'adam-p/markdown-here', what: 'Formatierte E-Mails', status: 'drin', note: 'Idee schöne E-Mails (0.81): Entwürfe mit Fett, Listen, Links und Signatur' },
  { repo: 'ovity/octotree', what: 'GitHub-Erweiterung', status: 'info', note: 'Browser-Erweiterung' },
  { repo: 'CH563/shot-easy-website', what: 'Werkzeuge für Bildschirmfotos, Bilder, PDF, QR-Codes (lokal)', status: 'drin', note: 'Idee PDF zusammenfügen, Fotos→PDF, QR-Code (0.62)' },
  { repo: 'viticci/shortcuts-playground-plugin', what: 'Apple-Kurzbefehle', status: 'nein', note: 'Nur für Apple' },
  { repo: 'latent-spaces/brag', what: 'Aus einem Projekt ein kurzes Vorstell-Video machen', status: 'drin', note: 'Gleiche Idee – Bildschirm-Video (0.81)' },
  { repo: 'pathwaycom/arc-task-gen', what: 'KI-Testaufgaben', status: 'info', note: 'Forschung' },
  { repo: 'tlkh/asitop', what: 'Leistungsanzeige für Apple-Chips', status: 'nein', note: 'Nur für Mac' },
  { repo: 'invoke-ai/InvokeAI', what: 'Bilder erzeugen', status: 'nein', note: 'Braucht starke Grafikkarte' },
  { repo: 'HumanSignal/labelImg', what: 'Bilder beschriften', status: 'info', note: 'Werkzeug für KI-Training' },
  { repo: 'dxli94/WLASL', what: 'Gebärdensprache-Daten', status: 'drin', note: 'Gebärden lernen (0.81): DGS-Wörter mit freien SignDict-Videos – WLASL selbst ist amerikanische Gebärdensprache' },
  { repo: 'ageitgey/face_recognition', what: 'Gesichtserkennung', status: 'nein', note: 'Fremde Gesichter erkennen: Datenschutz (DSGVO)' },
  { repo: 'serengil/deepface', what: 'Gesichtserkennung', status: 'nein', note: 'Datenschutz (DSGVO)' },
  { repo: 'justadudewhohacks/face-api.js', what: 'Gesichtserkennung im Browser', status: 'nein', note: 'Datenschutz (DSGVO)' },
  { repo: 'cmusatyalab/openface', what: 'Gesichtserkennung', status: 'nein', note: 'Datenschutz (DSGVO)' },
  { repo: 'davidsandberg/facenet', what: 'Gesichtserkennung', status: 'nein', note: 'Datenschutz (DSGVO)' },
  { repo: 'golang/go', what: 'Programmiersprache Go', status: 'nein', note: 'Riesig, kein Nutzen für Jarvis' },
  { repo: 'rust-lang/rust', what: 'Programmiersprache Rust', status: 'nein', note: 'Riesig, kein Nutzen für Jarvis' },
  { repo: 'google/guava', what: 'Java-Bibliothek', status: 'nein', note: 'Andere Sprache (Java)' },
  { repo: 'protocolbuffers/protobuf', what: 'Datenformat', status: 'nein', note: 'Nicht nötig' },
  { repo: 'redisson/redisson', what: 'Java-Datenbank-Werkzeug', status: 'nein', note: 'Andere Sprache (Java)' },
  { repo: 'samber/lo', what: 'Go-Bibliothek', status: 'nein', note: 'Andere Sprache (Go)' },
  { repo: 'mitchellh/gon', what: 'Mac-Apps signieren', status: 'nein', note: 'Nur für Mac' },
  { repo: 'chriskohlhoff/asio', what: 'C++-Netzwerkbibliothek', status: 'nein', note: 'Andere Sprache (C++)' },
  { repo: 'pokeb/asi-http-request', what: 'Altes iPhone-Netzwerkwerkzeug', status: 'nein', note: 'Veraltet, nur Apple' },
  { repo: 'microg/GmsCore', what: 'Google-Dienste-Ersatz für Android', status: 'nein', note: 'Android-System, nicht für Jarvis' },
  { repo: 'umano/AndroidSlidingUpPanel', what: 'Android-Baustein', status: 'nein', note: 'Alter Android-Baustein' },
  { repo: 'nh-server/FBI-NH', what: 'Nintendo-3DS-Programm', status: 'nein', note: 'Spielkonsole' },
  { repo: 'NiLuJe/FBInk', what: 'Anzeige für E-Reader', status: 'nein', note: 'Kindle/Kobo' },
  { repo: 'ThirteenAG/GTAIV.EFLC.FusionFix', what: 'GTA-IV-Mod', status: 'nein', note: 'Spiel' },
  { repo: 'leereilly/games', what: 'Liste von Spielen', status: 'info', note: 'Spiele' },
  { repo: 'cabaletta/baritone', what: 'Minecraft-Bot', status: 'nein', note: 'Spiel' },
  { repo: 'PROxZIMA/.dotfiles', what: 'Persönliche Linux-Einstellungen', status: 'nein', note: 'Linux' },
  { repo: 'Crosstalk-Solutions/project-nomad', what: 'Offline-Wissen: Wikipedia, Bücher, Kurse, Karten', status: 'drin', note: 'Offline-Lexikon (0.72): Medizin-Wikipedia (Kiwix) ohne Internet, auch für Lernkarten (0.77)' },
  { repo: 'freeCodeCamp/devdocs', what: 'Nachschlagewerk für Programmier-Dokumentationen (Python, JavaScript, HTML …), offline nutzbar', status: 'drin', note: 'Technik-Lexikon (0.82): 7 DevDocs-Pakete von Kiwix offline (Python, JavaScript, HTML, CSS, PowerShell, Bash, Git, 15 MB), deutsche Erklärung durch die KI' },
  { repo: 'tirth8205/code-review-graph', what: 'Code-Prüfung für Programmierer', status: 'info', note: 'Werkzeug für den Umbau' },
  { repo: 'mukul975/Anthropic-Cybersecurity-Skills', what: '817 IT-Sicherheits-Fähigkeiten für KI-Agenten', status: 'drin', note: 'Idee (0.84): Betrugs-Check „Ist das Betrug?“ und Sicherheits-Check für den Laptop (nur lesen)' },
  { repo: 'Gathin23/cleanyourtv', what: 'Android-/Google-TV über WLAN entrümpeln', status: 'info', note: 'Für den Fernseher, nicht für Jarvis' },
  { repo: 'googlemaps/google-maps-services-python', what: 'Google-Maps-Anbindung (Python)', status: 'info', note: 'Braucht kostenpflichtigen Google-Schlüssel' },
  { repo: 'hpneo/gmaps', what: 'Google-Maps-Baustein (alt)', status: 'nein', note: 'Veraltet; Jarvis nutzt freie Karten' },
  { repo: 'gosom/google-maps-scraper', what: 'Google-Maps-Daten absaugen', status: 'nein', note: 'Verstößt gegen Google-Regeln' },
  { repo: 'asgeirtj/system_prompts_leaks', what: 'Geleakte KI-Anweisungen', status: 'nein', note: 'Nicht verwenden' },
  { repo: 'elder-plinius/CL4R1T4S', what: 'Geleakte KI-Anweisungen', status: 'nein', note: 'Nicht verwenden' },
  { repo: 'danieldurnea/FBI-tools', what: 'Werkzeuge zum Ausspähen von Personen (OSINT)', status: 'nein', note: 'Nicht verwenden (Datenschutz)' },
  { repo: 'BuzzFeedNews/nics-firearm-background-checks', what: 'US-Waffen-Statistik', status: 'nein', note: 'Kein Bezug zu Jarvis' },
  { repo: 'renfei-design/Design-Jarvis', what: 'KI-Design-Team für VS Code (Agenten für UX, UI, Inhalte; „Design Lead“ prüft alles)', status: 'drin', note: 'Idee „Design Lead“ (0.87): zweite Prüfung vor dem Fertigstellen von Präsentation, Ausarbeitung und Flyer' },
  { repo: 'microsoft/JARVIS', what: 'Forschungs-System HuggingGPT: KI plant Aufgaben und ruft andere KI-Modelle auf', status: 'info', note: 'Braucht große Modelle, starke Grafikkarte und bezahlte Schlüssel; Idee „Aufgabe in Schritte zerlegen“ ist schon drin (0.81)'},
  { repo: 'taoufik123-collab/jarvis-skills', what: 'Zwei „Skills“ für ein Mac-JARVIS auf Claude-Code-Basis (Webseiten bauen, Morgen-Briefing aus YouTube)', status: 'info', note: 'Nur Mac/Claude Code, klein und seit April 2026 unverändert; Morgen-Briefing hat Jarvis schon – Idee: neuestes Video eines Lieblingskanals dazu (geprüft 06.12.2026)' },
  { repo: 'ethanplusai/jarvis', what: 'Sprach-Butler für Claude Code auf dem Mac (plant Projekte im Gespräch, meldet wartende Sitzungen)', status: 'drin', note: 'Nur macOS, braucht Claude-Abo und bezahlte Stimme (Fish Audio), Lizenz nur privat/nicht-kommerziell; Idee „eine Frage nach der anderen“ als Projekt-Interview eingebaut (0.87)' },
  { repo: 'GauravSingh9356/J.A.R.V.I.S', what: 'Älterer Python-Sprachassistent (Mails, Nachrichten, Wetter, Wikipedia, To-do, YouTube, Texterkennung)', status: 'info', note: 'Fast alles hat Jarvis schon (Nachrichten, Wetter, Lexikon, Listen, Karte, YouTube, Mails nur mit Klick); Gesichts-Anmeldung und YouTube-Download bewusst nicht (Datenschutz, Urheberrecht); nur x64-Teile (geprüft 06.12.2026)' },
  { repo: 'swapagarwal/JARVIS-on-Messenger', what: 'Chat-Bot für Facebook Messenger (Witze, Wetter, Nachrichten, Währung, Würfel, Wikipedia …)', status: 'drin', note: 'Braucht eine Facebook-Seite/Meta-App, altes Python 2.7, kaum noch gepflegt; Handy-Weg hat Jarvis schon (eigene App, verschlüsselt). Ideen eingebaut (0.87): Münze werfen, würfeln, Währung umrechnen mit EZB-Kursen' },
  { repo: 'kishanrajput23/Jarvis-Desktop-Voice-Assistant', what: 'Einfacher Python-Sprachassistent (Begrüßung, Uhrzeit, Wikipedia, Musik, Bildschirmfoto, Notizen, Neustart/Herunterfahren, Deutsch nicht – Französisch/Englisch)', status: 'info', note: 'Alles schon in Jarvis, meist sicherer (Herunterfahren nur nach Bestätigung, Notizen verschlüsselt, mehrere Sprachen automatisch) (geprüft 06.12.2026)' },
  { repo: 'blogminhquy/javis-os', what: 'Selbst gehosteter KI-„Mitarbeiter“-Server mit Dashboard, Notiz-Wissensnetz und vielen KI-Anbietern', status: 'info', note: 'Fremdes Programm mit eigenem Server, nutzt vor allem bezahlte KI-Abos (Claude, ChatGPT, Grok); die Seite fordert KIs zum Installieren auf – bewusst nicht befolgt. Jarvis hat Anbieter-Wechsel mit gemeinsamem Gedächtnis schon; Idee für später: Notizen als Wissensnetz zeigen (MIT, geprüft 06.12.2026)' },
  { repo: 'alexylem/jarvis', what: 'Jarvis.sh – einfacher Sprachassistent als Shell-Skript für Raspberry Pi/Linux (Hausautomation, Erweiterungen)', status: 'info', note: 'Nur Linux/Mac-Kommandozeile, seit 2021 nicht mehr gepflegt; Spracherkennung, Stimme, Gesprächsmodus und Erweiterungen hat Jarvis schon (MIT, geprüft 06.12.2026)' },
  { repo: 'resowers/gesture-tracker', what: 'Computer per Kamera-Gesten steuern, Finger zählen, Formen in die Luft malen, Effekte (Herzen, Feuerwerk)', status: 'info', note: 'Python-Programm; Handsteuerung, Finger zählen und Kern-Gesten hat Jarvis schon (0.86). Ideen für später: in die Luft gemalte Formen, Effekte (MIT, geprüft 06.12.2026)' },
  { repo: 'ZakLeshiy/gesture-control', what: 'Gesten frei mit Befehlen belegen (Tastenkürzel, Lautstärke, Programme), im Infobereich', status: 'info', note: 'Python-Programm ohne Lizenz-Angabe; Handsteuerung hat Jarvis schon. Idee für später: Gesten selbst mit sicheren Befehlen belegen (nie Freigaben) (geprüft 06.12.2026)' },
  { repo: 'Shahel006/Gesture_Controlled_Robotic_Hand', what: 'Echte Roboterhand mit Arduino per Handgesten steuern (mit 3D-Simulation)', status: 'info', note: 'Braucht Roboterhand-Bauteile (Arduino, Motoren); für Jarvis ohne Nutzen (geprüft 06.12.2026)' },
  { repo: 'LBurny/cadpilot', what: 'KI steuert das 3D-Konstruktionsprogramm FreeCAD (Bauteile aus Sprache)', status: 'info', note: 'Braucht FreeCAD und ein KI-Programm mit MCP; für Pflege und Business ohne Nutzen (MIT, geprüft 06.12.2026)' },
  { repo: 'gurul/gencad', what: 'KI baut 3D-Teile in FreeCAD (wie cadpilot, mit Schnittbildern)', status: 'info', note: 'Braucht FreeCAD und ein KI-Programm mit MCP; für Jarvis ohne Nutzen (MIT, geprüft 06.12.2026)' },
  { repo: 'vitco/freecad-mcp-tools', what: 'FreeCAD-Werkzeuge für KI (3D-Konstruktion, Fräsbahnen) – Kopie von blwfish/freecad-mcp', status: 'info', note: 'Braucht FreeCAD und ein KI-Programm mit MCP; für Jarvis ohne Nutzen (LGPL, geprüft 06.12.2026)' },
  { repo: 'ki11e6/pdf-chatbot-rag', what: 'Fragen an eigene PDFs (auch eingescannte) mit sichtbarer Quellenstelle', status: 'info', note: 'Python/Streamlit-Server; Jarvis hat die Briefe-Hilfe (PDF/Foto lesen und erklären, online über Gemini). Idee: Antworten mit Seitenangabe; offline bräuchte eine PDF-Lese-Bibliothek – nur mit Ja (MIT, geprüft 06.12.2026)' },
  { repo: 'Himesh-Sarkar/pdf-rag-chat', what: 'Chat mit einer PDF-Sammlung, jede Antwort zeigt die Fundstelle', status: 'info', note: 'Next.js + Python-Server, ohne Lizenz-Angabe; gleiche Idee wie pdf-chatbot-rag (geprüft 06.12.2026)' },
  { repo: 'luumlabs/aula', what: 'KI-Lernapp: macht aus eigenen Mitschriften, Folien und alten Prüfungen Lektionen, Quiz, Karteikarten, Probeprüfungen', status: 'drin', note: 'Eigene App (AGPL), für Windows nur x64 – nichts installiert. Idee „Lernen aus deinen eigenen Unterlagen“ als „Meine Bücher“ eingebaut (0.88): PDF lesen, Fragen mit Seitenangabe, Quiz aus dem Buch' },
  { repo: 'neuronection/study-assistant', what: 'Lern-Werkbank: eigene PDFs, Scans und Notizen werden zu Kursen, Quiz und Karteikarten (alles lokal)', status: 'drin', note: 'Python/React-Server, Beta – nichts installiert; gleiche Idee wie Aula, eingebaut als „Meine Bücher“ (0.88, alles lokal)' }
];

export const githubUrl = (repo: string) => `https://github.com/${repo}`;

/** „Zeig meine GitHub-Projekte“ · „Projekt-Bibliothek“ */
export function isProjectsCommand(text: string): boolean {
  const t = text
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .toLowerCase();
  return /^(?:zeig(?:e)?\s+(?:mir\s+)?(?:meine|die)\s+(?:github[- ]?)?(?:projekte|links)|(?:meine\s+)?github[- ]?(?:projekte|links)|projekt[- ]?bibliothek|projekte)$/.test(t);
}
