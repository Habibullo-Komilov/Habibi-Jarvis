/**
 * Sicherheits-Panel (Phase 8, v1.3.0) für Habibi Jarvis.
 * Nur Verteidigung: Verbindungen ansehen, Windows-Update-Status
 * lesen, offene Freigaben zählen. Keine Angriffs-Werkzeuge, keine
 * Port-Scans fremder Systeme. Reine Parser + ehrliche Bewertung:
 * Auffälliges heißt „prüfen“, nicht „Alarm“ – keine Panik.
 */

export interface NetConnection {
  proto: string;
  local: string;
  remote: string;
  /** TCP-Status (z. B. ESTABLISHED, LISTENING); bei UDP leer. */
  state: string;
  pid?: number;
}

/**
 * Parst die Textausgabe von Windows `netstat -ano`.
 * Erkennt TCP-Zeilen (mit Status) und UDP-Zeilen (ohne Status).
 * Kopfzeilen und alles andere werden ehrlich übersprungen.
 */
export function parseNetstat(output: string): NetConnection[] {
  const connections: NetConnection[] = [];
  for (const rawLine of (output ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const proto = (parts[0] ?? '').toUpperCase();
    if (proto !== 'TCP' && proto !== 'UDP') continue;
    if (parts.length < 3) continue;
    const local = parts[1];
    const remote = parts[2];
    let state = '';
    let pid: number | undefined;
    if (proto === 'TCP') {
      state = parts[3] ?? '';
      const pidRaw = Number(parts[4]);
      if (Number.isFinite(pidRaw)) pid = pidRaw;
    } else {
      const pidRaw = Number(parts[3]);
      if (Number.isFinite(pidRaw)) pid = pidRaw;
    }
    connections.push({ proto, local, remote, state, ...(pid !== undefined ? { pid } : {}) });
  }
  return connections;
}

/** Ist eine Adresse (host:port) lokal/privat? IPv4, IPv6-Schreibweisen, localhost. */
export function isLocalAddress(address: string): boolean {
  const a = (address ?? '').trim().toLowerCase();
  if (!a) return false;
  const host = a.startsWith('[')
    ? a.slice(1, a.indexOf(']') > 0 ? a.indexOf(']') : undefined)
    : a.split(':')[0];
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0' || host === '*' || host === '::') return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [o1, o2] = [Number(m[1]), Number(m[2])];
  if (o1 === 127 || o1 === 10 || o1 === 0) return true;
  if (o1 === 192 && o2 === 168) return true;
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
  if (o1 === 169 && o2 === 254) return true;
  return false;
}

export interface SuspiciousNote {
  pid?: number;
  remoteCount: number;
  /** Ehrlich als „prüfen“ formuliert, keine Panik-Aussage. */
  text: string;
  severity: 'prüfen';
}

export interface ConnectionSummary {
  total: number;
  established: number;
  listening: number;
  external: number;
  localOnly: number;
  byPid: Record<string, number>;
  suspicious: SuspiciousNote[];
  honestNote: string;
}

/** Ab wie vielen verschiedenen externen Zielen ein Prozess „prüfen“-würdig ist. */
export const EXTERNAL_TARGET_THRESHOLD = 8;

/**
 * Fasst Verbindungen zusammen: Zähler + auffällige Muster.
 * Ein Prozess mit sehr vielen verschiedenen externen Zielen wird
 * ehrlich als „prüfen“ markiert – das kann z. B. ein Browser mit
 * vielen Tabs sein, kein Beweis für etwas Böses.
 */
export function summarizeConnections(list: NetConnection[]): ConnectionSummary {
  const conns = list ?? [];
  const established = conns.filter((c) => c.state.toUpperCase() === 'ESTABLISHED').length;
  const listening = conns.filter((c) => c.state.toUpperCase() === 'LISTENING').length;
  const externalConns = conns.filter((c) => !isLocalAddress(c.remote) && c.remote !== '*:*');
  const localOnly = conns.length - externalConns.length;

  const byPid: Record<string, number> = {};
  const externalTargetsByPid = new Map<string, Set<string>>();
  for (const c of conns) {
    const key = c.pid !== undefined ? String(c.pid) : 'ohne PID';
    byPid[key] = (byPid[key] ?? 0) + 1;
    if (!isLocalAddress(c.remote) && c.remote !== '*:*') {
      const host = c.remote.startsWith('[') ? c.remote.slice(0, c.remote.indexOf(']') + 1) : c.remote.split(':')[0];
      if (!externalTargetsByPid.has(key)) externalTargetsByPid.set(key, new Set());
      externalTargetsByPid.get(key)!.add(host);
    }
  }

  const suspicious: SuspiciousNote[] = [];
  for (const [key, targets] of externalTargetsByPid) {
    if (targets.size >= EXTERNAL_TARGET_THRESHOLD) {
      suspicious.push({
        ...(key !== 'ohne PID' ? { pid: Number(key) } : {}),
        remoteCount: targets.size,
        text: `Prozess ${key === 'ohne PID' ? '(ohne PID)' : `mit PID ${key}`} spricht mit ${targets.size} verschiedenen externen Zielen – bitte prüfen, ob du das Programm kennst (ein Browser mit vielen Tabs kann das auch sein).`,
        severity: 'prüfen',
      });
    }
  }

  const honestNote = conns.length === 0
    ? 'Keine Verbindungen gefunden – entweder war die Ausgabe leer oder netstat ist nicht gelaufen.'
    : suspicious.length === 0
      ? 'Nichts Auffälliges: Kein Prozess spricht mit ungewöhnlich vielen externen Zielen. Das ist eine Momentaufnahme, keine Garantie.'
      : `${suspicious.length} Punkt${suspicious.length === 1 ? '' : 'e'} zum Prüfen – das ist ein Hinweis, kein Beweis für ein Problem.`;

  return {
    total: conns.length,
    established,
    listening,
    external: externalConns.length,
    localOnly,
    byPid,
    suspicious,
    honestNote,
  };
}

export interface WindowsUpdateStatus {
  /** Anzahl ausstehender Updates, falls im Text erkennbar. */
  pending?: number;
  /** Letzte Prüfung (Text, wie im Original gefunden), falls erkennbar. */
  lastCheck?: string;
  /** Der Originaltext (gekürzt), damit nichts erfunden wird. */
  raw: string;
}

/**
 * Liest den Windows-Update-Status aus Text (z. B. PowerShell-/USOClient-
 * oder „Windows Update“-Ausgaben). Was nicht im Text steht, bleibt
 * ehrlich leer – nichts wird geraten.
 */
export function parseWindowsUpdateStatus(text: string): WindowsUpdateStatus {
  const raw = (text ?? '').slice(0, 4000);
  const result: WindowsUpdateStatus = { raw };

  const pendingMatch =
    /(\d+)\s*(?:ausstehende|verfügbare|pending|available)\s*updates?/i.exec(raw) ??
    /updates?\s*(?:ausstehend|verfügbar|pending|available)\s*[:\-]?\s*(\d+)/i.exec(raw) ??
    /(?:pending|ausstehend)\D{0,20}(\d+)/i.exec(raw);
  if (pendingMatch) result.pending = Number(pendingMatch[1]);
  else if (/keine\s+(?:weiteren\s+)?updates?\s+(?:verfügbar|ausstehend)|up to date|auf dem neuesten stand|keine updates/i.test(raw)) {
    result.pending = 0;
  }

  const lastMatch =
    /(?:letzte\s+prüfung|zuletzt\s+geprüft|last\s+check(?:ed)?|last\s+scan)\s*[:\-]?\s*([0-9][0-9.\-\/: ]{4,30})/i.exec(raw) ??
    /(?:letzte\s+prüfung|zuletzt\s+geprüft|last\s+check(?:ed)?|last\s+scan)\s*[:\-]?\s*(\S.{0,40})/i.exec(raw);
  if (lastMatch) result.lastCheck = lastMatch[1].trim().replace(/\s+/g, ' ');

  return result;
}

export interface ApprovalLike {
  id?: string;
  status?: string;
  approved?: boolean;
  decided?: boolean;
}

export interface ApprovalsSummary {
  total: number;
  open: number;
  text: string;
}

/** Zählt offene Freigaben (Status „open“/„pending“/„offen“ oder nicht entschieden). */
export function openApprovalsSummary(approvals: ApprovalLike[]): ApprovalsSummary {
  const list = approvals ?? [];
  const open = list.filter((a) => {
    const s = (a.status ?? '').trim().toLowerCase();
    if (s) return s === 'open' || s === 'pending' || s === 'offen' || s === 'wartet' || s === 'waiting-approval';
    if (typeof a.decided === 'boolean') return !a.decided;
    if (typeof a.approved === 'boolean') return !a.approved;
    return true;
  }).length;
  const text = list.length === 0
    ? 'Keine Freigaben vorhanden – nichts wartet auf deine Entscheidung.'
    : open === 0
      ? `Alle ${list.length} Freigaben sind entschieden – nichts Offenes.`
      : `${open} von ${list.length} Freigaben warten noch auf deine Entscheidung.`;
  return { total: list.length, open, text };
}

export type SecurityLight = 'grün' | 'gelb' | 'rot';

export interface SecurityReportInput {
  connections: NetConnection[];
  updateStatus: WindowsUpdateStatus;
  approvals: ApprovalLike[];
  /** Ist der Windows Defender aktiv? undefined = ehrlich unbekannt. */
  defenderActive?: boolean;
}

export interface SecurityReport {
  light: SecurityLight;
  /** Deutsche Begründung der Ampel. */
  reason: string;
  /** Vollständiger deutscher Bericht. */
  text: string;
  summary: ConnectionSummary;
  approvals: ApprovalsSummary;
}

/**
 * Erstellt den Sicherheits-Bericht mit Ampel:
 * - rot: Defender aus ODER viele ausstehende Updates (≥ 5) – handeln sinnvoll.
 * - gelb: Updates ausstehend, Punkte zum Prüfen oder offene Freigaben.
 * - grün: nichts davon – ehrlich als Momentaufnahme, keine Garantie.
 */
export function securityReport(input: SecurityReportInput): SecurityReport {
  const summary = summarizeConnections(input.connections ?? []);
  const approvals = openApprovalsSummary(input.approvals ?? []);
  const pending = input.updateStatus?.pending;

  const reasons: string[] = [];
  let light: SecurityLight = 'grün';

  if (input.defenderActive === false) {
    light = 'rot';
    reasons.push('Der Windows Defender ist ausgeschaltet – bitte einschalten (Windows-Sicherheit → Viren- & Bedrohungsschutz).');
  } else if (input.defenderActive === undefined) {
    reasons.push('Ob der Windows Defender läuft, konnte nicht geprüft werden – ein Blick in „Windows-Sicherheit“ gibt Sicherheit.');
  }

  if (pending !== undefined && pending >= 5) {
    light = 'rot';
    reasons.push(`${pending} Windows-Updates stehen aus – bitte bald installieren (Einstellungen → Windows Update).`);
  } else if (pending !== undefined && pending > 0) {
    if (light === 'grün') light = 'gelb';
    reasons.push(`${pending} Windows-Update${pending === 1 ? '' : 's'} ${pending === 1 ? 'steht' : 'stehen'} aus.`);
  } else if (pending === 0) {
    reasons.push('Windows ist auf dem neuesten Stand (keine ausstehenden Updates gefunden).');
  } else {
    if (light === 'grün') light = 'gelb';
    reasons.push('Der Update-Status konnte nicht gelesen werden – bitte einmal selbst unter „Windows Update“ nachsehen.');
  }

  if (summary.suspicious.length > 0) {
    if (light === 'grün') light = 'gelb';
    reasons.push(summary.honestNote);
  } else if (summary.total > 0) {
    reasons.push(`Verbindungen: ${summary.total} gesamt, ${summary.established} aktiv verbunden, ${summary.listening} lauschend – nichts Auffälliges dabei.`);
  }

  if (approvals.open > 0) {
    if (light === 'grün') light = 'gelb';
    reasons.push(approvals.text);
  }

  const lightText = light === 'grün' ? '🟢 Grün' : light === 'gelb' ? '🟡 Gelb' : '🔴 Rot';
  const reason = reasons.join(' ');
  const text = [
    `Sicherheits-Ampel: ${lightText}.`,
    reason,
    'Ehrlich: Das ist eine Momentaufnahme aus netstat, Update-Status und deinen Freigaben – sie ersetzt keinen Virenscan und ist keine Garantie.',
  ].join(' ');

  return { light, reason, text, summary, approvals };
}
