// 0.97 Phase 3C: Programmierer (OpenHands) – Status-Erkennung, Befehlsbau,
// Freigabe-Gate, Ordner-Regeln (Mount-Pfad-Prüfung), Vorlagen-Texte. Mit Mocks (reine Funktionen).
import { describe, expect, it } from 'vitest';
import {
  OH_CONTAINER,
  TEMPLATES,
  approvalMatches,
  buildRunTask,
  dockerRunArgs,
  eventLine,
  litellmModel,
  parseContainerRunning,
  parseImagePresent,
  projectPathOk,
  projectSlug,
  summarizeEvents,
  templateById,
  workspaceAllowed,
  type Approval
} from '../src/shared/programmer';

const HOME = 'C:\\Users\\User';

describe('Status-Erkennung', () => {
  it('erkennt laufenden Container aus docker-ps-Ausgabe', () => {
    expect(parseContainerRunning(`${OH_CONTAINER}\n`)).toBe(true);
    expect(parseContainerRunning('habibi-jarvis-odoo-1\n')).toBe(false);
    expect(parseContainerRunning('')).toBe(false);
  });
  it('erkennt vorhandenes Image', () => {
    expect(parseImagePresent('ghcr.io/openhands/agent-canvas:latest\n')).toBe(true);
    expect(parseImagePresent('odoo:20.0\n')).toBe(false);
  });
  it('baut LiteLLM-Modellname aus Jarvis-Konfiguration', () => {
    expect(litellmModel('gemini-3.8-flash')).toBe('gemini/gemini-3.8-flash');
    expect(litellmModel('gemini/gemini-3.6-flash')).toBe('gemini/gemini-3.6-flash');
    expect(litellmModel('')).toBe('gemini/gemini-3.8-flash');
    expect(litellmModel(undefined)).toBe('gemini/gemini-3.8-flash');
  });
});

describe('Befehlsbau (Docker)', () => {
  const args = dockerRunArgs('C:\\Users\\User\\Documents\\Jarvis-Projekte', 'gemini/gemini-3.8-flash');
  it('mountet nur den Arbeitsordner und das Daten-Volume', () => {
    expect(args).toContain('C:\\Users\\User\\Documents\\Jarvis-Projekte:/projects');
    expect(args).toContain('openhands-data:/home/openhands/.openhands');
    const mounts = args.filter((a) => a.includes(':/'));
    expect(mounts).toHaveLength(2);
  });
  it('veröffentlicht den Port nur auf 127.0.0.1', () => {
    expect(args).toContain('127.0.0.1:8000:8000');
    expect(args.some((a) => a.startsWith('0.0.0.0'))).toBe(false);
  });
  it('enthält keinen Schlüsselwert in den Argumenten', () => {
    expect(args).toContain('GEMINI_API_KEY');
    expect(args.some((a) => a.startsWith('GEMINI_API_KEY='))).toBe(false);
    expect(args.some((a) => a.startsWith('LLM_API_KEY='))).toBe(false);
    expect(args).toContain('LLM_MODEL=gemini/gemini-3.8-flash');
  });
  it('nutzt das offizielle Image und zieht nicht automatisch nach', () => {
    expect(args).toContain('ghcr.io/openhands/agent-canvas:latest');
    expect(args).toContain('--pull=never');
    expect(args).toContain('jarvis-openhands');
  });
});

describe('Ordner-Regeln (Mount-Pfad-Prüfung)', () => {
  it('erlaubt einen Unterordner in Dokumente', () => {
    expect(workspaceAllowed('C:\\Users\\User\\Documents\\Jarvis-Projekte', HOME).ok).toBe(true);
  });
  it('verbietet das ganze Home-Verzeichnis', () => {
    expect(workspaceAllowed(HOME, HOME).ok).toBe(false);
    expect(workspaceAllowed('c:\\users\\asus\\', HOME).ok).toBe(false);
  });
  it('verbietet Laufwerks-Wurzel, Windows und AppData', () => {
    expect(workspaceAllowed('C:\\', HOME).ok).toBe(false);
    expect(workspaceAllowed('C:\\Windows\\Temp', HOME).ok).toBe(false);
    expect(workspaceAllowed('C:\\Users\\User\\AppData\\Roaming\\Habibi Jarvis', HOME).ok).toBe(false);
  });
  it('Jarvis-Quellcode nur mit ausdrücklicher Wahl', () => {
    const src = 'C:\\Users\\User\\source\\repos\\HABIBI JARVIS\\habibi-desktop';
    expect(workspaceAllowed(src, HOME, false).ok).toBe(false);
    expect(workspaceAllowed(src, HOME, true).ok).toBe(true);
  });
  it('Projektname muss ein einfacher Ordnername sein', () => {
    expect(projectPathOk('C:\\Users\\User\\Documents\\Jarvis-Projekte', 'meine-webseite')).toBe(true);
    expect(projectPathOk('C:\\Users\\User\\Documents\\Jarvis-Projekte', '..\\geheim')).toBe(false);
    expect(projectPathOk('C:\\Users\\User\\Documents\\Jarvis-Projekte', 'a/b')).toBe(false);
    expect(projectPathOk('C:\\Users\\User\\Documents\\Jarvis-Projekte', '')).toBe(false);
  });
  it('slugifiziert Projektnamen', () => {
    expect(projectSlug('Meine Webseite!')).toBe('meine-webseite');
    expect(projectSlug('Pflege Übung')).toBe('pflege-uebung');
    expect(projectSlug('!!!')).toBe('projekt');
  });
});

