// 0.99 (Phase 4, Punkt 10): Kontakte-Import in die bestehende verschlüsselte Ablage (PersonalStore).
// Hinweis: PersonalStore hat ein eigenes Notiz-Feld nicht – eine Import-Notiz wird (gekürzt) als
// „Beziehung“ mitgespeichert, damit sie sichtbar bleibt; das wird im Bericht ehrlich benannt.
import fs from 'node:fs';
import type { PersonalStore } from './personal';
import type { Contact } from '../shared/personal';
import { dedupeContacts, parseContactsCsv, parseVCard, type ImportedContact } from '../shared/contacts';

export function toImported(c: Contact): ImportedContact {
  return {
    name: c.name,
    ...(c.phone ? { phone: c.phone } : {}),
    ...(c.email ? { email: c.email } : {}),
    ...(c.relation && c.relation !== c.name ? { note: c.relation } : {})
  };
}

export async function listImported(personal: PersonalStore): Promise<ImportedContact[]> {
  return (await personal.get()).contacts.map(toImported);
}

/** Importierte Kontakte speichern (Dubletten überspringen) → aktuelle Gesamtliste + Zählung */
export async function saveImported(
  personal: PersonalStore,
  incoming: ImportedContact[]
): Promise<{ list: ImportedContact[]; added: number; duplicates: number }> {
  const existing = (await personal.get()).contacts;
  const { fresh, duplicates } = dedupeContacts(incoming, existing);
  for (const c of fresh.slice(0, 200)) {
    await personal.saveContact({
      name: c.name,
      ...(c.phone ? { phone: c.phone } : {}),
      ...(c.email ? { email: c.email } : {}),
      ...(c.note ? { relation: c.note.slice(0, 40) } : {}),
      emergency: false
    });
  }
  return { list: await listImported(personal), added: Math.min(fresh.length, 200), duplicates: duplicates.length };
}

/** Datei (.vcf/.csv) lesen und parsen – Format an Endung und Inhalt erkennen */
export function parseContactsFile(filePath: string): ImportedContact[] {
  const stat = fs.statSync(filePath);
  if (stat.size > 2_000_000) throw new Error('Die Datei ist zu groß (über 2 MB).');
  const text = fs.readFileSync(filePath, 'utf8');
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.vcf') || /BEGIN:VCARD/i.test(text)) return parseVCard(text);
  return parseContactsCsv(text);
}
