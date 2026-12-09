import { describe, expect, it } from 'vitest';
import {
  isLocalAddress,
  openApprovalsSummary,
  parseNetstat,
  parseWindowsUpdateStatus,
  securityReport,
  summarizeConnections,
} from '../src/shared/securityPanel';

const NETSTAT_SAMPLE = `
Aktive Verbindungen

  Proto  Lokale Adresse         Remoteadresse          Status           PID
  TCP    192.168.1.42:52341     142.250.185.14:443     HERGESTELLT      8120
  TCP    192.168.1.42:52342     20.190.159.66:443      ESTABLISHED      8120
  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING        1024
  TCP    [::1]:47820            [::]:0                 LISTENING        5555
  TCP    127.0.0.1:11434        127.0.0.1:52399        ESTABLISHED      4321
  UDP    0.0.0.0:5353           *:*                                     2048
  UDP    192.168.1.42:12345     *:*                                     2048
`;

describe('parseNetstat', () => {
  it('parst TCP- und UDP-Zeilen mit PID und Status', () => {
    const conns = parseNetstat(NETSTAT_SAMPLE);
    expect(conns).toHaveLength(7);
    expect(conns[0]).toEqual({ proto: 'TCP', local: '192.168.1.42:52341', remote: '142.250.185.14:443', state: 'HERGESTELLT', pid: 8120 });
    const udp = conns.find((c) => c.proto === 'UDP')!;
    expect(udp.state).toBe('');
    expect(udp.pid).toBe(2048);
  });

  it('überspringt Kopfzeilen und Müll ehrlich', () => {
    expect(parseNetstat('Aktive Verbindungen\n\nProto Lokale Adresse')).toEqual([]);
    expect(parseNetstat('')).toEqual([]);
  });

  it('kommt mit fehlender PID klar', () => {
    const conns = parseNetstat('TCP 10.0.0.5:80 1.2.3.4:443 ESTABLISHED');
    expect(conns).toHaveLength(1);
    expect(conns[0].pid).toBeUndefined();
  });
});

describe('isLocalAddress', () => {
  it('erkennt lokale/private Adressen', () => {
    expect(isLocalAddress('127.0.0.1:11434')).toBe(true);
    expect(isLocalAddress('192.168.1.42:80')).toBe(true);
    expect(isLocalAddress('10.0.0.5:443')).toBe(true);
    expect(isLocalAddress('172.20.1.1:80')).toBe(true);
    expect(isLocalAddress('[::1]:47820')).toBe(true);
    expect(isLocalAddress('0.0.0.0:0')).toBe(true);
  });

  it('externe Adressen sind nicht lokal', () => {
    expect(isLocalAddress('142.250.185.14:443')).toBe(false);
    expect(isLocalAddress('172.32.0.1:80')).toBe(false);
  });
});

describe('summarizeConnections', () => {
  it('zählt gesamt/aktiv/extern/lokal', () => {
    const s = summarizeConnections(parseNetstat(NETSTAT_SAMPLE));
    expect(s.total).toBe(7);
    expect(s.listening).toBe(2);
    expect(s.external).toBe(2);
    expect(s.suspicious).toEqual([]);
    expect(s.honestNote).toContain('Nichts Auffälliges');
  });

  it('markiert viele externe Ziele eines Prozesses ehrlich als „prüfen“', () => {
    const lines = Array.from({ length: 10 }, (_, i) =>
      `TCP 192.168.1.42:52${100 + i} 203.0.113.${i + 1}:443 ESTABLISHED 9999`);
    const s = summarizeConnections(parseNetstat(lines.join('\n')));
    expect(s.suspicious).toHaveLength(1);
    expect(s.suspicious[0].severity).toBe('prüfen');
    expect(s.suspicious[0].pid).toBe(9999);
    expect(s.suspicious[0].text).toContain('bitte prüfen');
    expect(s.suspicious[0].text).toContain('Browser'); // keine Panik, ehrliche Alternative
  });

  it('leere Liste: ehrliche Notiz', () => {
    expect(summarizeConnections([]).honestNote).toContain('Keine Verbindungen gefunden');
  });
});

describe('parseWindowsUpdateStatus', () => {
  it('liest ausstehende Updates und letzte Prüfung', () => {
    const s = parseWindowsUpdateStatus('3 ausstehende Updates\nLetzte Prüfung: 09.12.2026 08:15');
    expect(s.pending).toBe(3);
    expect(s.lastCheck).toContain('09.12.2026');
  });

  it('„keine Updates“ ergibt 0', () => {
    expect(parseWindowsUpdateStatus('Sie sind auf dem neuesten Stand. Keine Updates verfügbar.').pending).toBe(0);
  });

  it('erfindet nichts, wenn der Text nichts hergibt', () => {
    const s = parseWindowsUpdateStatus('Fehler beim Abrufen');
    expect(s.pending).toBeUndefined();
    expect(s.lastCheck).toBeUndefined();
    expect(s.raw).toContain('Fehler');
  });
});

describe('openApprovalsSummary', () => {
  it('zählt offene Freigaben', () => {
    const s = openApprovalsSummary([
      { id: '1', status: 'open' },
      { id: '2', status: 'approved' },
      { id: '3', status: 'pending' },
    ]);
    expect(s.open).toBe(2);
    expect(s.text).toContain('2 von 3');
  });

  it('leer: nichts wartet', () => {
    expect(openApprovalsSummary([]).text).toContain('Keine Freigaben');
  });
});

describe('securityReport – Ampel', () => {
  const cleanConns = parseNetstat(NETSTAT_SAMPLE);

  it('grün: Updates ok, Defender an, nichts offen', () => {
    const r = securityReport({
      connections: cleanConns,
      updateStatus: { pending: 0, raw: '' },
      approvals: [],
      defenderActive: true,
    });
    expect(r.light).toBe('grün');
    expect(r.text).toContain('🟢 Grün');
    expect(r.text).toContain('Momentaufnahme');
  });

  it('gelb: ein Update ausstehend', () => {
    const r = securityReport({
      connections: cleanConns,
      updateStatus: { pending: 1, raw: '' },
      approvals: [],
      defenderActive: true,
    });
    expect(r.light).toBe('gelb');
    expect(r.reason).toContain('1 Windows-Update steht aus');
  });

  it('gelb: offene Freigaben', () => {
    const r = securityReport({
      connections: cleanConns,
      updateStatus: { pending: 0, raw: '' },
      approvals: [{ status: 'open' }],
      defenderActive: true,
    });
    expect(r.light).toBe('gelb');
    expect(r.approvals.open).toBe(1);
  });

  it('rot: Defender aus', () => {
    const r = securityReport({
      connections: cleanConns,
      updateStatus: { pending: 0, raw: '' },
      approvals: [],
      defenderActive: false,
    });
    expect(r.light).toBe('rot');
    expect(r.reason).toContain('Defender ist ausgeschaltet');
  });

  it('rot: viele Updates ausstehend', () => {
    const r = securityReport({
      connections: cleanConns,
      updateStatus: { pending: 7, raw: '' },
      approvals: [],
      defenderActive: true,
    });
    expect(r.light).toBe('rot');
  });

  it('gelb ehrlich, wenn Update-Status unbekannt ist', () => {
    const r = securityReport({
      connections: cleanConns,
      updateStatus: { raw: 'Fehler' },
      approvals: [],
      defenderActive: true,
    });
    expect(r.light).toBe('gelb');
    expect(r.reason).toContain('konnte nicht gelesen werden');
  });
});