describe('Freigabe-Gate', () => {
  const a: Approval = { task: 'Erstelle eine Webseite', project: 'meine-webseite', model: 'gemini/gemini-3.8-flash', workspace: 'C:\\Users\\User\\Documents\\Jarvis-Projekte' };
  it('akzeptiert exakt dieselbe Freigabe', () => {
    expect(approvalMatches(a, { ...a })).toBe(true);
  });
  it('lehnt geänderte Aufgabe, Projekt, Modell oder Ordner ab', () => {
    expect(approvalMatches(a, { ...a, task: 'Andere Aufgabe' })).toBe(false);
    expect(approvalMatches(a, { ...a, project: 'anderes' })).toBe(false);
    expect(approvalMatches(a, { ...a, model: 'gemini/anderes' })).toBe(false);
    expect(approvalMatches(a, { ...a, workspace: 'C:\\Users\\User\\Desktop' })).toBe(false);
    expect(approvalMatches(null, a)).toBe(false);
  });
});

describe('Vorlagen-Texte', () => {
  it('hat genau drei Vorlagen mit deutschen Bezeichnungen', () => {
    expect(TEMPLATES.map((t) => t.label)).toEqual(['Webseite erstellen', 'Lern-App erstellen', 'Programm/Skript erstellen']);
    expect(templateById('webseite')?.defaultProject).toBe('meine-webseite');
    expect(templateById('lernapp')?.defaultProject).toBe('pflege-lernkarten');
    expect(templateById('gibtsnicht')).toBeNull();
  });
  it('Webseiten-Vorlage enthält Leitsatz und Datenschutz-Grenze', () => {
    const t = templateById('webseite')!.task;
    expect(t).toContain('Leben verstehen. Menschen helfen. Zukunft bauen.');
    expect(t).toContain('nichts über Familie');
    expect(t).toContain('Kontakt über Instagram');
    expect(t).toContain('Veröffentliche nichts');
  });
  it('Lernkarten-Vorlage enthält Kategorien und Beispielkarten', () => {
    const t = templateById('lernapp')!.task;
    expect(t).toContain('Anatomie');
    expect(t).toContain('localStorage');
    expect(t).toContain('10 einfache');
    expect(t).toContain('keine Patientengeschichten');
  });
  it('Aufgabentext verankert den Projektordner', () => {
    const txt = buildRunTask('Erstelle hallo.txt', 'testprojekt');
    expect(txt).toContain('/projects/testprojekt');
    expect(txt).toContain('Erstelle hallo.txt');
  });
});

describe('Ergebnis-Auswertung (Mock-Ereignisse)', () => {
  it('nimmt die letzte Agenten-Nachricht als Zusammenfassung', () => {
    const events = [
      { content: [{ type: 'text', text: 'Ich fange an.' }] },
      { kind: 'tool', tool_name: 'file_editor', content: 'Datei erstellt' },
      { content: [{ type: 'text', text: 'Fertig: index.html erstellt.' }] }
    ];
    expect(summarizeEvents(events)).toContain('Fertig');
    expect(summarizeEvents('kein-array')).toBe('');
  });
  it('baut kurze Fortschrittszeilen', () => {
    expect(eventLine({ tool_name: 'terminal', content: 'ls ausgeführt' })).toContain('terminal');
    expect(eventLine({ kind: 'message', content: 'Hallo Welt' })).toContain('Hallo Welt');
  });
});

import { RADIAL_ITEMS, barPct, batteryText, diskText, diskUsedPct, forecastText, isRadialId, radialAction, radialAngle, swapText, weekDays } from '../src/shared/liveHud';

