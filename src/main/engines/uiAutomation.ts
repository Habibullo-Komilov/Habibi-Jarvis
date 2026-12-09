// 0.80: Programme bedienen über die Windows-Bedienhilfe (UI Automation, eingebaut in Windows – kein Download).
// Läuft über Windows PowerShell (ARM64 nativ). Eingaben gehen nur als Umgebungsvariablen hinein (keine Befehls-Einschleusung).
// Geklickt wird erst nach Freigabe in der Oberfläche; hier wird JEDER Klick noch einmal geprüft (Sperrliste, Fenster, Handsteuerung).
import { execFile } from 'node:child_process';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { matchUiItem, uiApp, uiBlockReason, uiWindowBlocked, type UiItem } from '../../shared/uiControl';

const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$procs = $env:JARVIS_UIA_PROCS -split ','
$cls = $env:JARVIS_UIA_CLASS
$mode = $env:JARVIS_UIA_MODE
$A = [System.Windows.Automation.AutomationElement]
$T = [System.Windows.Automation.TreeScope]
$C = [System.Windows.Automation.ControlType]
$pids = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $procs -contains $_.ProcessName.ToLower() } | ForEach-Object { $_.Id })
$wins = @($A::RootElement.FindAll($T::Children, [System.Windows.Automation.Condition]::TrueCondition) | Where-Object { ($pids -contains $_.Current.ProcessId) -and $_.Current.Name -and (-not $cls -or $_.Current.ClassName -eq $cls) })
if (-not $wins.Count) { '{"error":"nowindow"}'; exit }
$w = $wins[0]
$types = @($C::Button, $C::MenuItem, $C::TabItem, $C::Hyperlink, $C::ListItem, $C::TreeItem, $C::SplitButton, $C::CheckBox, $C::RadioButton)
$all = $w.FindAll($T::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
$out = New-Object System.Collections.ArrayList
foreach ($e in $all) {
  $c = $e.Current
  if (-not $c.Name -or $c.IsOffscreen -or $c.IsPassword -or ($types -notcontains $c.ControlType)) { continue }
  $id = ($e.GetRuntimeId() -join '.')
  if ($mode -eq 'invoke') {
    if ($id -ne $env:JARVIS_UIA_ID) { continue }
    if ($c.Name -ne $env:JARVIS_UIA_NAME) { '{"error":"changed"}'; exit }
    try { [void]$w.SetFocus() } catch {}
    $p = $null
    if ($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $p.Invoke(); '{"ok":"invoke"}'; exit }
    if ($e.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$p)) { $p.Select(); '{"ok":"select"}'; exit }
    if ($e.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$p)) { $p.Expand(); '{"ok":"expand"}'; exit }
    if ($e.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$p)) { $p.Toggle(); '{"ok":"toggle"}'; exit }
    '{"error":"nopattern"}'; exit
  }
  [void]$out.Add([ordered]@{ id = $id; name = $c.Name; type = $c.ControlType.ProgrammaticName.Replace('ControlType.', ''); on = $c.IsEnabled })
  if ($out.Count -ge 400) { break }
}
if ($mode -eq 'invoke') { '{"error":"gone"}'; exit }
[ordered]@{ title = $w.Current.Name; items = $out } | ConvertTo-Json -Depth 4 -Compress
`;

const ENCODED = Buffer.from(SCRIPT, 'utf16le').toString('base64');

function runUia(env: Record<string, string>): Promise<any> {
  return new Promise((resolve) =>
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', ENCODED],
      { windowsHide: true, timeout: 30_000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, ...env }, encoding: 'utf8' },
      (err, stdout) => {
        if (err) return resolve({ error: (err as { killed?: boolean }).killed ? 'timeout' : 'failed' });
        try {
          resolve(JSON.parse(String(stdout).trim().split(/\r?\n/).pop() || '{}'));
        } catch {
          resolve({ error: 'failed' });
        }
      }
    )
  );
}

export interface UiScan {
  title: string;
  items: UiItem[];
}

const ERR: Record<string, string> = {
  nowindow: 'ist gerade nicht offen. Öffne es zuerst, dann kann ich darin klicken.',
  timeout: 'antwortet zu langsam.',
  failed: 'konnte ich nicht auslesen.',
  changed: 'hat sich verändert – der Knopf heißt jetzt anders. Sag es bitte noch einmal.',
  gone: 'hat den Knopf nicht mehr – vielleicht hat sich das Fenster verändert. Sag es bitte noch einmal.',
  nopattern: 'lässt diesen Knopf nicht über die Bedienhilfe klicken. Klick ihn bitte selbst.'
};

export function registerUiIpc(ctx: MainCtx, handActive: () => boolean) {
  const { log } = ctx;
  async function scan(appWord: string): Promise<{ ok: boolean; error?: string; value?: UiScan; label?: string }> {
    const app = uiApp(String(appWord ?? ''));
    if (!app) return { ok: false, error: 'Dieses Programm darf ich nicht bedienen.' };
    const r = await runUia({ JARVIS_UIA_MODE: 'scan', JARVIS_UIA_PROCS: app.procs.join(','), JARVIS_UIA_CLASS: app.windowClass ?? '', JARVIS_UIA_ID: '', JARVIS_UIA_NAME: '' });
    if (r.error) return { ok: false, error: `${app.label} ${ERR[r.error] ?? ERR.failed}` };
    const title = typeof r.title === 'string' ? r.title.slice(0, 200) : '';
    if (uiWindowBlocked(title)) return { ok: false, error: 'In Anmelde-, Passwort- oder Bezahl-Fenstern klicke ich nichts. Das machst du bitte selbst.' };
    const items: UiItem[] = (Array.isArray(r.items) ? r.items : r.items ? [r.items] : [])
      .filter((x: any) => x && typeof x.id === 'string' && typeof x.name === 'string')
      .map((x: any) => ({ id: x.id, name: x.name.slice(0, 120), type: String(x.type ?? ''), on: x.on !== false }));
    log(`Programme bedienen: ${app.label} gelesen (${items.length} Elemente)`);
    return { ok: true, value: { title, items }, label: app.label };
  }

  ipcMain.handle('ui:scan', (_e, appWord: unknown) => scan(String(appWord ?? '')));
  ipcMain.handle('ui:find', async (_e, appWord: unknown, target: unknown) => {
    const s = await scan(String(appWord ?? ''));
    if (!s.ok || !s.value) return s;
    const m = matchUiItem(s.value.items, String(target ?? ''));
    return { ok: true, label: s.label, value: { title: s.value.title, match: m ? { ...m.item, blocked: uiBlockReason(m.item), alternatives: m.alternatives } : null } };
  });
  ipcMain.handle('ui:click', async (_e, appWord: unknown, id: unknown, name: unknown) => {
    if (handActive()) return { ok: false, error: 'Bitte zuerst die Handsteuerung ausschalten – Freigaben nie per Geste.' };
    if (typeof id !== 'string' || typeof name !== 'string' || !/^[\d.-]{1,80}$/.test(id)) return { ok: false, error: 'Ungültig.' };
    // erneut lesen und alles noch einmal prüfen – die Oberfläche allein reicht nicht
    const s = await scan(String(appWord ?? ''));
    if (!s.ok || !s.value) return s;
    const it = s.value.items.find((x) => x.id === id && x.name === name);
    if (!it) return { ok: false, error: `${s.label} ${ERR.gone}` };
    const block = uiBlockReason(it);
    if (block) return { ok: false, error: block };
    const app = uiApp(String(appWord))!;
    const r = await runUia({ JARVIS_UIA_MODE: 'invoke', JARVIS_UIA_PROCS: app.procs.join(','), JARVIS_UIA_CLASS: app.windowClass ?? '', JARVIS_UIA_ID: id, JARVIS_UIA_NAME: name });
    if (r.error) return { ok: false, error: `${app.label} ${ERR[r.error] ?? ERR.failed}` };
    log(`Programme bedienen: in ${app.label} geklickt (${r.ok}) – Freigabe des Inhabers`);
    return { ok: true, value: String(r.ok) };
  });
}
