import { describe, expect, it } from 'vitest';
import {
  connectionStateFromProbe,
  evaluateStep,
  parseAdbDevices,
  parseBatteryLevel,
  phoneCapabilities,
  setupProgress,
  setupSteps,
  stateFromProbe,
  type PhoneSetupProbe,
} from '../src/shared/phoneSetup';

const ADB_EMPTY = `List of devices attached

`;

const ADB_ONE_DEVICE = `List of devices attached
R5CX1234567\tdevice
`;

const ADB_UNAUTHORIZED = `List of devices attached
R5CX1234567\tunauthorized
`;

const ADB_OFFLINE_AND_DEVICE = `* daemon not running; starting now at tcp:5037
* daemon started successfully
List of devices attached
emulator-5554\toffline
R5CX1234567\tdevice
`;

const ADB_LONG_WIFI = `List of devices attached
192.168.1.20:5555      device product:veux_global model:Redmi_Note_13 device:veux transport_id:3
R5CX1234567            unauthorized usb:1-4 transport_id:1
`;

const ADB_UNKNOWN_STATE = `List of devices attached
R5CX1234567\trecovery
R5CX7654321\tno permissions
`;

function probe(partial: Partial<PhoneSetupProbe>): PhoneSetupProbe {
  return { adbFound: true, devices: [], ...partial };
}

describe('setupSteps', () => {
  it('liefert die vier Schritte in fester Reihenfolge mit Anleitungen und Prüfen-Aktionen', () => {
    const steps = setupSteps();
    expect(steps.map((s) => s.id)).toEqual([
      'developer-options',
      'usb-debugging',
      'connect',
      'test',
    ]);
    for (const step of steps) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.instructions.length).toBeGreaterThanOrEqual(3);
      expect(step.checkAction).toMatch(/^check-/);
      expect(step.checkLabel.length).toBeGreaterThan(0);
    }
  });

  it('nennt Redmi/MIUI-Menüs ehrlich in den Anleitungen', () => {
    const all = setupSteps().flatMap((s) => s.instructions).join(' ');
    expect(all).toContain('Redmi');
    expect(all).toContain('Build-Nummer');
    expect(all).toContain('USB-Debugging (Sicherheitseinstellungen)');
  });
});

describe('parseAdbDevices', () => {
  it('leere Ausgabe (nur Kopfzeile) → keine Geräte', () => {
    expect(parseAdbDevices(ADB_EMPTY)).toEqual([]);
    expect(parseAdbDevices('')).toEqual([]);
  });

  it('ein verbundenes Gerät → state device, kein WLAN', () => {
    const devices = parseAdbDevices(ADB_ONE_DEVICE);
    expect(devices).toHaveLength(1);
    expect(devices[0]).toMatchObject({
      serial: 'R5CX1234567',
      state: 'device',
      rawState: 'device',
      viaWifi: false,
    });
  });

  it('unauthorized wird ehrlich als unauthorized geparst', () => {
    const devices = parseAdbDevices(ADB_UNAUTHORIZED);
    expect(devices).toHaveLength(1);
    expect(devices[0]!.state).toBe('unauthorized');
  });

  it('Daemon-Meldungen werden übersprungen, offline + device nebeneinander', () => {
    const devices = parseAdbDevices(ADB_OFFLINE_AND_DEVICE);
    expect(devices.map((d) => [d.serial, d.state])).toEqual([
      ['emulator-5554', 'offline'],
      ['R5CX1234567', 'device'],
    ]);
  });

  it('adb devices -l: Modell und WLAN-Verbindung werden erkannt', () => {
    const devices = parseAdbDevices(ADB_LONG_WIFI);
    expect(devices).toHaveLength(2);
    expect(devices[0]).toMatchObject({
      serial: '192.168.1.20:5555',
      state: 'device',
      model: 'Redmi Note 13',
      viaWifi: true,
    });
    expect(devices[1]!.state).toBe('unauthorized');
    expect(devices[1]!.viaWifi).toBe(false);
  });

  it('unbekannte Zustände bleiben ehrlich unknown mit Rohtext', () => {
    const devices = parseAdbDevices(ADB_UNKNOWN_STATE);
    expect(devices.map((d) => d.state)).toEqual(['unknown', 'unknown']);
    expect(devices[0]!.rawState).toBe('recovery');
    expect(devices[1]!.rawState).toBe('no permissions');
  });
});

