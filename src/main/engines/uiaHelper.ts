// 0.96 (Phase 3B): Client zum FlaUI-UIA-Helfer (C#, tools\uia-helper\JarvisUiaHelper.exe).
// „Klicke auf <Name>“: Element per Name im vordersten Fenster suchen → Freigabe-Karte → klicken → Ergebnis zurücklesen.
// Sperrliste (Bank/Passwort) und Fenster-Prüfung gelten unverändert; ohne Helfer ehrlich „nicht ausgeführt“.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { parseUiaResponse, uiaRequestLine, uiaResultText, type UiaRequest, type UiaResponse } from '../../shared/uiaProtocol';
import { uiBlockReason, uiWindowBlocked } from '../../shared/uiControl';

export function uiaHelperExe(): string {
  return path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis', 'tools', 'uia-helper', 'JarvisUiaHelper.exe');
}

export class UiaHelperClient {
  private proc: ChildProcess | null = null;
  private buffer = '';
  private pending = new Map<string, (r: UiaResponse) => void>();
  private seq = 0;

  constructor(private exe: () => string = uiaHelperExe, private log: (...a: unknown[]) => void = () => undefined) {}

  available(): boolean {
    return fs.existsSync(this.exe());
  }

  private ensure(): boolean {
    if (this.proc && !this.proc.killed) return true;
    if (!this.available()) return false;
    try {
      const p = spawn(this.exe(), [], { windowsHide: true });
      this.proc = p;
      this.buffer = '';
      p.stdout?.on('data', (d: Buffer) => {
        this.buffer += d.toString('utf8');
        let idx: number;
        while ((idx = this.buffer.indexOf('\n')) >= 0) {
          const line = this.buffer.slice(0, idx);
          this.buffer = this.buffer.slice(idx + 1);
          const resp = parseUiaResponse(line);
          if (resp) {
            const resolve = this.pending.get(resp.id);
            if (resolve) {
              this.pending.delete(resp.id);
              resolve(resp);
            }
          }
        }
      });
      p.on('close', () => {
        this.proc = null;
        for (const [, resolve] of this.pending) resolve({ id: 'x', status: 'failed', detail: 'Helfer beendet' });
        this.pending.clear();
      });
      p.on('error', () => {
        this.proc = null;
      });
      return true;
    } catch {
      return false;
    }
  }

  async ask(req: Omit<UiaRequest, 'id'>, timeoutMs = 15_000): Promise<UiaResponse> {
    if (!this.ensure()) return { id: '0', status: 'failed', detail: 'UIA-Helfer ist nicht installiert' };
    const id = `u${++this.seq}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ id, status: 'unverified', detail: 'Helfer antwortet nicht rechtzeitig' });
      }, timeoutMs);
      this.pending.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      this.proc?.stdin?.write(uiaRequestLine({ ...req, id }) + '\n');
    });
  }

  dispose() {
    this.proc?.kill();
    this.proc = null;
  }
}

export function registerUiaHelperIpc(ctx: MainCtx) {
  const { wrap, log } = ctx;
  const client = new UiaHelperClient(undefined, log);
  let pendingClick: { name: string; window: string } | null = null;

  ipcMain.handle('uia:status', () => ({ available: client.available() }));

  /** Schritt 1: Element suchen (noch kein Klick) → Freigabe-Karte in der Oberfläche */
  ipcMain.handle('uia:find', (_e, name: unknown) =>
    wrap(async () => {
      if (typeof name !== 'string' || !name.trim()) throw new Error('Bitte einen Knopf-Namen nennen.');
      const target = name.trim().slice(0, 60);
      const blocked = uiBlockReason({ name: target, on: true });
      if (blocked) return { ok: false, text: `Nicht ausgeführt: ${blocked}` };
      if (!client.available()) return { ok: false, text: 'Nicht ausgeführt: Der UIA-Helfer ist nicht installiert. Ich lasse die vorhandene Steuerung unverändert.' };
      const wins = await client.ask({ cmd: 'listWindows' });
      const front = wins.windows?.[0] ?? '';
      if (front && uiWindowBlocked(front)) return { ok: false, text: 'Nicht ausgeführt: Dieses Fenster ist geschützt (Anmelden/Passwort/Bank).' };
      const found = await client.ask({ cmd: 'find', name: target });
      if (found.status !== 'done') return { ok: false, text: `Nicht ausgeführt: „${target}“ habe ich im vordersten Fenster nicht gefunden.` };
      pendingClick = { name: target, window: front };
      log(`UIA: „${found.found || target}“ gefunden – warte auf Freigabe`);
      return { ok: true, found: found.found || target, window: front, card: `Ich habe „${found.found || target}“ gefunden${front ? ` im Fenster „${front}“` : ''}. Soll ich darauf klicken?` };
    })
  );

  /** Schritt 2: erst nach Freigabe-Klick in der Oberfläche ausführen */
  ipcMain.handle('uia:click', () =>
    wrap(async () => {
      if (!pendingClick) throw new Error('Es wartet kein Klick auf Freigabe.');
      const { name, window } = pendingClick;
      pendingClick = null;
      if (window && uiWindowBlocked(window)) return { text: 'Nicht ausgeführt: Dieses Fenster ist geschützt (Anmelden/Passwort/Bank).', status: 'failed' };
      const resp = await client.ask({ cmd: 'click', name });
      log(`UIA: Klick auf „${name}“ → ${resp.status}`);
      return { text: uiaResultText(resp, name), status: resp.status };
    })
  );

  ipcMain.handle('uia:cancel', () => {
    pendingClick = null;
  });

  return client;
}
