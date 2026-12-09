# Plan: 3D-Holo-Kern (Version 0.29.0) – freigegeben und umgesetzt (25.11.2026)
Stand 25.11.2026 · ergänzt um die 8 Anforderungen des Inhabers (unten mit **[A1]…[A8]** markiert) · Ergebnisse: `PHASES.md` → „3D-Holo-Kern – Ergebnis“
Abweichung vom Plan: zusätzlich **Obergrenze 60 Bilder/s** (der Bildschirm läuft mit 144 Hz – sonst unnötiger Stromverbrauch).
Piper-Sätze beginnen oft mit ~0,2 s Stille – der Kern reagiert, sobald Ton kommt (Messung am Testton: 24–52 ms).

## Bestandsaufnahme
| Was | Stand |
|---|---|
| 3D-Technik | **Three.js 0.187** (schon installiert), eine Datei: `src/renderer/components/Globe.tsx` (336 Zeilen) |
| Was heute zu sehen ist | Holografischer **Erdglobus**: 26 000 Lichtpunkte (Kontinente), Gitter, Leucht-Rand (Shader), Städte, Datenbögen, 3 goldene Ringe, 900 Sterne; mit der Maus drehbar |
| Zustände heute | idle · listening · transcribing · thinking · speaking · error – **kein OFFLINE** |
| Reaktion auf Ton | Mikrofon: nur **Lautstärke**, ca. alle 85–170 ms (`recorder.ts`) · Jarvis-Stimme: **nur nachgespielt** (Sinus-Kurve) |
| Stimme | Piper spielt über Web Audio (`piperAudio.ts`) → echte Messung möglich · Windows-Stimmen (`speechSynthesis`) → Windows gibt den Ton nicht heraus |
| Ohne 3D-Grafik | Ersatzanzeige aus CSS-Ringen |
| Schwachstellen | Bewegung auf dem Prozessor; läuft auch bei verstecktem Fenster; keine Qualitätsstufe |

## Grundsatz: Der Globus bleibt vollständig erhalten [A1] [A8]
- **`Globe.tsx` wird nicht verändert** – kein Umbau, kein Herauslösen, keine gelöschte Zeile. Er sieht danach genau so aus und kann alles wie heute.
- Der Kern kommt in **eigene, neue Dateien**. Beide benutzen dasselbe, schon installierte Three.js – **keine zweite 3D-Engine, nichts installieren**.
- In ⚙ Einstellungen → „Darstellung“: **Ansicht: Globus / Kern**. Es läuft immer nur **eines** von beiden (kein doppelter Grafikverbrauch).
  Standard nach dem Update: **Globus** (wie bisher) – Sie schalten den Kern selbst ein. Umschalten sofort, ohne Neustart.
- Vor dem Umsetzen: Sicherung (Git-Stand 0.28.0 + Tag) → jederzeit zurück.

## Neue Dateien
| Datei | Aufgabe |
|---|---|
| `src/renderer/components/HoloCore.tsx` | React-Teil: Leinwand, Größe, Bildschleife, Ersatzanzeige ohne 3D, Pausieren |
| `src/renderer/holo/coreScene.ts` | die Partikelschichten + Shader (Grafikkarten-Programme) |
| `src/renderer/holo/coreStates.ts` | Werte der 6 Zustände + weiche Übergänge (reine Logik → testbar) |
| `src/renderer/lib/audioLevels.ts` | Ton-Analyse in Echtzeit: Pegel, Bass, Mitte, Höhen |
| `tests/holocore.test.ts` | automatische Tests |
Geändert werden nur: `App.tsx` (Umschalten Globus/Kern, Zustände weitergeben), `SettingsPanel.tsx` (Regler), `types.ts`/`store.ts` (neue Einstellungen),
`recorder.ts` + `piperAudio.ts` (je ein Mess-Knoten, Ton selbst unverändert).

