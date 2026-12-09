// 0.84 (GitHub-Liste: Anthropic-Cybersecurity-Skills – Idee „Sicherheits-Grundcheck“): „Sicherheits-Check“ für den Laptop.
// Nur LESEN (Windows-Sicherheitscenter, Defender, Firewall, Updates, Benutzerkontensteuerung, Laufwerk-Verschlüsselung) – Jarvis ändert nichts.
// Reine Logik (testbar); die Abfrage macht main/engines/securityIpc.ts mit Windows PowerShell ohne Administrator-Rechte.

export interface SecRaw {
  defender: { av: boolean; rt: boolean; sigAge: number } | null;
  /** Virenschutz-Programme laut Windows-Sicherheitscenter (productState als Zahl) */
  avProducts: { name: string; state: number }[];
  fw: { domain: boolean; private: boolean; public: boolean } | null;
  /** Tage seit dem letzten erfolgreichen Windows-Update (null = unbekannt) */
  updDays: number | null;
  uac: number | null;
  /** Shell-Eigenschaft System.Volume.BitLockerProtection (null = unbekannt) */
  bitlocker: number | null;
}

export type SecStatus = 'ok' | 'warn' | 'bad' | 'unknown';
export interface SecItem {
  key: 'av' | 'sig' | 'fw' | 'upd' | 'uac' | 'disk';
  label: string;
  status: SecStatus;
  text: string;
  /** Knopf „Öffnen“: Windows-Sicherheit oder Windows Update */
  open?: 'defender' | 'update';
}

const bool = (v: unknown) => v === true;
const num = (v: unknown, max = 100000): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.floor(v) : null);

/** Ausgabe des PowerShell-Skripts streng prüfen */
export function cleanSecRaw(raw: unknown): SecRaw {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = r.defender as Record<string, unknown> | null | undefined;
  const f = r.fw as Record<string, unknown> | null | undefined;
  const list = Array.isArray(r.avProducts) ? r.avProducts : r.avProducts && typeof r.avProducts === 'object' ? [r.avProducts] : [];
  return {
    defender: d && typeof d === 'object' ? { av: bool(d.av), rt: bool(d.rt), sigAge: num(d.sigAge, 100000) ?? 9999 } : null,
    avProducts: list
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .map((p) => ({ name: typeof p.name === 'string' ? p.name.replace(/[\u0000-\u001F]/g, '').slice(0, 60) : '?', state: num(p.state, 0xffffff) ?? 0 }))
      .slice(0, 6),
    fw: f && typeof f === 'object' ? { domain: bool(f.domain), private: bool(f.private), public: bool(f.public) } : null,
    updDays: num(r.updDays, 100000),
    uac: num(r.uac, 10),
    bitlocker: num(r.bitlocker, 100)
  };
}

/**
 * productState des Sicherheitscenters (inoffiziell, aber weit verbreitet): 6 Hex-Stellen,
 * Stellen 3–4 „10“/„11“ = eingeschaltet, Stellen 5–6 „00“ = Virensignaturen aktuell.
 */
export function avState(state: number): { on: boolean; current: boolean } {
  const h = state.toString(16).padStart(6, '0');
  return { on: h.slice(2, 4) === '10' || h.slice(2, 4) === '11', current: h.slice(4, 6) === '00' };
}

