// F1a (0.33.0): Fähigkeiten-Register – reine Logik (gut testbar).
// Jede Aktion von Jarvis ist eine registrierte Fähigkeit mit geprüften Eingaben und einer Sicherheitsstufe.
// Was NICHT im Register steht, kann Jarvis nicht ausführen (kein Löschen, Installieren, keine Befehlszeilen).
import { redact } from './redact';

/** 🟢 sofort · 🟡 erst bestätigen (Klick oder „Ja“) · 🔴 nur per Klick */
export type SkillLevel = 'gruen' | 'gelb' | 'rot';
/** Woher kommt der Auftrag? fremd = aus Mails, Webseiten, Dokumenten (darf nie selbst auslösen) */
export type SkillOrigin = 'satzmuster' | 'ki' | 'knopf' | 'fremd';
/** Wie wurde bestätigt? */
export type SkillConfirmation = 'keine' | 'stimme' | 'klick';
export type SkillStatus = 'ausgefuehrt' | 'fehler' | 'abgelehnt' | 'abgebrochen' | 'bestaetigung_noetig' | 'nicht_zutreffend';

export type ParamSpec =
  | { typ: 'text'; max: number; pflicht?: boolean }
  | { typ: 'auswahl'; werte: string[]; pflicht?: boolean }
  | { typ: 'zahl'; min: number; max: number; pflicht?: boolean }
  /** bereits streng geprüftes Objekt (z. B. KI-Aktion aus shared/actions.ts) */
  | { typ: 'objekt'; pflicht?: boolean };

export interface SkillSpec {
  /** eindeutig, nur Kleinbuchstaben/Unterstrich */
  id: string;
  titel: string;
  /** für die KI (ab F1b) und die Übersicht */
  beschreibung: string;
  stufe: SkillLevel;
  offline: boolean;
  eingaben: Record<string, ParamSpec>;
  beispiele: string[];
}

export const LEVEL_LABEL: Record<SkillLevel, string> = { gruen: '🟢 sofort', gelb: '🟡 erst bestätigen', rot: '🔴 nur per Klick' };

/** Verbotene Arten – dürfen nie als Fähigkeit registriert werden (Schutz gegen spätere Fehler) */
const FORBIDDEN = /(shell|powershell|cmd|befehl|kommando|loeschen|löschen|delete|install|registry|systemeinstellung|bezahl|payment)/i;

export function checkSpec(spec: SkillSpec): string | null {
  if (!/^[a-z][a-z0-9_]{2,40}$/.test(spec.id)) return `Ungültiger Name „${spec.id}“.`;
  if (FORBIDDEN.test(spec.id)) return `Die Fähigkeit „${spec.id}“ ist aus Sicherheitsgründen nicht erlaubt.`;
  if (!['gruen', 'gelb', 'rot'].includes(spec.stufe)) return 'Ungültige Sicherheitsstufe.';
  return null;
}

/** Eingaben streng prüfen: unbekannte Felder fallen weg, Texte werden gekürzt, Pflichtfelder müssen da sein. */
export function validateInput(spec: SkillSpec, raw: unknown): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  if (raw !== undefined && (typeof raw !== 'object' || raw === null || Array.isArray(raw))) return { ok: false, error: 'Ungültige Eingaben.' };
  const input = (raw ?? {}) as Record<string, unknown>;
  const value: Record<string, unknown> = {};
  for (const [key, p] of Object.entries(spec.eingaben)) {
    const v = input[key];
    if (v === undefined || v === null || v === '') {
      if (p.pflicht) return { ok: false, error: `Es fehlt die Angabe „${key}“.` };
      continue;
    }
    if (p.typ === 'text') {
      if (typeof v !== 'string') return { ok: false, error: `„${key}“ muss ein Text sein.` };
      value[key] = v.trim().slice(0, p.max);
    } else if (p.typ === 'auswahl') {
      if (typeof v !== 'string' || !p.werte.includes(v)) return { ok: false, error: `„${key}“ hat einen ungültigen Wert.` };
      value[key] = v;
    } else if (p.typ === 'zahl') {
      const n = Number(v);
      if (!Number.isFinite(n) || n < p.min || n > p.max) return { ok: false, error: `„${key}“ muss zwischen ${p.min} und ${p.max} liegen.` };
      value[key] = n;
    } else {
      if (typeof v !== 'object' || Array.isArray(v)) return { ok: false, error: `„${key}“ ist ungültig.` };
      value[key] = v;
    }
  }
  return { ok: true, value };
}