describe('connectionStateFromProbe', () => {
  it('leitet connected/unauthorized/offline/not-connected/unknown ehrlich ab', () => {
    expect(connectionStateFromProbe(null)).toBe('unknown');
    expect(connectionStateFromProbe(probe({ adbFound: false }))).toBe('unknown');
    expect(connectionStateFromProbe(probe({}))).toBe('not-connected');
    expect(
      connectionStateFromProbe(probe({ devices: parseAdbDevices(ADB_ONE_DEVICE) })),
    ).toBe('connected');
    expect(
      connectionStateFromProbe(probe({ devices: parseAdbDevices(ADB_UNAUTHORIZED) })),
    ).toBe('unauthorized');
    expect(
      connectionStateFromProbe(probe({ devices: parseAdbDevices(ADB_OFFLINE_AND_DEVICE) })),
    ).toBe('connected'); // ein bereites Gerät reicht
    expect(
      connectionStateFromProbe(
        probe({
          devices: [{ serial: 'x', state: 'offline', rawState: 'offline', viaWifi: false }],
        }),
      ),
    ).toBe('offline');
  });
});

describe('evaluateStep', () => {
  it('ohne Probe/adb → nichts ist erledigt, ehrliche Meldung', () => {
    for (const id of ['developer-options', 'usb-debugging', 'connect', 'test'] as const) {
      expect(evaluateStep(id, null).done).toBe(false);
      expect(evaluateStep(id, probe({ adbFound: false })).done).toBe(false);
    }
    expect(evaluateStep('connect', null).message).toContain('adb');
  });

  it('Entwickleroptionen: ohne Gerät ehrlich „noch nicht prüfbar“, mit Gerät erledigt', () => {
    const none = evaluateStep('developer-options', probe({}));
    expect(none.done).toBe(false);
    expect(none.message).toContain('Noch nicht prüfbar');
    // Auch ein unauthorized-Gerät belegt: Entwickleroptionen müssen an sein.
    const seen = evaluateStep(
      'developer-options',
      probe({ devices: parseAdbDevices(ADB_UNAUTHORIZED) }),
    );
    expect(seen.done).toBe(true);
  });

  it('USB-Debugging: unauthorized → nicht erledigt, Hinweis auf die Handy-Bestätigung', () => {
    const ev = evaluateStep('usb-debugging', probe({ devices: parseAdbDevices(ADB_UNAUTHORIZED) }));
    expect(ev.done).toBe(false);
    expect(ev.message).toContain('unauthorized');
    expect(ev.nextHint).toContain('Zulassen');
    const ok = evaluateStep('usb-debugging', probe({ devices: parseAdbDevices(ADB_ONE_DEVICE) }));
    expect(ok.done).toBe(true);
  });

  it('Verbindung: device → erledigt (Kabel/WLAN benannt), kein Gerät → offen', () => {
    const wifi = evaluateStep('connect', probe({ devices: parseAdbDevices(ADB_LONG_WIFI) }));
    expect(wifi.done).toBe(true);
    expect(wifi.message).toContain('WLAN');
    expect(wifi.message).toContain('Redmi Note 13');
    const none = evaluateStep('connect', probe({}));
    expect(none.done).toBe(false);
    expect(none.nextHint).toContain('USB-Kabel');
  });

  it('Test-Schritt: nur ein echtes Uhr-App-Ergebnis zählt', () => {
    const connected = probe({ devices: parseAdbDevices(ADB_ONE_DEVICE) });
    expect(evaluateStep('test', connected).done).toBe(false);
    expect(evaluateStep('test', connected).message).toContain('lief noch nicht');
    expect(evaluateStep('test', { ...connected, clockTestOk: true }).done).toBe(true);
    const failed = evaluateStep('test', { ...connected, clockTestOk: false });
    expect(failed.done).toBe(false);
    expect(failed.message).toContain('nicht geöffnet');
    expect(evaluateStep('test', probe({})).message).toContain('kein Handy verbunden');
  });
});

