// Windows-Helfer: ein kleines PowerShell-Programm im Hintergrund (nur eingebaute Windows-Funktionen aus user32.dll).
// Kann: vorderes Fenster melden, sichtbare Fenster auflisten, ein Fenster nach vorne holen, Strg+C / Strg+V drücken.
// Es drückt NIE andere Tasten (kein Enter, kein Senden) und prüft vor jedem Tastendruck, ob das richtige Fenster vorne ist.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WinInfo } from '../shared/textactions';

export const WINHELPER_PS = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class JW {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, int dx, int dy, int data, UIntPtr extra);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  public static IntPtr RootAt(int x, int y) { var p = new POINT(); p.X = x; p.Y = y; return GetAncestor(WindowFromPoint(p), 2); }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  public static string Title(IntPtr h) { var sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }
  public static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  public static List<IntPtr> Tops() {
    var l = new List<IntPtr>();
    EnumWindows((h, x) => { if (IsWindowVisible(h) && GetWindow(h, 4) == IntPtr.Zero && Title(h).Length > 0) l.Add(h); return true; }, IntPtr.Zero);
    return l;
  }
  public static bool Focus(IntPtr h) {
    if (!IsWindow(h)) return false;
    if (IsIconic(h)) ShowWindow(h, 9);
    uint dummy;
    uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), out dummy);
    uint me = GetCurrentThreadId();
    bool att = fgThread != me && AttachThreadInput(me, fgThread, true);
    BringWindowToTop(h); SetForegroundWindow(h);
    if (att) AttachThreadInput(me, fgThread, false);
    return GetForegroundWindow() == h;
  }
  public static void Combo(byte k) {
    keybd_event(0x11, 0, 0, UIntPtr.Zero); keybd_event(k, 0, 0, UIntPtr.Zero);
    keybd_event(k, 0, 2, UIntPtr.Zero); keybd_event(0x11, 0, 2, UIntPtr.Zero);
  }
}
"@
# Echte Bildschirm-Pixel (sonst stimmen die Mauspositionen bei 150 % Skalierung nicht)
try { [JW]::SetProcessDpiAwarenessContext([IntPtr](-4)) | Out-Null } catch {}
function Info([IntPtr]$h) {
  $procId = [JW]::Pid($h); $name = ''
  try { $name = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch {}
  @{ hwnd = [int64]$h; title = [JW]::Title($h); proc = $name; pid = [int64]$procId }
}
function Reply($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)); [Console]::Out.Flush() }
Reply @{ ready = $true }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $r = @{}
  try {
    $q = $line | ConvertFrom-Json
    $r.id = $q.id
    switch ($q.cmd) {
      'fg' { $r.win = Info([JW]::GetForegroundWindow()) }
      'windows' { $r.list = @([JW]::Tops() | Select-Object -First 60 | ForEach-Object { Info $_ }) }
      'focus' { $h = [IntPtr][int64]$q.hwnd; $r.ok = [JW]::Focus($h); Start-Sleep -Milliseconds 150; $r.fg = [int64][JW]::GetForegroundWindow() }
      'keys' {
        $h = [IntPtr][int64]$q.hwnd
        if ([JW]::GetForegroundWindow() -ne $h) { [JW]::Focus($h) | Out-Null; Start-Sleep -Milliseconds 200 }
        if ([JW]::GetForegroundWindow() -ne $h) { $r.ok = $false; $r.error = 'Fenster ist nicht vorne' }
        else {
          $k = if ($q.combo -eq 'v') { 0x56 } elseif ($q.combo -eq 'c') { 0x43 } else { 0 }
          if ($k -eq 0) { $r.ok = $false; $r.error = 'Taste nicht erlaubt' } else { [JW]::Combo([byte]$k); $r.ok = $true }
        }
      }
      'mouse' {
        $x = [int]$q.x; $y = [int]$q.y
        switch ($q.op) {
          'move' { [JW]::SetCursorPos($x, $y) | Out-Null; $r.ok = $true }
          'up' { [JW]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero); $r.ok = $true }
          'scroll' { [JW]::mouse_event(0x0800, 0, 0, [int]$q.dy, [UIntPtr]::Zero); $r.ok = $true }
          default {
            # down / click: erst prüfen, in welches Fenster geklickt würde (Sperrliste)
            [JW]::SetCursorPos($x, $y) | Out-Null
            $t = [JW]::Title([JW]::RootAt($x, $y))
            if ($q.block -and $t -match $q.block) { $r.ok = $false; $r.blocked = $t }
            else {
              [JW]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
              if ($q.op -eq 'click') { Start-Sleep -Milliseconds 30; [JW]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero) }
              $r.ok = $true; $r.title = $t
            }
          }
        }
      }
      'gkey' {
        # Handsteuerung: Enter (Bestätigen) oder Zurück – nicht in geschützte Fenster (Sperrliste)
        $t = [JW]::Title([JW]::GetForegroundWindow())
        # unbekanntes Ziel (kein Fenster / ohne Titel) oder gesperrtes Fenster → keine Taste
        if ([string]::IsNullOrWhiteSpace($t)) { $r.ok = $false; $r.blocked = '(kein Fenster vorne)' }
        elseif ($t -match 'Sperrbildschirm|Lock ?screen|Anmeldebildschirm|Windows-Sicherheit|Windows Security|Benutzerkontensteuerung') { $r.ok = $false; $r.blocked = $t }
        elseif ($q.block -and $t -match $q.block) { $r.ok = $false; $r.blocked = $t }
        else {
          $vk = if ($q.key -eq 'enter') { 0x0D } elseif ($q.key -eq 'back') { 0xA6 } else { 0 }
          if ($vk -eq 0) { $r.ok = $false; $r.error = 'Taste nicht erlaubt' }
          else { [JW]::keybd_event([byte]$vk, 0, 0, [UIntPtr]::Zero); [JW]::keybd_event([byte]$vk, 0, 2, [UIntPtr]::Zero); $r.ok = $true; $r.title = $t }
        }
      }
      'dstats' {
        # Jarvis-Desktop: Netzwerk (Bytes gesamt) und Papierkorb (Anzahl, Größe) – nur lesen
        $net = Get-NetAdapterStatistics -ErrorAction SilentlyContinue | Measure-Object -Property ReceivedBytes, SentBytes -Sum
        $r.rx = [int64]($net | Where-Object Property -eq 'ReceivedBytes').Sum
        $r.tx = [int64]($net | Where-Object Property -eq 'SentBytes').Sum
        $ns = (New-Object -ComObject Shell.Application).Namespace(10)
        $items = @($ns.Items())
        $r.binCount = $items.Count
        $sum = [int64]0; foreach ($it in $items) { try { $sum += [int64]$it.ExtendedProperty('Size') } catch {} }
        $r.binBytes = $sum
        $r.ok = $true
      }
      'media' {
        # Medientasten: nur diese festen Tasten
        $vk = switch ($q.key) { 'play' { 0xB3 } 'next' { 0xB0 } 'prev' { 0xB1 } 'volup' { 0xAF } 'voldown' { 0xAE } 'mute' { 0xAD } default { 0 } }
        if ($vk -eq 0) { $r.ok = $false; $r.error = 'Taste nicht erlaubt' }
        else { [JW]::keybd_event([byte]$vk, 0, 0, [UIntPtr]::Zero); [JW]::keybd_event([byte]$vk, 0, 2, [UIntPtr]::Zero); $r.ok = $true }
      }
      'emptybin' {
        # Nur nach Freigabe-Karte (wird im Hauptprozess geprüft)
        Clear-RecycleBin -Force -ErrorAction SilentlyContinue
        $r.ok = $true
      }
      'zoom' {
        # Schritt b (nur wenn in den Einstellungen eingeschaltet): Strg+Mausrad im Fenster vorne – nicht in geschützte Fenster
        $t = [JW]::Title([JW]::GetForegroundWindow())
        $n = [int]$q.steps
        if ([string]::IsNullOrWhiteSpace($t)) { $r.ok = $false; $r.blocked = '(kein Fenster vorne)' }
        elseif ($t -match 'Sperrbildschirm|Lock ?screen|Anmeldebildschirm|Windows-Sicherheit|Windows Security|Benutzerkontensteuerung') { $r.ok = $false; $r.blocked = $t }
        elseif ($q.block -and $t -match $q.block) { $r.ok = $false; $r.blocked = $t }
        elseif ($n -lt -5 -or $n -gt 5 -or $n -eq 0) { $r.ok = $false; $r.error = 'ungültig' }
        else {
          [JW]::keybd_event([byte]0x11, 0, 0, [UIntPtr]::Zero)
          try { for ($i = 0; $i -lt [Math]::Abs($n); $i++) { [JW]::mouse_event(0x0800, 0, 0, [int](120 * [Math]::Sign($n)), [UIntPtr]::Zero); Start-Sleep -Milliseconds 15 } }
          finally { [JW]::keybd_event([byte]0x11, 0, 2, [UIntPtr]::Zero) }
          $r.ok = $true; $r.title = $t
        }
      }
      default { $r.error = 'unbekannt' }
    }
  } catch { $r.error = $_.Exception.Message }
  Reply $r
}
`;

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };

export class WinHelper {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private buf = '';
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private ready: Promise<void> | null = null;

  constructor(
    private log: (...a: unknown[]) => void = () => undefined,
    private scriptPath = path.join(process.env.LOCALAPPDATA ?? os.tmpdir(), 'HabibiJarvis', 'winhelper.ps1'),
    private spawnFn: (cmd: string, args: string[]) => ChildProcessWithoutNullStreams = (cmd, args) => spawn(cmd, args, { windowsHide: true })
  ) {}

  private start() {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => {
      try {
        fs.mkdirSync(path.dirname(this.scriptPath), { recursive: true });
        // UTF-8 MIT BOM, damit Windows PowerShell 5 die Umlaute richtig liest
        const want = '﻿' + WINHELPER_PS;
        if (!fs.existsSync(this.scriptPath) || fs.readFileSync(this.scriptPath, 'utf8') !== want) fs.writeFileSync(this.scriptPath, want, 'utf8');
      } catch (e) {
        reject(e as Error);
        return;
      }
      const p = this.spawnFn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.scriptPath]);
      this.proc = p;
      this.buf = '';
      const failStart = setTimeout(() => reject(new Error('Windows-Helfer startet nicht.')), 20_000);
      p.stdout.setEncoding('utf8');
      p.stdout.on('data', (d: string) => {
        this.buf += d;
        let nl: number;
        while ((nl = this.buf.indexOf('\n')) >= 0) {
          const line = this.buf.slice(0, nl).trim();
          this.buf = this.buf.slice(nl + 1);
          if (!line) continue;
          let m: any;
          try {
            m = JSON.parse(line);
          } catch {
            continue;
          }
          if (m.ready) {
            clearTimeout(failStart);
            resolve();
            continue;
          }
          const job = this.pending.get(m.id);
          if (!job) continue;
          this.pending.delete(m.id);
          clearTimeout(job.timer);
          if (m.error && m.ok === undefined && !m.win && !m.list) job.reject(new Error(m.error));
          else job.resolve(m);
        }
      });
      p.stderr.on('data', (d: Buffer) => this.log('Windows-Helfer:', String(d).slice(0, 200)));
      const dead = (why: string) => {
        if (this.proc !== p) return;
        this.proc = null;
        this.ready = null;
        clearTimeout(failStart);
        reject(new Error(why));
        for (const [, j] of this.pending) {
          clearTimeout(j.timer);
          j.reject(new Error(why));
        }
        this.pending.clear();
      };
      p.on('exit', (code) => dead(`Windows-Helfer beendet (Code ${code}).`));
      p.on('error', (e) => dead(`Windows-Helfer konnte nicht starten: ${e.message}`));
    });
    return this.ready;
  }

  private async request(cmd: object, timeoutMs = 8000): Promise<any> {
    await this.start();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Windows-Helfer antwortet nicht.'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.proc!.stdin.write(JSON.stringify({ id, ...cmd }) + '\n');
    });
  }

  async foreground(): Promise<WinInfo & { pid: number }> {
    return (await this.request({ cmd: 'fg' })).win;
  }
  async windows(): Promise<(WinInfo & { pid: number })[]> {
    const r = await this.request({ cmd: 'windows' });
    return Array.isArray(r.list) ? r.list : r.list ? [r.list] : [];
  }
  async focus(hwnd: number): Promise<boolean> {
    const r = await this.request({ cmd: 'focus', hwnd });
    return r.ok === true && Number(r.fg) === hwnd;
  }
  /** Strg+C oder Strg+V – nur wenn das Fenster wirklich vorne ist */
  async keys(hwnd: number, combo: 'c' | 'v'): Promise<{ ok: boolean; error?: string }> {
    const r = await this.request({ cmd: 'keys', hwnd, combo });
    return { ok: r.ok === true, error: r.error };
  }

  /** Maus: Zeiger setzen, Klick, Taste runter/hoch, Scrollen. Klick/Taste runter wird in gesperrten Fenstern verweigert. */
  async mouse(op: 'move' | 'down' | 'up' | 'click' | 'scroll', x: number, y: number, dy = 0, block?: string): Promise<{ ok: boolean; blocked?: string }> {
    const r = await this.request({ cmd: 'mouse', op, x: Math.round(x), y: Math.round(y), dy: Math.round(dy), block });
    return { ok: r.ok === true, blocked: r.blocked };
  }
  /** Handsteuerung: Enter oder „Zurück“ (Browser/Explorer) an das vordere Fenster – nicht bei gesperrten Fenstern */
  /** Jarvis-Desktop: Netzwerk-Bytes und Papierkorb (nur lesen) */
  async desktopStats(): Promise<{ rx: number; tx: number; binCount: number; binBytes: number } | null> {
    const r = await this.request({ cmd: 'dstats' });
    return r.ok ? { rx: Number(r.rx) || 0, tx: Number(r.tx) || 0, binCount: Number(r.binCount) || 0, binBytes: Number(r.binBytes) || 0 } : null;
  }
  /** Jarvis-Desktop: Medientaste */
  async mediaKey(key: 'play' | 'next' | 'prev' | 'volup' | 'voldown' | 'mute'): Promise<boolean> {
    return (await this.request({ cmd: 'media', key })).ok === true;
  }
  /** Papierkorb leeren – NUR nach Freigabe-Karte aufrufen */
  async emptyRecycleBin(): Promise<boolean> {
    return (await this.request({ cmd: 'emptybin' })).ok === true;
  }

  /** Schritt b: Strg+Mausrad im Fenster vorne (steps −5…5, positiv = größer) */
  async ctrlZoom(steps: number, block?: string): Promise<{ ok: boolean; blocked?: string }> {
    const n = Math.max(-5, Math.min(5, Math.round(steps)));
    if (!n) return { ok: false };
    const r = await this.request({ cmd: 'zoom', steps: n, block });
    return { ok: r.ok === true, blocked: r.blocked };
  }

  async gestureKey(key: 'enter' | 'back', block?: string): Promise<{ ok: boolean; blocked?: string; title?: string }> {
    const r = await this.request({ cmd: 'gkey', key, block });
    return { ok: r.ok === true, blocked: r.blocked, title: r.title };
  }
  /** Zeiger bewegen ohne auf die Antwort zu warten (bis zu 30-mal pro Sekunde) */
  moveFast(x: number, y: number) {
    if (!this.proc) {
      void this.start().catch(() => undefined);
      return;
    }
    try {
      this.proc.stdin.write(JSON.stringify({ id: 0, cmd: 'mouse', op: 'move', x: Math.round(x), y: Math.round(y) }) + '\n');
    } catch {
      /* Helfer weg */
    }
  }

  dispose() {
    const p = this.proc;
    this.proc = null;
    this.ready = null;
    try {
      p?.stdin.end();
      p?.kill();
    } catch {
      /* egal */
    }
  }
}
