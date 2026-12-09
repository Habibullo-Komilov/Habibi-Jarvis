// 0.84: Sicherheits-Check (nur lesen) und Betrugs-Check. Windows PowerShell ohne Administrator-Rechte, keine Änderung an Windows.
import { execFile } from 'node:child_process';
import { clipboard, ipcMain, shell } from 'electron';
import type { MainCtx } from './context';
import { cleanSecRaw, evaluateSecurity, securitySummary } from '../../shared/securityCheck';
import { combineLevel, parseAiVerdict, SCAM_SYSTEM, scamRules, scamUserText, type ScamLevel } from '../../shared/scamCheck';

const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$o = [ordered]@{}
try { $m = Get-MpComputerStatus; $o.defender = @{ av = [bool]$m.AntivirusEnabled; rt = [bool]$m.RealTimeProtectionEnabled; sigAge = [int]$m.AntivirusSignatureAge } } catch { $o.defender = $null }
try { $o.avProducts = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntivirusProduct | ForEach-Object { @{ name = [string]$_.displayName; state = [int]$_.productState } }) } catch { $o.avProducts = @() }
try { $f = @(Get-NetFirewallProfile); $on = { param($n) [string](($f | Where-Object { $_.Name -eq $n }).Enabled) -eq 'True' }; $o.fw = @{ domain = (& $on 'Domain'); private = (& $on 'Private'); public = (& $on 'Public') } } catch { $o.fw = $null }
try { $s = (New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher(); $n = $s.GetTotalHistoryCount(); $h = $null; if ($n -gt 0) { $h = $s.QueryHistory(0, [Math]::Min(50, $n)) | Where-Object { $_.ResultCode -eq 2 } | Sort-Object Date -Descending | Select-Object -First 1 }; $o.updDays = if ($h) { [int][Math]::Floor(((Get-Date) - $h.Date).TotalDays) } else { $null } } catch { $o.updDays = $null }
try { $o.uac = [int](Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System').EnableLUA } catch { $o.uac = $null }
try { $b = (New-Object -ComObject Shell.Application).NameSpace($env:SystemDrive + '\').Self.ExtendedProperty('System.Volume.BitLockerProtection'); $o.bitlocker = if ($null -ne $b) { [int]$b } else { $null } } catch { $o.bitlocker = $null }
$o | ConvertTo-Json -Compress -Depth 4
`;
const ENCODED = Buffer.from(SCRIPT, 'utf16le').toString('base64');

function runCheck(): Promise<unknown> {
  return new Promise((resolve) =>
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', ENCODED],
      { windowsHide: true, timeout: 45_000, maxBuffer: 1024 * 1024, encoding: 'utf8' },
      (err, stdout) => {
        if (err && !stdout) return resolve({ error: (err as { killed?: boolean }).killed ? 'timeout' : 'failed' });
        try {
          resolve(JSON.parse(String(stdout).trim().split(/\r?\n/).pop() || '{}'));
        } catch {
          resolve({ error: 'failed' });
        }
      }
    )
  );
}

/** feste Ziele – keine Adresse aus der Oberfläche */
const OPEN: Record<string, string> = { defender: 'windowsdefender:', update: 'ms-settings:windowsupdate' };

type AskPrivate = (system: string, user: string) => Promise<{ text: string; where: 'offline' | 'online' }>;

export function registerSecurityIpc(ctx: MainCtx, askPrivate: AskPrivate) {
  const { wrap, log } = ctx;

  ipcMain.handle('security:check', () =>
    wrap(async () => {
      const t0 = Date.now();
      const raw = (await runCheck()) as Record<string, unknown>;
      if (raw && typeof raw === 'object' && 'error' in raw && Object.keys(raw).length === 1)
        throw new Error(raw.error === 'timeout' ? 'Windows hat zu lange gebraucht. Bitte gleich noch einmal versuchen.' : 'Windows hat die Sicherheitsdaten nicht geliefert.');
      const items = evaluateSecurity(cleanSecRaw(raw));
      const sum = securitySummary(items);
      log(`Sicherheits-Check: ${items.map((i) => `${i.key}=${i.status}`).join(' ')} in ${Date.now() - t0} ms`);
      return { items, ...sum };
    })
  );

  ipcMain.handle('security:open', (_e, which: unknown) => {
    const url = typeof which === 'string' ? OPEN[which] : undefined;
    if (!url) return false;
    if (process.env.JARVIS_SMOKE === '1') log(`Testmodus: würde öffnen ${url}`);
    else void shell.openExternal(url);
    return true;
  });

  // Betrugs-Check: feste Regeln sofort, dann KI (bevorzugt offline). Die Nachricht wird nur als Daten behandelt.
  ipcMain.handle('scam:check', (_e, textRaw: unknown, useAi: unknown) =>
    wrap(async () => {
      const text = typeof textRaw === 'string' ? textRaw.replace(/\r\n?/g, '\n').trim().slice(0, 8000) : '';
      if (text.length < 5) throw new Error('Bitte füge zuerst die Nachricht ein.');
      const t0 = Date.now();
      const rules = scamRules(text);
      let ai: { level: ScamLevel; reason: string; tip: string; where: 'offline' | 'online' } | null = null;
      if (useAi !== false) {
        try {
          const r = await askPrivate(SCAM_SYSTEM, scamUserText(text));
          const v = parseAiVerdict(r.text);
          if (v) ai = { ...v, where: r.where };
        } catch (e) {
          log('Betrugs-Check: KI nicht erreichbar –', e instanceof Error ? e.message : String(e));
        }
      }
      const level = combineLevel(rules.level, ai?.level ?? null);
      // Inhalt der Nachricht nie ins Protokoll – nur das Ergebnis
      log(`Betrugs-Check: Regeln=${rules.level} (${rules.signs.length} Zeichen, ${rules.links.length} Links) KI=${ai ? `${ai.level}/${ai.where}` : '-'} → ${level} in ${Date.now() - t0} ms`);
      return { ...rules, level, ai };
    })
  );

  // „Aus Zwischenablage einfügen“ – nur auf Klick
  ipcMain.handle('scam:clipboard', async () => String(await clipboard.readText()).slice(0, 8000));
}
