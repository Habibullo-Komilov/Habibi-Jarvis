// 1.3.0 (Phase 8): Handy-Einrichtung – echte adb-Probe und Uhr-App-Test.
// Ehrlichkeits-Regeln: `phone:probe` liest nur (adb devices, Akku) und führt
// nichts auf dem Handy aus. `phone:test-clock` führt erst nach ausdrücklicher
// Freigabe (approved:true) etwas aus; ohne Freigabe kommt ehrlich
// needsApproval:true zurück und es passiert nichts. Keine Bilder werden
// gespeichert. Preload-Verdrahtung (phoneProbe/phoneTestClock) ergänzt die
// Integration in preload.ts.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { app, ipcMain } from 'electron';
import type { MainCtx } from './context';
import {
  parseAdbDevices,
  parseBatteryLevel,
  type PhoneSetupProbe,
} from '../../shared/phoneSetup';

function run(exe: string, args: string[], timeoutMs = 15_000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(exe, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err ? ((err as NodeJS.ErrnoException).code === 'ENOENT' ? 127 : typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

/** Dieselben adb-Kandidaten wie in Phase 7 (Jarvis-Tools + PATH). */
function adbCandidates(): string[] {
  return [
    path.join(app.getPath('documents'), 'Jarvis-Tools', 'platform-tools', 'adb.exe'),
    path.join(app.getPath('home'), 'OneDrive', 'Dokumente', 'Jarvis-Tools', 'platform-tools', 'adb.exe'),
    'adb',
  ];
}

export interface ClockTestResult {
  needsApproval: boolean;
  clockTestOk: boolean;
  message: string;
}

export function registerPhase8PhoneIpc(ctx: MainCtx) {
  const { wrap, log } = ctx;

  async function findAdb(): Promise<string | null> {
    for (const exe of adbCandidates()) {
      if (exe !== 'adb' && !fs.existsSync(exe)) continue;
      const r = await run(exe, ['version'], 8000);
      if (r.code === 0) return exe;
    }
    return null;
  }

  async function probe(): Promise<PhoneSetupProbe> {
    const adb = await findAdb();
    if (!adb) return { adbFound: false, devices: [], batteryLevel: null };

    let r = await run(adb, ['devices', '-l'], 10_000);
    if (r.code !== 0) r = await run(adb, ['devices'], 10_000);
    const devices = r.code === 0 ? parseAdbDevices(r.stdout) : [];

    let batteryLevel: number | null = null;
    const ready = devices.find((d) => d.state === 'device');
    if (ready) {
      const b = await run(adb, ['-s', ready.serial, 'shell', 'dumpsys', 'battery'], 10_000);
      if (b.code === 0) batteryLevel = parseBatteryLevel(b.stdout);
    }
    return { adbFound: true, devices, batteryLevel };
  }

  ipcMain.handle('phone:probe', () => wrap(() => probe()));

  ipcMain.handle('phone:test-clock', (_e, approvedRaw: unknown) =>
    wrap(async (): Promise<ClockTestResult> => {
      if (approvedRaw !== true) {
        return {
          needsApproval: true,
          clockTestOk: false,
          message:
            'Freigabe nötig: Jarvis öffnet die Uhr-App auf deinem Handy nur, wenn du es auf der Karte freigibst. Es wurde noch nichts ausgeführt.',
        };
      }

      const adb = await findAdb();
      if (!adb) {
        throw new Error('adb wurde auf dem Laptop nicht gefunden – der Test kann nicht laufen. Starte Jarvis neu und prüfe die Verbindung erneut.');
      }
      const p = await probe();
      const ready = p.devices.find((d) => d.state === 'device');
      if (!ready) {
        const unauthorized = p.devices.some((d) => d.state === 'unauthorized');
        throw new Error(
          unauthorized
            ? 'Das Handy wartet noch auf deine Erlaubnis („USB-Debugging zulassen?“ auf dem Handy bestätigen) – Test noch nicht möglich.'
            : 'Kein Handy verbunden – schließe erst den Verbindungs-Schritt ab, dann kann der Test laufen.',
        );
      }

      log(`Handy-Test: Uhr-App öffnen auf ${ready.serial} (nach Freigabe)`);
      const start = await run(
        adb,
        ['-s', ready.serial, 'shell', 'am', 'start', '-a', 'android.intent.action.SHOW_ALARMS'],
        15_000,
      );
      if (start.code !== 0) {
        return {
          needsApproval: false,
          clockTestOk: false,
          message: `Der Test ist gelaufen, aber die Uhr-App konnte nicht gestartet werden (adb meldet: ${(start.stderr || start.stdout).trim().slice(0, 160) || 'kein Fehlertext'}).`,
        };
      }

      // Ehrliche Verifikation: Läuft die Uhr-App wirklich im Vordergrund?
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const act = await run(adb, ['-s', ready.serial, 'shell', 'dumpsys', 'activity', 'activities'], 15_000);
      const resumed = act.stdout.match(/mResumedActivity[^\n]*/i)?.[0] ?? '';
      const clockVisible = /clock/i.test(resumed);
      return clockVisible
        ? {
            needsApproval: false,
            clockTestOk: true,
            message: 'Test bestanden: Die Uhr-App ist auf deinem Handy geöffnet. Die Handy-Steuerung funktioniert.',
          }
        : {
            needsApproval: false,
            clockTestOk: false,
            message:
              'Der Start-Befehl ging raus, aber die Uhr-App ist nicht im Vordergrund zu sehen. Entsperre das Handy und starte den Test erneut – ich behaupte keinen Erfolg, den ich nicht sehe.',
          };
    }),
  );
}