## Der Kern: mehrere Partikelschichten für echte Tiefe [A2]
| Schicht | Punkte (bei „Mittel“) | Aussehen | reagiert auf |
|---|---|---|---|
| 1 Innerer Glutkern | 1 500 | dicht, klein, hell-weiß-cyan, leuchtet von innen | **Bass** → pulsiert |
| 2 Hauptschale | 8 000 | Kugeloberfläche, Cyan → Blau | **Mitten** → verformt sich wellig |
| 3 Zwischenschale | 4 000 | etwas größer, gegenläufig drehend, halbtransparent | Lautstärke → dehnt sich |
| 4 Äußerer Halo | 2 500 | lose, schwebende Punkte, funkeln | **Höhen** → Funkeln/Flackern |
| 5 Orbit-Band | 1 000 | flacher Partikelring, schräg | Zustand (dreht schneller beim Verarbeiten) |
| + Lichtstrahlen | 6–10 Flächen | dezente Strahlen aus der Mitte | Lautstärke → heller |
- Tiefenwirkung: Punkte hinten kleiner und dunkler, vorne größer und heller; Schichten drehen unterschiedlich schnell → Parallaxe.
- Jede Schicht = **ein** Zeichenbefehl an die Grafikkarte (insgesamt ~7).

## Organische Bewegung statt nur Drehen [A3]
- Jeder Punkt hat eigene Zufallswerte (Phase, Tempo, Größe) → kein starres Muster.
- **Fließen**: 3D-Rauschfeld („Curl Noise“) verschiebt die Punkte wie Strömung; **Atmen**: Größe pulsiert langsam;
  **Wellen**: beim Sprechen laufen Ringe von innen nach außen.
- Alles im **Vertex-Shader auf der Grafikkarte**: Der Prozessor schickt pro Bild nur ~15 Zahlen (Zeit, Pegel, Zustand) – keine Punktdaten.

## Echtzeit-Reaktion auf Stimme [A4]
- **Ihre Stimme**: eigener `AnalyserNode` am Mikrofon, wird **in jedem Bild** gelesen (alle ~16 ms) statt bisher alle 85–170 ms.
  Bänder: Bass (~80–250 Hz), Mitte (~250–2000 Hz), Höhen (~2–6 kHz); schnelles Ansteigen, langsameres Abklingen (wirkt lebendig, nicht zappelig).
- **Jarvis-Stimme (Piper)**: Mess-Knoten zwischen Stimme und Lautsprecher → **genau synchron** mit dem, was Sie hören.
- **Jarvis-Stimme (Windows-Stimme)**: Windows gibt den Ton nicht heraus → nachgebildete Sprech-Animation im Silbentakt (Wort-Signale der Windows-Stimme). Im Plan ehrlich so benannt.
- Zuhören klappt, solange das Mikrofon offen ist (Taste / „Hey Jarvis“ / Gespräch). Ohne offenes Mikrofon kein Mithören – Datenschutz bleibt wie heute.
- Ziel-Verzögerung: Ton → Bild **unter 50 ms** (wird gemessen).

## Sechs Zustände – deutlich verschieden, flüssige Übergänge [A6]
| Zustand | Wann | Farbe | Bewegung |
|---|---|---|---|
| **IDLE** | nichts passiert | Cyan/Blau, ruhig | langsame Drehung, sanftes Atmen (~4 s), leichtes Fließen |
| **LISTENING** | Mikrofon offen | Cyan → Türkis-Grün | Kugel öffnet sich etwas, pulsiert mit Ihrer Stimme, Halo funkelt bei Höhen |
| **PROCESSING** | Erkennen / KI denkt | Blau + goldene Funken | Punkte ziehen sich zusammen, Wirbel-Bänder, Orbit-Band dreht schnell |
| **SPEAKING** | Jarvis spricht | helles Cyan/Weiß | Wellen von innen nach außen im Takt der Stimme, Strahlen werden heller |
| **OFFLINE** | kein Internet oder Modus „offline“ | gedimmtes Blau + Bernstein | langsamer Scan-Ring läuft über die Kugel, Halo löst sich auf, Punkte driften träge |
| **ERROR** | Fehler | kurz Rot | 1 s Zittern/Flackern, dann in ~2 s zurück zum vorherigen Zustand |
- Jeder Zustand ist ein Satz Werte (Farbe, Größe, Tempo, Fließstärke, Wellen …). Übergänge: alle Werte gleiten in **~0,6 s** weich ineinander – nie ein Sprung.
- Zuordnung zu den heutigen App-Zuständen: idle→IDLE · listening→LISTENING · transcribing/thinking→PROCESSING · speaking→SPEAKING · error→ERROR · OFFLINE ersetzt IDLE, wenn offline.