/** Rohdaten → Ampel-Punkte */
export function evaluateSecurity(raw: SecRaw): SecItem[] {
  const items: SecItem[] = [];
  const active = raw.avProducts.filter((p) => avState(p.state).on);
  const defOn = !!raw.defender && raw.defender.rt;
  // Virenschutz
  if (active.length || defOn) {
    const names = active.map((p) => p.name).filter(Boolean);
    items.push({ key: 'av', label: 'Virenschutz', status: 'ok', text: `Eingeschaltet${names.length ? ` (${names.join(', ')})` : ' (Microsoft Defender)'}.` });
  } else if (raw.defender || raw.avProducts.length) {
    items.push({ key: 'av', label: 'Virenschutz', status: 'bad', text: 'Kein Virenschutz eingeschaltet. In „Windows-Sicherheit“ den Echtzeitschutz einschalten.', open: 'defender' });
  } else items.push({ key: 'av', label: 'Virenschutz', status: 'unknown', text: 'Konnte ich nicht feststellen.', open: 'defender' });
  // Virensignaturen
  if (defOn && raw.defender) {
    const a = raw.defender.sigAge;
    items.push(
      a <= 3
        ? { key: 'sig', label: 'Virensignaturen', status: 'ok', text: a === 0 ? 'Heute aktualisiert.' : `Vor ${a} ${a === 1 ? 'Tag' : 'Tagen'} aktualisiert.` }
        : { key: 'sig', label: 'Virensignaturen', status: a <= 7 ? 'warn' : 'bad', text: `Seit ${a} Tagen nicht aktualisiert. Mit dem Internet verbinden und Windows Update laufen lassen.`, open: 'update' }
    );
  } else if (active.length) {
    const cur = active.every((p) => avState(p.state).current);
    items.push({ key: 'sig', label: 'Virensignaturen', status: cur ? 'ok' : 'warn', text: cur ? 'Laut Windows aktuell.' : 'Laut Windows nicht aktuell – im Virenschutz-Programm aktualisieren.' });
  }
  // Firewall
  if (raw.fw) {
    const { domain, private: priv, public: pub } = raw.fw;
    if (domain && priv && pub) items.push({ key: 'fw', label: 'Firewall', status: 'ok', text: 'In allen Netzwerken eingeschaltet.' });
    else if (!priv && !pub) items.push({ key: 'fw', label: 'Firewall', status: 'bad', text: 'Ausgeschaltet. In „Windows-Sicherheit“ → Firewall wieder einschalten (außer du nutzt bewusst eine andere Firewall).', open: 'defender' });
    else items.push({ key: 'fw', label: 'Firewall', status: 'warn', text: `Nicht überall an (${[!domain && 'Domäne', !priv && 'privates Netz', !pub && 'öffentliches Netz'].filter(Boolean).join(', ')} aus).`, open: 'defender' });
  } else items.push({ key: 'fw', label: 'Firewall', status: 'unknown', text: 'Konnte ich nicht feststellen.', open: 'defender' });
  // Windows-Updates
  if (raw.updDays === null) items.push({ key: 'upd', label: 'Windows-Updates', status: 'unknown', text: 'Kein erfolgreiches Update gefunden – bitte in Windows Update nachsehen.', open: 'update' });
  else {
    const d = raw.updDays;
    const when = d === 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`;
    items.push(
      d <= 14
        ? { key: 'upd', label: 'Windows-Updates', status: 'ok', text: `Letztes Update ${when}.` }
        : { key: 'upd', label: 'Windows-Updates', status: d <= 35 ? 'warn' : 'bad', text: `Letztes Update ${when}. Bitte in Windows Update nach Updates suchen.`, open: 'update' }
    );
  }
  // Benutzerkontensteuerung
  if (raw.uac === null) items.push({ key: 'uac', label: 'Benutzerkontensteuerung', status: 'unknown', text: 'Konnte ich nicht feststellen.' });
  else if (raw.uac === 1) items.push({ key: 'uac', label: 'Benutzerkontensteuerung', status: 'ok', text: 'An – Programme brauchen deine Erlaubnis für Änderungen am System.' });
  else items.push({ key: 'uac', label: 'Benutzerkontensteuerung', status: 'bad', text: 'Aus – Programme können ohne Rückfrage Systemänderungen machen. Bitte von jemandem mit Erfahrung wieder einschalten lassen.' });
  // Laufwerk-Verschlüsselung (BitLocker / Geräteverschlüsselung)
  const b = raw.bitlocker;
  if (b === 1 || b === 6) items.push({ key: 'disk', label: 'Laufwerk-Verschlüsselung', status: 'ok', text: 'An – bei Diebstahl kann niemand deine Dateien lesen.' });
  else if (b === 3) items.push({ key: 'disk', label: 'Laufwerk-Verschlüsselung', status: 'ok', text: 'Wird gerade eingeschaltet.' });
  else if (b === 5) items.push({ key: 'disk', label: 'Laufwerk-Verschlüsselung', status: 'warn', text: 'Pausiert – sollte nach dem nächsten Neustart wieder an sein.' });
  else if (b === 2 || b === 8) items.push({ key: 'disk', label: 'Laufwerk-Verschlüsselung', status: 'warn', text: 'Aus – bei Diebstahl könnte jemand deine Dateien lesen. Einschalten unter Einstellungen → Datenschutz und Sicherheit → Geräteverschlüsselung.' });
  else items.push({ key: 'disk', label: 'Laufwerk-Verschlüsselung', status: 'unknown', text: 'Konnte ich nicht feststellen.' });
  return items;
}

/** Gesamtbild + kurzer Satz zum Vorlesen */
export function securitySummary(items: SecItem[]): { level: 'ok' | 'warn' | 'bad'; spoken: string } {
  const bad = items.filter((i) => i.status === 'bad');
  const warn = items.filter((i) => i.status === 'warn');
  const names = (l: SecItem[]) => l.map((i) => i.label).join(' und ');
  if (bad.length) return { level: 'bad', spoken: `Bitte schau dir ${names(bad.slice(0, 2))} an – da stimmt etwas nicht. Die Details stehen im Fenster.` };
  if (warn.length) return { level: 'warn', spoken: `Fast alles gut. Nur ${names(warn.slice(0, 2))} ${warn.length === 1 ? 'solltest du dir ansehen' : 'solltest du dir ansehen'}.` };
  return { level: 'ok', spoken: 'Alles in Ordnung: Virenschutz, Firewall und Updates sind aktiv.' };
}

/** „Sicherheits-Check“ · „Ist mein Laptop sicher?“ · „Prüf die Sicherheit“ */
export function isSecurityCommand(text: string): boolean {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(?:(?:mach|starte?)e?\s+(?:einen\s+|den\s+)?)?(?:sicherheits-?check|sicherheitsprüfung|sicherheitscheck)(?:\s+(?:machen|starten))?$|^(?:ist|wie sicher ist) (?:mein|der|dieser) (?:laptop|computer|pc|rechner)(?: sicher)?$|^prüf(?:e)? (?:die|meine) (?:sicherheit|virenschutz)(?: des laptops| vom laptop)?$|^(?:ist )?(?:mein )?virenschutz (?:an|aktiv)$/i.test(t);
}