describe('Live-HUD 0.97: Radial-Menü', () => {
  it('hat die sechs Einträge in der gewünschten Reihenfolge', () => {
    expect(RADIAL_ITEMS.map((i) => i.label)).toEqual(['Computer', 'Netzwerk', 'Dokumente', 'Downloads', 'Musik', 'Einstellungen']);
  });
  it('bildet Einträge auf feste Aktionen ab', () => {
    expect(radialAction('dokumente')).toEqual({ kind: 'folder', folder: 'documents' });
    expect(radialAction('downloads')).toEqual({ kind: 'folder', folder: 'downloads' });
    expect(radialAction('musik')).toEqual({ kind: 'folder', folder: 'music' });
    expect(radialAction('computer')).toEqual({ kind: 'computer' });
    expect(radialAction('netzwerk')).toEqual({ kind: 'network' });
    expect(radialAction('einstellungen')).toEqual({ kind: 'settings' });
    expect(isRadialId('musik')).toBe(true);
    expect(isRadialId('C:\\Windows')).toBe(false);
  });
  it('verteilt die Segmente gleichmäßig', () => {
    expect(radialAngle(0, 6)).toBe(0);
    expect(radialAngle(1, 6)).toBe(60);
    expect(radialAngle(5, 6)).toBe(300);
  });
});

describe('Live-HUD 0.97: Swap-/Disk-Formatierung', () => {
  const GB = 1024 ** 3;
  it('formatiert Swap mit echten Werten', () => {
    expect(swapText(1.2 * GB, 8 * GB)).toContain('15 %');
    expect(swapText(0, 0)).toBe('–');
    expect(swapText(null, 8 * GB)).toBe('–');
  });
  it('formatiert Festplatten-Belegung', () => {
    expect(diskText(20 * GB, 100 * GB)).toContain('frei von');
    expect(diskText(0, 0)).toBe('–');
    expect(diskUsedPct(20 * GB, 100 * GB)).toBeCloseTo(0.8);
    expect(diskUsedPct(null, 100 * GB)).toBeNull();
  });
  it('Balken-Anteil ist begrenzt und ehrlich bei fehlenden Daten', () => {
    expect(barPct(50, 100)).toBe(0.5);
    expect(barPct(150, 100)).toBe(1);
    expect(barPct(10, 0)).toBeNull();
    expect(barPct(undefined, 100)).toBeNull();
  });
  it('Akku- und Wetter-Texte', () => {
    expect(batteryText(0.72, true)).toContain('lädt');
    expect(batteryText(0.72, false)).toContain('entlädt');
    expect(batteryText(null, true)).toBe('–');
    expect(forecastText([{ min: 2, max: 8 }, { min: 3, max: 9 }])).toContain('Morgen');
    expect(forecastText([])).toBe('–');
  });
});

describe('Live-HUD 0.97: Wochenkalender', () => {
  it('liefert Mo–So mit markiertem heutigen Tag (Di, 08.12.2026)', () => {
    const w = weekDays(new Date(2026, 11, 8));
    expect(w.map((d) => d.label)).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(w[0].day).toBe(7);
    expect(w[1]).toEqual({ label: 'Di', day: 8, today: true });
    expect(w[6].day).toBe(13);
    expect(w.filter((d) => d.today)).toHaveLength(1);
  });
  it('Sonntag gehört zur Woche, die am Montag davor beginnt', () => {
    const w = weekDays(new Date(2026, 11, 13)); // Sonntag
    expect(w[0].day).toBe(7);
    expect(w[6].today).toBe(true);
  });
  it('Monatswechsel wird korrekt gezählt', () => {
    const w = weekDays(new Date(2027, 0, 1)); // Freitag, 01.01.2027
    expect(w[0].day).toBe(28);
    expect(w[4]).toEqual({ label: 'Fr', day: 1, today: true });
  });
});

import { extractEventText, isRetryableError } from '../src/shared/programmer';

describe('OpenHands-Ereignisse (echte API-Formen)', () => {
  it('liest Text aus llm_message (MessageEvent)', () => {
    expect(extractEventText({ kind: 'MessageEvent', llm_message: { role: 'agent', content: [{ type: 'text', text: 'Datei erstellt.' }] } })).toBe('Datei erstellt.');
  });
  it('liest Fehlerdetail aus ConversationErrorEvent', () => {
    const ev = { kind: 'ConversationErrorEvent', detail: 'litellm.ServiceUnavailableError: 503 high demand', classification: { retryable: true } };
    expect(extractEventText(ev)).toContain('503');
    expect(isRetryableError(ev)).toBe(true);
  });
  it('nicht wiederholbare Fehler werden nicht erneut versucht', () => {
    expect(isRetryableError({ kind: 'ConversationErrorEvent', detail: 'Invalid API key', classification: { retryable: false } })).toBe(false);
    expect(isRetryableError({ kind: 'MessageEvent', detail: '503' })).toBe(false);
  });
  it('Fortschrittszeile nennt Werkzeug aus ActionEvent', () => {
    expect(eventLine({ kind: 'ActionEvent', action: { kind: 'FileEditorAction' } })).toContain('FileEditor');
  });
});
