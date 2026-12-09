/**
 * Solo-Firma (Phase 8, v1.3.0) für Habibi Jarvis.
 * Nur Entwürfe und Vorlagen: Angebote, Rechnungen, Kundenliste,
 * Nachrichten-Entwürfe. Keine Steuerberatung – Alex trägt seine
 * Steuerdaten selbst ein und prüft jeden Entwurf vor dem Versand.
 * Reine Funktionen ohne Framework-Importe.
 */

export interface Customer {
  id: string;
  name: string;
  email?: string;
  note?: string;
}

export interface OfferInput {
  customer: string;
  service: string;
  priceEur?: number;
  date: string;
}

export interface OfferDraft {
  title: string;
  text: string;
  /** Platzhalter, die Alex selbst ausfüllen muss. */
  placeholders: string[];
  requiresApproval: true;
}

/** Ehrlicher Hinweis für alle Solo-Firma-Entwürfe. */
export function businessHonestyNote(): string {
  return 'Entwürfe – keine Steuerberatung. Bitte alle Daten (Steuernummer, MwSt.-Satz, Preise) selbst prüfen und eintragen, bevor du etwas verschickst.';
}

function eur(n: number): string {
  return n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
}

/**
 * Angebots-Entwurf mit Platzhaltern für Alexs eigene Daten
 * ([Steuernummer eintragen] usw.). Nichts wird automatisch versendet.
 */
export function offerTemplate(input: OfferInput): OfferDraft {
  const customer = (input.customer ?? '').trim() || '[Kundenname eintragen]';
  const service = (input.service ?? '').trim() || '[Leistung eintragen]';
  const date = (input.date ?? '').trim() || '[Datum eintragen]';
  const priceLine = input.priceEur !== undefined && Number.isFinite(input.priceEur)
    ? `Preis: ${eur(input.priceEur)} (bitte prüfen, ob netto oder brutto gemeint ist)`
    : 'Preis: [Preis eintragen]';

  const text = [
    `Angebot`,
    ``,
    `An: ${customer}`,
    `Datum: ${date}`,
    ``,
    `Sehr geehrte Damen und Herren,`,
    ``,
    `vielen Dank für Ihr Interesse. Gerne biete ich Ihnen folgende Leistung an:`,
    ``,
    `Leistung: ${service}`,
    priceLine,
    ``,
    `Gültigkeit: [Gültigkeitsdauer eintragen, z. B. 14 Tage]`,
    `Zahlungsziel: [Zahlungsziel eintragen, z. B. 14 Tage nach Rechnungsstellung]`,
    ``,
    `Mit freundlichen Grüßen`,
    `[Dein Name]`,
    `[Adresse eintragen]`,
    `Steuernummer: [Steuernummer eintragen]`,
    ``,
    `Hinweis: ${businessHonestyNote()}`,
  ].join('\n');

  const placeholders = [
    '[Steuernummer eintragen]',
    '[Dein Name]',
    '[Adresse eintragen]',
    '[Gültigkeitsdauer eintragen, z. B. 14 Tage]',
    '[Zahlungsziel eintragen, z. B. 14 Tage nach Rechnungsstellung]',
  ];
  if (input.priceEur === undefined) placeholders.push('[Preis eintragen]');
  if (!(input.customer ?? '').trim()) placeholders.push('[Kundenname eintragen]');
  if (!(input.service ?? '').trim()) placeholders.push('[Leistung eintragen]');
  if (!(input.date ?? '').trim()) placeholders.push('[Datum eintragen]');

  return { title: `Angebot an ${customer}`, text, placeholders, requiresApproval: true };
}

export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPriceEur: number;
}

export interface InvoiceInput {
  customer: string;
  items: InvoiceItem[];
  date: string;
  /** MwSt.-Satz in Prozent; Standard 19 – ehrlich: „Satz prüfen“. */
  vatPercent?: number;
  /** Letzte verwendete Rechnungsnummer (Zahlenteil) für den Nummern-Vorschlag. */
  lastInvoiceNumber?: number;
}