describe('setupProgress und stateFromProbe', () => {
  it('Fortschritt: 0 %, teilweise, 100 % mit korrektem nächstem Schritt', () => {
    const start = setupProgress({ completed: [], probe: null });
    expect(start).toMatchObject({ percent: 0, doneCount: 0, total: 4, complete: false });
    expect(start.nextStep?.id).toBe('developer-options');

    const half = setupProgress({
      completed: ['developer-options', 'usb-debugging'],
      probe: null,
    });
    expect(half.percent).toBe(50);
    expect(half.nextStep?.id).toBe('connect');

    const done = setupProgress({
      completed: ['developer-options', 'usb-debugging', 'connect', 'test'],
      probe: null,
    });
    expect(done).toMatchObject({ percent: 100, complete: true, nextStep: null });
  });

  it('stateFromProbe: verbunden + Test ok → alle vier Schritte erledigt', () => {
    const state = stateFromProbe({
      adbFound: true,
      devices: parseAdbDevices(ADB_ONE_DEVICE),
      clockTestOk: true,
    });
    expect(state.completed).toEqual(['developer-options', 'usb-debugging', 'connect', 'test']);
    expect(setupProgress(state).complete).toBe(true);
  });

  it('stateFromProbe: unauthorized → nur Entwickleroptionen belegt, Rest offen', () => {
    const state = stateFromProbe(probe({ devices: parseAdbDevices(ADB_UNAUTHORIZED) }));
    expect(state.completed).toEqual(['developer-options']);
    expect(setupProgress(state).percent).toBe(25);
    expect(setupProgress(state).nextStep?.id).toBe('usb-debugging');
  });
});

describe('phoneCapabilities', () => {
  it('verbunden → alle Fähigkeiten verfügbar, Anruf mit Doppelbestätigung', () => {
    const caps = phoneCapabilities('connected');
    expect(caps.map((c) => c.id)).toEqual([
      'open-app',
      'tap',
      'swipe',
      'call',
      'screenshot',
      'back',
      'home',
    ]);
    expect(caps.every((c) => c.available)).toBe(true);
    expect(caps.every((c) => c.requiresApproval)).toBe(true);
    const call = caps.find((c) => c.id === 'call')!;
    expect(call.doubleConfirm).toBe(true);
    expect(call.detail).toContain('doppelter Bestätigung');
    const shot = caps.find((c) => c.id === 'screenshot')!;
    expect(shot.detail).toContain('nicht gespeichert');
  });

  it('nicht verbunden/unauthorized/offline → ehrlich nichts verfügbar', () => {
    for (const state of ['not-connected', 'unauthorized', 'offline', 'unknown'] as const) {
      expect(phoneCapabilities(state).every((c) => !c.available)).toBe(true);
    }
    expect(phoneCapabilities('unauthorized')[0]!.detail).toContain('Erlaubnis');
    expect(phoneCapabilities('not-connected')[0]!.detail).toContain('Einrichtung');
  });
});

describe('parseBatteryLevel', () => {
  const DUMPSYS = `Current Battery Service state:
  AC powered: false
  USB powered: true
  status: 2
  health: 2
  present: true
  level: 85
  scale: 100
  voltage: 4123
`;

  it('liest den Akkustand aus echter dumpsys-Ausgabe', () => {
    expect(parseBatteryLevel(DUMPSYS)).toBe(85);
    expect(parseBatteryLevel('level: 0')).toBe(0);
    expect(parseBatteryLevel('level: 100')).toBe(100);
  });

  it('fehlender oder unplausibler Wert → ehrlich null statt geraten', () => {
    expect(parseBatteryLevel('kein Akku hier')).toBeNull();
    expect(parseBatteryLevel('level: 150')).toBeNull();
    expect(parseBatteryLevel('')).toBeNull();
  });
});