## Einstellungen [A5]
⚙ Einstellungen → „Darstellung“ (werden gespeichert, wirken sofort):
| Regler | Bereich | Standard |
|---|---|---|
| Ansicht | Globus / Kern | Globus |
| Qualität | Auto · Niedrig · Mittel · Hoch | Auto |
| Partikelanzahl | 25 % … 200 % der Qualitätsstufe | 100 % |
| Animationsgeschwindigkeit | 0,5× … 2× | 1× |
| Helligkeit | 30 % … 150 % | 100 % |
| Lichtstrahlen | an / aus | an (bei „Niedrig“ aus) |
Qualitätsstufen: **Niedrig** ≈ 6 000 Punkte, Schärfe 1×, ohne Strahlen · **Mittel** ≈ 17 000, Schärfe 1,25× · **Hoch** ≈ 35 000, Schärfe bis 2×.
Höchstgrenze bei 200 %: 70 000 Punkte (Schutz vor Überlastung).

## Leistung auf dem Vivobook S16 (Snapdragon, ARM64) [A7]
- **Ziele** (werden in der echten App gemessen und berichtet): Mittel ≥ 50 Bilder/s · Prozessor für den Kern < 2 ms pro Bild · Arbeitsspeicher nicht höher als mit dem Globus.
- **Auto-Qualität**: misst die ersten 3 s und danach laufend; unter ~45 Bilder/s eine Stufe tiefer, nie hektisch hin und her (Mindestabstand 10 s).
- **Strom sparen**: Fenster minimiert/versteckt → Animation **pausiert**; im Ruhezustand 30 Bilder/s, nur bei Sprache 60.
- Keine Punktdaten pro Bild übertragen, keine Schatten, keine Nachbearbeitungs-Effekte (Bloom) – das Leuchten entsteht direkt im Shader.
- Ohne 3D-Grafik oder bei Grafikfehler → bisherige Ersatzanzeige, kein Absturz.

## Tests
- **Automatisch**: Zustands-Zuordnung, weiche Übergänge, Frequenz-Bänder, Qualitätsstufen + Regler-Grenzen, Auto-Herunterschalten, Einstellungen speichern.
- **Echte App** (eigener Testordner, keine Bildschirmfotos): alle **6 Zustände** nacheinander erzwingen; je Zustand messen:
  Bilder/s, Prozessorlast, Arbeitsspeicher, Grafikfehler, Farbe/Helligkeit der Mitte als Zahlen (zeigt, dass die Zustände wirklich verschieden aussehen);
  Ton-Test mit einem erzeugten Testton → Verzögerung Ton→Bild; Umschalten Globus ↔ Kern; **Globus danach unverändert** (Datei-Prüfsumme gleich).
- **Sie**: 2 Minuten ansehen – gefällt es? Dann Feinschliff.

## Aufwand / Risiko
- Keine Installation, kein Download, keine Kosten. Version 0.29.0, Installer wird nicht größer.
- Risiko: eingebaute Grafik (Adreno) → Auto-Qualität + Ersatzanzeige. Windows-Stimme → nur nachgebildete Sprech-Animation (Piper ist echt).