export interface InvoiceDraft {
  /** Vorschlag für die fortlaufende Rechnungsnummer, z. B. „2026-0042“. */
  numberSuggestion: string;
  items: Array<InvoiceItem & { lineTotalEur: number }>;
  netEur: number;
  vatPercent: number;
  vatEur: number;
  grossEur: number;
  text: string;
  placeholders: string[];
  requiresApproval: true;
}

/** Rundet kaufmännisch auf 2 Nachkommastellen (Cent). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Vorschlag für die nächste fortlaufende Rechnungsnummer (Jahr-laufend). */
export function nextInvoiceNumber(lastInvoiceNumber: number | undefined, date: string): string {
  const year = /^(\d{4})/.exec((date ?? '').trim())?.[1] ?? String(new Date().getFullYear());
  const next = (Number.isFinite(lastInvoiceNumber) ? Math.max(0, Math.floor(lastInvoiceNumber as number)) : 0) + 1;
  return `${year}-${String(next).padStart(4, '0')}`;
}

/**
 * Rechnungs-Entwurf mit Positionen und Netto/Brutto-Rechnung.
 * Standard-MwSt. 19 % – ehrlich mit „Satz prüfen“, weil der richtige
 * Satz von Alexs Situation abhängt (z. B. Kleinunternehmer § 19 UStG).
 */
export function invoiceDraft(input: InvoiceInput): InvoiceDraft {
  const vatPercent = input.vatPercent !== undefined && Number.isFinite(input.vatPercent) ? input.vatPercent : 19;
  const items = (input.items ?? []).map((it) => {
    const quantity = Number.isFinite(it.quantity) ? it.quantity : 0;
    const unitPriceEur = Number.isFinite(it.unitPriceEur) ? it.unitPriceEur : 0;
    return {
      description: (it.description ?? '').trim() || '[Position eintragen]',
      quantity,
      unitPriceEur,
      lineTotalEur: round2(quantity * unitPriceEur),
    };
  });
  const netEur = round2(items.reduce((sum, it) => sum + it.lineTotalEur, 0));
  const vatEur = round2(netEur * (vatPercent / 100));
  const grossEur = round2(netEur + vatEur);
  const numberSuggestion = nextInvoiceNumber(input.lastInvoiceNumber, input.date);
  const customer = (input.customer ?? '').trim() || '[Kundenname eintragen]';
  const date = (input.date ?? '').trim() || '[Datum eintragen]';

  const itemLines = items.length
    ? items.map((it, i) => `${i + 1}. ${it.description} – ${it.quantity} × ${eur(it.unitPriceEur)} = ${eur(it.lineTotalEur)}`)
    : ['[Mindestens eine Position eintragen]'];

  const text = [
    `Rechnung (Entwurf)`,
    ``,
    `Rechnungsnummer (Vorschlag): ${numberSuggestion} – bitte prüfen, ob die Nummer fortlaufend passt`,
    `Rechnungsdatum: ${date}`,
    `An: ${customer}`,
    `[Adresse des Kunden eintragen]`,
    ``,
    `Leistungen:`,
    ...itemLines,
    ``,
    `Nettobetrag: ${eur(netEur)}`,
    `zzgl. MwSt. ${vatPercent} % (Satz prüfen – z. B. Kleinunternehmerregelung): ${eur(vatEur)}`,
    `Bruttobetrag: ${eur(grossEur)}`,
    ``,
    `Zahlungsziel: [Zahlungsziel eintragen, z. B. 14 Tage]`,
    `Bankverbindung: [IBAN eintragen]`,
    ``,
    `[Dein Name]`,
    `[Adresse eintragen]`,
    `Steuernummer: [Steuernummer eintragen]`,
    ``,
    `Hinweis: ${businessHonestyNote()}`,
  ].join('\n');

  const placeholders = [
    '[Steuernummer eintragen]',
    '[Dein Name]',
    '[Adresse eintragen]',
    '[Adresse des Kunden eintragen]',
    '[IBAN eintragen]',
    '[Zahlungsziel eintragen, z. B. 14 Tage]',
  ];
  if (!items.length) placeholders.push('[Mindestens eine Position eintragen]');
  if (!(input.customer ?? '').trim()) placeholders.push('[Kundenname eintragen]');
  if (!(input.date ?? '').trim()) placeholders.push('[Datum eintragen]');

  return {
    numberSuggestion,
    items,
    netEur,
    vatPercent,
    vatEur,
    grossEur,
    text,
    placeholders,
    requiresApproval: true,
  };
}

