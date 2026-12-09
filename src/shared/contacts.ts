// 0.99 (Phase 4, Punkt 10): Kontakte importieren (vCard/CSV) – reine Logik (testbar).
// Gespeichert wird in der bestehenden verschlüsselten Kontakt-Ablage (personal.enc, DPAPI).

export interface ImportedContact {
  name: string;
  phone?: string;
  email?: string;
  note?: string;
}

const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 60);
const cleanEmail = (s: string) => {
  const e = s.trim().toLowerCase().replace(/^mailto:/i, '');
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e) ? e : undefined;
};
const cleanPhone = (s: string) => {
  const t = s.replace(/[^+\d]/g, '');
  const plus = t.startsWith('+') ? '+' : '';
  const digits = t.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 15 ? plus + digits : undefined;
};

/** vCard-Feldwert entschlüsseln (Escapes \n \, \; und Zeilen-Faltung) */
function vcardValue(raw: string): string {
  return raw
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .replace(/\s+/g, ' ')
    .trim();
}

/** vCard-Text (.vcf, auch mehrere Karten) → Kontakte. FN bevorzugt, sonst N (Nachname;Vorname). */
export function parseVCard(text: string): ImportedContact[] {
  const out: ImportedContact[] = [];
  if (typeof text !== 'string' || !text.trim()) return out;
  // Gefaltete Zeilen zusammenführen (Fortsetzung beginnt mit Leerzeichen/Tab)
  const lines = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  let cur: ImportedContact | null = null;
  let nName = '';
  const flush = () => {
    if (cur) {
      if (!cur.name && nName) cur.name = cleanName(nName);
      if (cur.name) out.push(cur);
    }
    cur = null;
    nName = '';
  };
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).split(';')[0].trim().toUpperCase();
    const val = line.slice(idx + 1);
    if (key === 'BEGIN' && /VCARD/i.test(val)) {
      flush();
      cur = { name: '' };
      continue;
    }
    if (key === 'END' && /VCARD/i.test(val)) {
      flush();
      continue;
    }
    if (!cur) continue;
    if (key === 'FN') cur.name = cleanName(vcardValue(val));
    else if (key === 'N') {
      const parts = val.split(';').map((p) => vcardValue(p));
      nName = [parts[1], parts[0]].filter(Boolean).join(' ');
    } else if (key === 'TEL' && !cur.phone) cur.phone = cleanPhone(val);
    else if (key === 'EMAIL' && !cur.email) cur.email = cleanEmail(val);
    else if (key === 'NOTE' && !cur.note) cur.note = vcardValue(val).slice(0, 200) || undefined;
  }
  flush();
  return out;
}

/** CSV-Zeile teilen (Anführungszeichen beachten) */
function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === sep) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * CSV-Text → Kontakte. Kopfzeile wird erkannt (Name/Telefon/E-Mail/Notiz, deutsch oder englisch);
 * ohne Kopfzeile gilt die Reihenfolge Name;Telefon;E-Mail;Notiz. Trennzeichen ; oder , wird erkannt.
 */
export function parseContactsCsv(text: string): ImportedContact[] {
  const out: ImportedContact[] = [];
  if (typeof text !== 'string' || !text.trim()) return out;
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim());
  if (!lines.length) return out;
  const sep = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const head = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase());
  const col = (names: string[]) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const nameI = col(['name', 'kontakt', 'person']);
  const phoneI = col(['telefon', 'phone', 'handy', 'nummer', 'tel', 'mobil']);
  const mailI = col(['mail', 'e-mail', 'email']);
  const noteI = col(['notiz', 'note', 'bemerkung', 'kommentar']);
  const hasHead = nameI >= 0 || phoneI >= 0 || mailI >= 0;
  const start = hasHead ? 1 : 0;
  const idx = hasHead ? { name: nameI >= 0 ? nameI : 0, phone: phoneI, email: mailI, note: noteI } : { name: 0, phone: 1, email: 2, note: 3 };
  for (let i = start; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], sep);
    const name = cleanName(cells[idx.name] ?? '');
    if (!name) continue;
    const c: ImportedContact = { name };
    if (idx.phone >= 0) c.phone = cleanPhone(cells[idx.phone] ?? '');
    if (idx.email >= 0) c.email = cleanEmail(cells[idx.email] ?? '');
    if (idx.note >= 0) {
      const n = (cells[idx.note] ?? '').trim().slice(0, 200);
      if (n) c.note = n;
    }
    if (!c.phone) delete c.phone;
    if (!c.email) delete c.email;
    out.push(c);
  }
  return out;
}

/** Schlüssel für Dubletten: E-Mail (klein) oder Telefon (nur Ziffern) oder Name (klein) */
export function contactKey(c: { name: string; phone?: string; email?: string }): string {
  if (c.email) return 'm:' + c.email.trim().toLowerCase();
  if (c.phone) return 'p:' + c.phone.replace(/\D/g, '');
  return 'n:' + c.name.trim().toLowerCase();
}

/** Dubletten erkennen: gegen vorhandene Kontakte und innerhalb der Import-Liste */
export function dedupeContacts(
  incoming: ImportedContact[],
  existing: { name: string; phone?: string; email?: string }[] = []
): { fresh: ImportedContact[]; duplicates: ImportedContact[] } {
  const seen = new Set<string>();
  for (const e of existing) {
    seen.add(contactKey(e));
    if (e.email) seen.add('m:' + e.email.trim().toLowerCase());
    if (e.phone) seen.add('p:' + e.phone.replace(/\D/g, ''));
  }
  const fresh: ImportedContact[] = [];
  const duplicates: ImportedContact[] = [];
  for (const c of incoming) {
    const keys = [contactKey(c)];
    if (c.email) keys.push('m:' + c.email.trim().toLowerCase());
    if (c.phone) keys.push('p:' + c.phone.replace(/\D/g, ''));
    if (keys.some((k) => seen.has(k))) duplicates.push(c);
    else {
      keys.forEach((k) => seen.add(k));
      fresh.push(c);
    }
  }
  return { fresh, duplicates };
}
