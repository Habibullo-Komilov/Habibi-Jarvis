// 0.99 (Phase 4, Punkt 14): Geräte finden – IPC für Handy + Laptop über die Handy-Brücke.
// Kanäle (alle Antworten im Result-Format):
//   'devices:list'            → Result<DeviceInfo[]>  (Handys aus der Brücke + dieser Laptop)
//   'devices:find'(device)    → Result<string>        (deutscher Text mit Standort/Zeit/Karten-Link)
//   'devices:ring'(device)    → Result<string>        (ehrlich, wenn nicht verbunden)
// Der letzte Handy-Standort wird nur hier gespeichert: verschlüsselt mit dem Windows-Tresor
// (DPAPI) in 'geraete-standort.enc' im userData-Ordner, nie gesendet, keine Cloud.
// Ohne Tresor bleibt der Standort nur im Arbeitsspeicher (ehrlich, wie beim Standort-Verlauf).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, ipcMain, safeStorage, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import { getActivePhoneBridge, type PhoneBridge } from '../phoneBridge';
import {
  findAnswerText,
  formatDeviceStatus,
  LAPTOP_RING_OFFLINE_TEXT,
  LAPTOP_RING_TEXT,
  RING_OFFLINE_TEXT,
  type DeviceInfo,
  type DeviceKind,
  type DeviceLocation
} from '../../shared/devices';

export function registerDevicesIpc(ctx: MainCtx, getWin: () => BrowserWindow | null) {
  const { wrap, log } = ctx;
  const file = () => path.join(app.getPath('userData'), 'geraete-standort.enc');
  let locations: Record<string, DeviceLocation> = {};

  const loadLocations = () => {
    try {
      if (!fs.existsSync(file()) || !safeStorage.isEncryptionAvailable()) return;
      const j = JSON.parse(safeStorage.decryptString(fs.readFileSync(file())));
      if (j && typeof j === 'object') locations = j as Record<string, DeviceLocation>;
    } catch {
      locations = {};
    }
  };
  const saveLocations = () => {
    if (!safeStorage.isEncryptionAvailable()) return; // ohne Tresor nichts auf die Platte
    try {
      const tmp = file() + '.tmp';
      fs.writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(locations)));
      fs.renameSync(tmp, file());
    } catch (e) {
      log('Geräte: Standort konnte nicht gespeichert werden', e instanceof Error ? e.message : String(e));
    }
  };
  loadLocations();

  // Brücke verdrahten, sobald sie existiert (sie wird in main.ts erzeugt).
  const wired = new WeakSet<PhoneBridge>();
  const wire = (bridge: PhoneBridge) => {
    if (wired.has(bridge)) return;
    wired.add(bridge);
    for (const [id, loc] of Object.entries(locations)) bridge.seedLocation(id, loc);
    bridge.onLocation = (deviceId, loc) => {
      locations[deviceId] = loc;
      saveLocations();
      log('Geräte: Handy-Standort empfangen (nur lokal gespeichert)');
    };
    bridge.onRingLaptop = (deviceName) => {
      log(`Geräte: ${deviceName} lässt den Laptop klingeln`);
      ringLaptopNow();
    };
  };
  const bridge = (): PhoneBridge | null => {
    const b = getActivePhoneBridge();
    if (b) wire(b);
    return b;
  };
  // Auch ohne IPC-Aufruf verdrahten (Handy kann klingeln lassen, bevor das Panel offen war).
  const wireTimer = setInterval(() => bridge(), 5000);
  wireTimer.unref?.();

  const ringLaptopNow = () => {
    shell.beep();
    setTimeout(() => shell.beep(), 450);
    setTimeout(() => shell.beep(), 900);
    const win = getWin();
    if (win && !win.isDestroyed()) {
      win.flashFrame(true);
      win.webContents.send('devices:ringLaptop', { at: Date.now() });
    }
  };

  const laptopInfo = (): DeviceInfo => ({
    id: 'laptop',
    kind: 'laptop',
    name: os.hostname() || 'Dieser Laptop',
    lastSeen: Date.now(),
    connected: true,
    note: 'Dieses Gerät – Jarvis läuft hier.'
  });

  const listDevices = (): DeviceInfo[] => {
    const b = bridge();
    const out: DeviceInfo[] = [laptopInfo()];
    if (!b) return out;
    const running = b.status().running;
    for (const d of b.devices()) {
      const loc = b.deviceLocation(d.id) ?? locations[d.id];
      out.push({
        id: d.id,
        kind: 'handy',
        name: d.name,
        lastSeen: d.lastSeen,
        connected: running && b.isDeviceActive(d.id),
        ...(loc ? { location: loc } : {}),
        note: !running
          ? 'Handy-Brücke ist aus.'
          : d.web
            ? 'Über die Handy-Seite im Browser (Tailscale).'
            : 'Über die Jarvis-App im Heim-WLAN.'
      });
    }
    return out;
  };

  const bestPhone = (): DeviceInfo | null => {
    const phones = listDevices().filter((d) => d.kind === 'handy');
    if (!phones.length) return null;
    return phones.find((d) => d.connected) ?? [...phones].sort((a, b) => b.lastSeen - a.lastSeen)[0];
  };

  ipcMain.handle('devices:list', () => wrap(() => listDevices()));

  ipcMain.handle('devices:find', (_e, device: unknown) =>
    wrap(() => {
      const kind: DeviceKind = device === 'laptop' ? 'laptop' : 'handy';
      if (kind === 'laptop') return findAnswerText(laptopInfo());
      const phone = bestPhone();
      if (!phone) {
        return 'Es ist noch kein Handy gekoppelt. Schalte die Handy-Brücke ein („Handy verbinden“) und koppel das Handy einmal mit dem Code vom Laptop.';
      }
      return findAnswerText(phone);
    })
  );

  ipcMain.handle('devices:ring', (_e, device: unknown) =>
    wrap(() => {
      const kind: DeviceKind = device === 'laptop' ? 'laptop' : 'handy';
      if (kind === 'laptop') {
        ringLaptopNow();
        return LAPTOP_RING_TEXT;
      }
      const b = bridge();
      if (!b || !b.status().running) return RING_OFFLINE_TEXT;
      const r = b.ringPhone();
      log(r.ok ? 'Geräte: Handy-Klingeln geschickt' : 'Geräte: Handy-Klingeln nicht möglich (nicht verbunden)');
      return r.text;
    })
  );

  log('Geräte: Finden/Klingeln bereit (Handy über die Handy-Brücke, Standort nur lokal)');
  // Für Tests/Diagnose: Statustext ohne IPC
  return { listDevices, statusText: (d: DeviceInfo) => formatDeviceStatus(d), laptopOfflineText: LAPTOP_RING_OFFLINE_TEXT };
}
