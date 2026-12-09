import { describe, expect, it } from 'vitest';
import {
  evaluateFunctions,
  summarizeFunctions,
  type FunctionProbes,
} from '../src/shared/functionStatus';

const ALL_READY: FunctionProbes = {
  ollamaReachable: true,
  cloudKeyPresent: true,
  internet: true,
  cameraPermission: 'granted',
  adbDeviceConnected: true,
  knowledgeIndexChunks: 128,
  whisperModelPresent: true,
  gmailConnected: true,
  outlookConfigured: true,
  phoneBridgeRunning: true,
  ttsReady: true,
  sttReady: true,
};

function byId(p: FunctionProbes, id: string) {
  const found = evaluateFunctions(p).find((c) => c.id === id);
  expect(found, `Funktion ${id}`).toBeDefined();
  return found!;
}

describe('evaluateFunctions', () => {
  it('alles bereit → 11 Funktionen, alle ready, mit Test-Aktionen', () => {
    const checks = evaluateFunctions(ALL_READY);
    expect(checks).toHaveLength(11);
    expect(checks.every((c) => c.state === 'ready')).toBe(true);
    expect(checks.map((c) => c.id)).toEqual([
      'brain', 'offline-brain', 'stt', 'tts', 'camera', 'phone',
      'knowledge', 'gmail', 'outlook', 'phone-bridge', 'research',
    ]);
    expect(byId(ALL_READY, 'brain').testAction).toBe('test-brain');
    expect(byId(ALL_READY, 'camera').testAction).toBe('test-camera');
    expect(byId(ALL_READY, 'phone').testAction).toBe('test-phone');
    expect(byId(ALL_READY, 'knowledge').detail).toContain('128');
  });

  it('kein ADB → Handy needs-setup mit ehrlichem Hinweis', () => {
    const c = byId({ ...ALL_READY, adbDeviceConnected: false }, 'phone');
    expect(c.state).toBe('needs-setup');
    expect(c.detail).toBe('Handy-Einrichtung fehlt: Entwickleroptionen + USB-Debugging');
  });

  it('kein Internet → Recherche, Gmail, Outlook offline; Ollama-Gehirn bleibt ready', () => {
    const p = { ...ALL_READY, internet: false };
    expect(byId(p, 'research').state).toBe('offline');
    expect(byId(p, 'gmail').state).toBe('offline');
    expect(byId(p, 'outlook').state).toBe('offline');
    expect(byId(p, 'brain').state).toBe('ready'); // Ollama trägt
    expect(byId(p, 'offline-brain').state).toBe('ready');
  });

  it('kein Internet + kein Ollama + Cloud-Schlüssel → Gehirn offline, Offline-Gehirn needs-setup', () => {
    const p = { ...ALL_READY, internet: false, ollamaReachable: false };
    expect(byId(p, 'brain').state).toBe('offline');
    expect(byId(p, 'offline-brain').state).toBe('needs-setup');
  });

  it('0 Index-Abschnitte → Wissensbasis needs-setup; negative Werte zählen als leer', () => {
    expect(byId({ ...ALL_READY, knowledgeIndexChunks: 0 }, 'knowledge').state).toBe('needs-setup');
    expect(byId({ ...ALL_READY, knowledgeIndexChunks: -5 }, 'knowledge').state).toBe('needs-setup');
    expect(byId({ ...ALL_READY, knowledgeIndexChunks: 1 }, 'knowledge').state).toBe('ready');
  });

  it('Kamera: denied/prompt → needs-setup, unknown → unknown (kein Fake-ready)', () => {
    expect(byId({ ...ALL_READY, cameraPermission: 'denied' }, 'camera').state).toBe('needs-setup');
    expect(byId({ ...ALL_READY, cameraPermission: 'denied' }, 'camera').detail).toContain('Windows-Einstellungen');
    expect(byId({ ...ALL_READY, cameraPermission: 'prompt' }, 'camera').state).toBe('needs-setup');
    expect(byId({ ...ALL_READY, cameraPermission: 'unknown' }, 'camera').state).toBe('unknown');
  });

  it('STT ohne Whisper-Modell → needs-setup; Modell da aber STT nicht bereit → Mikrofon-Hinweis', () => {
    const noModel = byId({ ...ALL_READY, sttReady: false, whisperModelPresent: false }, 'stt');
    expect(noModel.state).toBe('needs-setup');
    expect(noModel.detail).toContain('Whisper-Modell fehlt');
    const mic = byId({ ...ALL_READY, sttReady: false, whisperModelPresent: true }, 'stt');
    expect(mic.state).toBe('needs-setup');
    expect(mic.detail).toContain('Mikrofon');
  });

  it('nichts eingerichtet → kein einziges ready, ehrliche Setup-Texte', () => {
    const p: FunctionProbes = {
      ollamaReachable: false, cloudKeyPresent: false, internet: false,
      cameraPermission: 'prompt', adbDeviceConnected: false,
      knowledgeIndexChunks: 0, whisperModelPresent: false,
      gmailConnected: false, outlookConfigured: false,
      phoneBridgeRunning: false, ttsReady: false, sttReady: false,
    };
    const checks = evaluateFunctions(p);
    expect(checks.some((c) => c.state === 'ready')).toBe(false);
    expect(byId(p, 'brain').state).toBe('needs-setup');
    expect(byId(p, 'outlook').detail).toContain('Client-ID');
    expect(byId(p, 'research').state).toBe('offline');
  });

  it('nur Cloud (kein Ollama) → Gehirn ready, Offline-Gehirn ehrlich needs-setup', () => {
    const p = { ...ALL_READY, ollamaReachable: false };
    expect(byId(p, 'brain').state).toBe('ready');
    expect(byId(p, 'brain').detail).toContain('Ollama läuft nicht');
    expect(byId(p, 'offline-brain').state).toBe('needs-setup');
  });
});

describe('summarizeFunctions', () => {
  it('zählt ready/needsSetup/offline/total und bildet die deutsche Headline', () => {
    const checks = evaluateFunctions({ ...ALL_READY, adbDeviceConnected: false, internet: false });
    const s = summarizeFunctions(checks);
    // offline: gmail, outlook, research (3); needs-setup: phone (1); ready: rest (7)
    expect(s).toMatchObject({ ready: 7, needsSetup: 1, offline: 3, total: 11 });
    expect(s.headline).toBe('7 von 11 Funktionen bereit');
  });

  it('alles bereit → „11 von 11“; leere Liste → ehrliche Null-Headline', () => {
    expect(summarizeFunctions(evaluateFunctions(ALL_READY)).headline).toBe('11 von 11 Funktionen bereit');
    expect(summarizeFunctions([])).toEqual({
      ready: 0, needsSetup: 0, offline: 0, total: 0, headline: 'Keine Funktionen geprüft',
    });
  });

  it('unknown zählt in total, aber weder als ready noch als Setup/Offline', () => {
    const s = summarizeFunctions(evaluateFunctions({ ...ALL_READY, cameraPermission: 'unknown' }));
    expect(s).toMatchObject({ ready: 10, needsSetup: 0, offline: 0, total: 11 });
  });
});
