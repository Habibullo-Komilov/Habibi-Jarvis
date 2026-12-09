// 0.43: Kontakte, Notizen und eigener Kalender – verschlüsselt gespeichert (Windows-DPAPI über safeStorage, wie die Schlüssel).
// In der Datei personal.enc steht nur verschlüsselter Text. Nie in Protokolle schreiben (nur Anzahl/Art).
import fs from 'node:fs';
import path from 'node:path';
import type { Cipher } from './secrets';
import { newId, type Contact, type LocalEvent, type Note } from '../shared/personal';
import { looksSecret } from '../shared/memory';

export interface PersonalData {
  contacts: Contact[];
  notes: Note[];
  events: LocalEvent[];
}

const EMPTY: PersonalData = { contacts: [], notes: [], events: [] };
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max) : '');

/** Eingaben aus der Oberfläche streng prüfen */
export function cleanContact(raw: any): Contact | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = str(raw.name, 60);
  if (!name) return null;
  const phone = str(raw.phone, 20).replace(/[^\d+]/g, '');
  const email = str(raw.email, 120).toLowerCase();
  const c: Contact = { id: /^[a-z0-9]{6,30}$/.test(raw.id) ? raw.id : newId(), name, emergency: raw.emergency === true };
  const rel = str(raw.relation, 40);
  if (rel) c.relation = rel;
  if (/^\+?\d{6,15}$/.test(phone)) c.phone = phone;
  if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) c.email = email;
  return c;
}

export class PersonalStore {
  private file: string;
  private cache: PersonalData | null = null;
  constructor(dir: string, private cipher: Cipher) {
    this.file = path.join(dir, 'personal.enc');
  }

  async get(): Promise<PersonalData> {
    if (this.cache) return this.cache;
    try {
      if (!fs.existsSync(this.file)) return (this.cache = structuredClone(EMPTY));
      const plain = await this.cipher.decrypt(fs.readFileSync(this.file));
      const d = JSON.parse(plain) as Partial<PersonalData>;
      this.cache = { contacts: Array.isArray(d.contacts) ? d.contacts : [], notes: Array.isArray(d.notes) ? d.notes : [], events: Array.isArray(d.events) ? d.events : [] };
    } catch {
      // nicht lesbar (anderes Windows-Konto?) → nichts überschreiben, leer anzeigen
      this.cache = structuredClone(EMPTY);
      (this.cache as PersonalData & { unreadable?: boolean }).unreadable = fs.existsSync(this.file);
    }
    return this.cache;
  }

  private async save(d: PersonalData) {
    if ((d as PersonalData & { unreadable?: boolean }).unreadable) throw new Error('Die gespeicherten Kontakte sind nicht lesbar – ich überschreibe sie nicht.');
    if (!(await this.cipher.isAvailable())) throw new Error('Verschlüsselung nicht verfügbar – nichts gespeichert.');
    const enc = await this.cipher.encrypt(JSON.stringify(d));
    // atomar schreiben (erst Hilfsdatei, dann umbenennen) – nie halb geschriebene Kontakte
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, enc);
    fs.renameSync(tmp, this.file);
    this.cache = d;
  }

  async saveContact(raw: unknown): Promise<Contact> {
    const c = cleanContact(raw);
    if (!c) throw new Error('Name fehlt.');
    const d = await this.get();
    const i = d.contacts.findIndex((x) => x.id === c.id);
    const contacts = i >= 0 ? d.contacts.map((x, j) => (j === i ? c : x)) : [...d.contacts, c].slice(-200);
    await this.save({ ...d, contacts });
    return c;
  }
  async removeContact(id: string) {
    const d = await this.get();
    await this.save({ ...d, contacts: d.contacts.filter((c) => c.id !== id) });
  }

  async addNote(text: string): Promise<Note> {
    const t = str(text, 500);
    if (!t) throw new Error('Leere Notiz.');
    // 0.58: Gedächtnis – Passwörter, PINs, Konto- und Kartennummern nie speichern
    if (looksSecret(t)) throw new Error('Passwörter, PINs, TANs, Konto- oder Kartennummern speichere ich aus Sicherheitsgründen nicht.');
    const d = await this.get();
    const n: Note = { id: newId(), text: t, at: Date.now() };
    await this.save({ ...d, notes: [...d.notes, n].slice(-500) });
    return n;
  }
  async removeNote(id: string) {
    const d = await this.get();
    await this.save({ ...d, notes: d.notes.filter((n) => n.id !== id) });
  }
  async clearNotes() {
    const d = await this.get();
    await this.save({ ...d, notes: [] });
  }

  async addEvent(title: string, start: string, place?: string): Promise<LocalEvent> {
    const t = str(title, 120);
    if (!t || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(start)) throw new Error('Ungültiger Termin.');
    const d = await this.get();
    const e: LocalEvent = { id: newId(), title: t, start, ...(place ? { place: str(place, 120) } : {}) };
    // alte Termine (älter als 30 Tage) aufräumen
    const keep = d.events.filter((x) => Date.parse(x.start) > Date.now() - 30 * 86_400_000);
    await this.save({ ...d, events: [...keep, e].slice(-500) });
    return e;
  }
  async removeEvent(id: string) {
    const d = await this.get();
    await this.save({ ...d, events: d.events.filter((e) => e.id !== id) });
  }
}
