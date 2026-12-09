// Windows-Suche abfragen (Windows-Suchindex über ADODB, per festem PowerShell-Skript).
// Die SQL-Abfrage kommt nur über eine Umgebungsvariable herein und enthält nur geprüfte Zeichen (shared/docsearch.ts).
// Alles bleibt auf dem Laptop.
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { buildSearchSql, urlToPath, type DocHit, type DocQuery } from '../shared/docsearch';

const SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$c = New-Object -ComObject ADODB.Connection
$c.Open("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';")
$rs = New-Object -ComObject ADODB.Recordset
$rs.Open($env:JARVIS_SEARCH_SQL, $c)
$out = @()
while (-not $rs.EOF) {
  $d = $rs.Fields.Item('System.DateModified').Value
  $out += [pscustomobject]@{ u = $rs.Fields.Item('System.ItemUrl').Value; n = $rs.Fields.Item('System.ItemName').Value; d = $(if ($d) { ([datetime]$d).ToString('o') } else { '' }); e = $rs.Fields.Item('System.FileExtension').Value }
  $rs.MoveNext()
}
$rs.Close(); $c.Close()
ConvertTo-Json -InputObject @($out) -Compress
`;

export type RunSearch = (sql: string) => Promise<string>;

/** Standard: PowerShell (in Windows enthalten) */
export const powershellSearch: RunSearch = (sql) =>
  new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT], {
      env: { ...process.env, JARVIS_SEARCH_SQL: sql },
      windowsHide: true
    });
    let out = '';
    let err = '';
    ps.stdout.on('data', (d) => (out += d.toString('utf8')));
    ps.stderr.on('data', (d) => (err += d.toString('utf8')));
    const timer = setTimeout(() => {
      ps.kill();
      reject(new Error('Die Windows-Suche hat zu lange gebraucht.'));
    }, 15_000);
    ps.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    ps.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out.trim());
      else reject(new Error('Die Windows-Suche ist nicht verfügbar' + (err ? ': ' + err.split(/\r?\n/)[0].slice(0, 160) : '.')));
    });
  });

export class DocSearch {
  /** zuletzt gefundene Dateien: id → Pfad (die Oberfläche bekommt nur ids, nie Pfade zum Öffnen) */
  private paths = new Map<string, string>();

  constructor(
    private run: RunSearch = powershellSearch,
    private userDir = os.homedir()
  ) {}

  async search(q: DocQuery): Promise<DocHit[]> {
    const raw = await this.run(buildSearchSql(q, this.userDir));
    let rows: { u: string; n: string; d: string; e: string }[] = [];
    try {
      const j = JSON.parse(raw || '[]');
      rows = Array.isArray(j) ? j : j ? [j] : [];
    } catch {
      rows = [];
    }
    const hits: DocHit[] = [];
    const seen = new Set<string>();
    // Handy-Spiegel (CrossDevice) nach hinten, damit bei gleichen Namen die Datei auf dem Laptop gewinnt
    rows.sort((a, b) => Number(/CrossDevice/i.test(a?.u ?? '')) - Number(/CrossDevice/i.test(b?.u ?? '')));
    for (const r of rows) {
      if (!r?.u) continue;
      const p = urlToPath(String(r.u));
      const key = String(r.n || path.basename(p)).toLowerCase();
      if (seen.has(key) || key.startsWith('~$')) continue; // doppelt (z. B. Handy-Spiegel) oder Office-Sperrdatei
      seen.add(key);
      // Sicherheitsnetz: nur Dateien im eigenen Benutzerordner
      const normSep = (s: string) => s.replace(/\//g, '\\').toLowerCase();
      if (!normSep(p).startsWith(normSep(this.userDir) + '\\')) continue;
      const id = Math.random().toString(36).slice(2, 10);
      this.paths.set(id, p);
      const rel = path.win32.relative(this.userDir, path.win32.dirname(p)); // Windows-Pfade auch auf anderen Systemen korrekt zerlegen
      hits.push({ id, name: String(r.n || path.basename(p)), folder: rel || 'Benutzerordner', modified: Date.parse(r.d) || 0, ext: String(r.e || path.extname(p)).toLowerCase() });
    }
    // Speicher klein halten
    while (this.paths.size > 100) this.paths.delete(this.paths.keys().next().value as string);
    return hits;
  }

  pathOf(id: string): string | undefined {
    return this.paths.get(id);
  }
}
