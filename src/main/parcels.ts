// Paketliste – nur lokal (parcels.json). Nummern per Sprache, eingetippt oder aus Versand-Mails (lokal erkannt).
import fs from 'node:fs';
import path from 'node:path';
import type { MailItem } from '../shared/types';
import { CARRIER_LABEL, findTrackingNumbers, type Carrier, type Parcel, type ParcelCommand } from '../shared/parcels';
import { readJsonFile, writeJsonAtomic } from './safeWrite';

interface Store {
  parcels: Parcel[];
  scanned: Record<string, number>;
}

export class ParcelStore {
  private file: string;
  constructor(dir: string) {
    this.file = path.join(dir, 'parcels.json');
  }

  private read(): Store {
    try {
      const s = readJsonFile(this.file);
      return { parcels: Array.isArray(s.parcels) ? s.parcels : [], scanned: s.scanned ?? {} };
    } catch {
      return { parcels: [], scanned: {} };
    }
  }
  private write(s: Store) {
    writeJsonAtomic(this.file, s);
  }

  open(): Parcel[] {
    return this.read().parcels.filter((p) => !p.done).sort((a, b) => b.addedAt - a.addedAt);
  }

  get(id: string) {
    return this.read().parcels.find((p) => p.id === id);
  }

  /** Neue Sendung (gleiche Nummer wird nicht doppelt angelegt). Gibt die Sendung zurück. */
  add(carrier: Carrier, number: string, label: string, source: Parcel['source'], now = Date.now()): Parcel {
    const s = this.read();
    const n = number.replace(/\s+/g, '').toUpperCase();
    const old = s.parcels.find((p) => p.number === n);
    if (old) {
      if (old.done) old.done = false;
      if (!old.label && label) old.label = label;
      this.write(s);
      return old;
    }
    const p: Parcel = { id: Math.random().toString(36).slice(2) + now.toString(36), carrier, number: n, label: label.slice(0, 80), source, addedAt: now, done: false };
    s.parcels.push(p);
    this.write(s);
    return p;
  }

  setDone(id: string, done = true) {
    const s = this.read();
    const p = s.parcels.find((x) => x.id === id);
    if (p) p.done = done;
    this.write(s);
  }

  remove(id: string) {
    const s = this.read();
    s.parcels = s.parcels.filter((p) => p.id !== id);
    this.write(s);
  }

  /** Versand-Mails nach Sendungsnummern durchsuchen (jede Mail einmal). Gibt neu gefundene Sendungen zurück. */
  async scanMail(list: () => Promise<MailItem[]>, read: (id: string) => Promise<string>, now = Date.now(), maxRead = 15): Promise<Parcel[]> {
    const mails = await list();
    const before = new Set(this.read().parcels.map((p) => p.number));
    const fresh: Parcel[] = [];
    let reads = 0;
    for (const m of mails) {
      const s = this.read();
      if (s.scanned[m.id] || reads >= maxRead) continue;
      reads++;
      let text: string;
      try {
        text = `${m.from}\n${m.subject}\n${await read(m.id)}`;
      } catch {
        continue;
      }
      s.scanned[m.id] = now;
      this.write(s);
      for (const t of findTrackingNumbers(text)) {
        if (before.has(t.number)) continue;
        before.add(t.number);
        fresh.push(this.add(t.carrier, t.number, `${m.from}: ${m.subject}`, 'mail', now));
      }
    }
    // Aufräumen: erledigte Sendungen nach 30 Tagen, alte Lesemarken nach 60 Tagen
    const s = this.read();
    s.parcels = s.parcels.filter((p) => !p.done || p.addedAt > now - 30 * 86_400_000);
    for (const [id, t] of Object.entries(s.scanned)) if (t < now - 60 * 86_400_000) delete s.scanned[id];
    this.write(s);
    return fresh;
  }

  /** Sprachbefehl → Antwort; open(url) öffnet die Verfolgungsseite */
  run(cmd: ParcelCommand, openPage: (p: Parcel) => void, now = Date.now()): string {
    if (cmd.op === 'show') {
      const open = this.open();
      if (!open.length) return 'Ich habe gerade keine Sendung auf der Liste. Sag z. B. „Verfolge Paket 00340434…“ – oder ich finde Sendungsnummern in deinen Versand-Mails.';
      return [
        `Du erwartest ${open.length === 1 ? 'eine Sendung' : `${open.length} Sendungen`}:`,
        ...open.slice(0, 5).map((p) => `• ${CARRIER_LABEL[p.carrier]} ${p.number}${p.label ? ` – ${p.label}` : ''}`),
        'Den aktuellen Stand zeigt die Seite des Paketdienstes – klick links bei „PAKETE“ auf „Verfolgen“.'
      ].join('\n');
    }
    if (cmd.op === 'track') {
      const added = cmd.numbers.map((n) => this.add(n.carrier, n.number, cmd.label, 'sprache', now));
      openPage(added[0]);
      return `Notiert: ${added.map((p) => `${CARRIER_LABEL[p.carrier]} ${p.number}`).join(', ')}. Ich öffne die Sendungsverfolgung von ${CARRIER_LABEL[added[0].carrier]}.`;
    }
    // erledigt
    const open = this.open();
    if (!open.length) return 'Es ist keine Sendung offen.';
    const w = cmd.which.toLowerCase();
    const hit =
      open.length === 1
        ? open[0]
        : open.find((p) => w && (p.label.toLowerCase().includes(w) || CARRIER_LABEL[p.carrier].toLowerCase().includes(w) || p.number.includes(w.replace(/\s/g, '').toUpperCase())));
    if (!hit) return `Welches Paket meinst du? Offen sind: ${open.map((p) => `${CARRIER_LABEL[p.carrier]}${p.label ? ` (${p.label})` : ''}`).join(', ')}.`;
    this.setDone(hit.id);
    return `Schön! ${CARRIER_LABEL[hit.carrier]}-Sendung ${hit.label ? `„${hit.label}“ ` : ''}ist als angekommen markiert.`;
  }
}

export function parcelsForPrompt(list: Parcel[]) {
  if (!list.length) return 'Erwartete Pakete: keine auf der Liste.';
  return [
    'Erwartete Pakete (lokale Liste; den Live-Status kennt Jarvis nicht – dafür die Verfolgungsseite öffnen):',
    ...list.slice(0, 8).map((p) => `- ${CARRIER_LABEL[p.carrier]} ${p.number}${p.label ? ` – ${p.label}` : ''}`)
  ].join('\n');
}