/**
 * Sicherheits-Tor (Regeln des Inhabers, 26.11.2026):
 * 🟢 läuft ohne Rückfrage (Jarvis sagt, was er tut) · 🟡 Klick oder gesprochenes „Ja“ – nur für die angezeigte Aktion
 * 🔴 IMMER Klick – ein „Ja“ reicht nie · Inhalte aus Mails/Webseiten/Dokumenten (fremd) lösen nie selbst etwas aus (mind. 🟡).
 */
export function gate(level: SkillLevel, origin: SkillOrigin, confirmation: SkillConfirmation): { allowed: true } | { allowed: false; status: SkillStatus; reason: string } {
  const effective: SkillLevel = origin === 'fremd' && level === 'gruen' ? 'gelb' : level;
  if (effective === 'gruen') return { allowed: true };
  if (effective === 'gelb') {
    if (confirmation === 'klick' || confirmation === 'stimme') return { allowed: true };
    return { allowed: false, status: 'bestaetigung_noetig', reason: 'Das mache ich erst, wenn du es bestätigst (Klick oder „Ja“).' };
  }
  if (confirmation === 'klick') return { allowed: true };
  return {
    allowed: false,
    status: confirmation === 'stimme' ? 'abgelehnt' : 'bestaetigung_noetig',
    reason: 'Das mache ich nur nach einem Klick auf „Bestätigen“ – ein gesprochenes „Ja“ reicht dafür nicht.'
  };
}

export interface ActionLogEntry {
  zeit: string;
  faehigkeit: string;
  stufe: SkillLevel | '-';
  herkunft: SkillOrigin;
  bestaetigung: SkillConfirmation;
  status: SkillStatus;
  dauer_ms: number;
  /** nur unkritische Angaben (z. B. Programmname, Anzahl Treffer) – nie Inhalte, Empfänger, Texte */
  info?: Record<string, string | number | boolean>;
  meldung?: string;
}

/**
 * Für das Protokoll: nur kurze, unkritische Werte; Schlüssel/Passwörter gefiltert.
 * Texte über 60 Zeichen werden gekürzt; Felder mit heiklen Namen fallen ganz weg.
 */
export function safeInfo(info: Record<string, unknown> | undefined): Record<string, string | number | boolean> | undefined {
  if (!info) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(info)) {
    if (/pass|kennwort|token|key|schl(ü|ue)ssel|secret|text|inhalt|body|an$|empf|mail|betreff|satz|woerter|suche/i.test(k)) continue;
    if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = redact(v).slice(0, 60);
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Meldung fürs Protokoll – nur bei Fehlern/Ablehnungen (Erfolgsmeldungen enthalten oft Inhalte wie Dateinamen,
 * Listeneinträge, Empfänger → werden NICHT gespeichert). Zitierte Teile („…“, "…") werden entfernt, Schlüssel gefiltert.
 */
export function safeMessage(msg: string | undefined, status?: SkillStatus): string | undefined {
  if (!msg || status === 'ausgefuehrt') return undefined;
  return redact(msg)
    .replace(/„[^“]*“|"[^"]*"|»[^«]*«/g, '„…“')
    .replace(/\S+@\S+/g, '…@…')
    .replace(/\s+/g, ' ')
    .slice(0, 120);
}

/** Fehler und Ablehnungen sichtbar markieren – nie wie ein Erfolg aussehen lassen */
export function displayText(status: SkillStatus, say: string): string {
  return status === 'ausgefuehrt' || status === 'nicht_zutreffend' || /^⚠/.test(say) ? say : `⚠ ${say}`;
}