/** Fügt einen Kunden zur Liste hinzu (reine Funktion, Liste wird nicht verändert). */
export function addCustomer(list: Customer[], customer: Omit<Customer, 'id'> & { id?: string }): Customer[] {
  const name = (customer.name ?? '').trim();
  if (!name) return [...(list ?? [])];
  const id = (customer.id ?? '').trim() || `kunde-${(list ?? []).length + 1}-${name.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-')}`;
  const entry: Customer = {
    id,
    name,
    ...(customer.email?.trim() ? { email: customer.email.trim() } : {}),
    ...(customer.note?.trim() ? { note: customer.note.trim() } : {}),
  };
  return [...(list ?? []), entry];
}

/** Findet einen Kunden per ID oder (Teil-)Name; null, wenn keiner passt. */
export function findCustomer(list: Customer[], query: string): Customer | null {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) return null;
  const byId = (list ?? []).find((c) => c.id.toLowerCase() === q);
  if (byId) return byId;
  return (list ?? []).find((c) => c.name.toLowerCase().includes(q)) ?? null;
}

/** Entfernt einen Kunden per ID (reine Funktion). */
export function removeCustomer(list: Customer[], id: string): Customer[] {
  return (list ?? []).filter((c) => c.id !== id);
}

export type MessageKind = 'angebot' | 'rechnung' | 'erinnerung' | 'danke';

export interface MessageDraft {
  kind: MessageKind;
  text: string;
  /** Immer true: Nachrichten gehen nur nach Alexs Freigabe raus. */
  requiresApproval: true;
}

/** Nachrichten-Entwurf an einen Kunden – Versand nur nach Freigabe. */
export function messageDraft(kind: MessageKind, customer: Customer | string): MessageDraft {
  const name = (typeof customer === 'string' ? customer : customer?.name ?? '').trim() || '[Kundenname eintragen]';
  const greeting = `Hallo ${name},`;
  const closing = ['Mit freundlichen Grüßen', '[Dein Name]'].join('\n');
  let body: string;
  switch (kind) {
    case 'angebot':
      body = 'vielen Dank für Ihre Anfrage. Im Anhang finden Sie mein Angebot. Bei Fragen melden Sie sich gerne – ich antworte so bald wie möglich.';
      break;
    case 'rechnung':
      body = 'anbei erhalten Sie meine Rechnung für die erbrachte Leistung. Bitte überweisen Sie den Betrag innerhalb des angegebenen Zahlungsziels. Vielen Dank!';
      break;
    case 'erinnerung':
      body = 'freundliche Erinnerung: Die Rechnung vom [Datum eintragen] ist noch offen. Falls Sie schon überwiesen haben, betrachten Sie diese Nachricht bitte als erledigt.';
      break;
    case 'danke':
      body = 'vielen Dank für die gute Zusammenarbeit! Ich freue mich, wenn ich auch in Zukunft für Sie da sein darf.';
      break;
    default:
      body = '[Nachricht eintragen]';
  }
  return { kind, text: [greeting, '', body, '', closing].join('\n'), requiresApproval: true };
}
