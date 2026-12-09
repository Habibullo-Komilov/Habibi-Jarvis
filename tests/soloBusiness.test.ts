import { describe, expect, it } from 'vitest';
import {
  addCustomer,
  businessHonestyNote,
  findCustomer,
  invoiceDraft,
  messageDraft,
  nextInvoiceNumber,
  offerTemplate,
  removeCustomer,
  type Customer,
} from '../src/shared/soloBusiness';

describe('offerTemplate', () => {
  it('erstellt Angebots-Entwurf mit Platzhaltern', () => {
    const offer = offerTemplate({ customer: 'Frau Beispiel', service: 'Pflege-Beratung', priceEur: 80, date: '2026-12-09' });
    expect(offer.text).toContain('Frau Beispiel');
    expect(offer.text).toContain('Pflege-Beratung');
    expect(offer.text).toContain('[Steuernummer eintragen]');
    expect(offer.placeholders).toContain('[Steuernummer eintragen]');
    expect(offer.requiresApproval).toBe(true);
  });

  it('fehlende Angaben werden zu Platzhaltern, nicht erfunden', () => {
    const offer = offerTemplate({ customer: '', service: '', date: '' });
    expect(offer.text).toContain('[Kundenname eintragen]');
    expect(offer.text).toContain('[Preis eintragen]');
    expect(offer.placeholders).toContain('[Datum eintragen]');
  });
});

describe('invoiceDraft – Rechnungs-Mathe', () => {
  it('rechnet Netto, 19 % MwSt. und Brutto korrekt', () => {
    const inv = invoiceDraft({
      customer: 'Herr Test',
      date: '2026-12-09',
      items: [
        { description: 'Beratung', quantity: 2, unitPriceEur: 50 },
        { description: 'Material', quantity: 1, unitPriceEur: 25.5 },
      ],
    });
    expect(inv.netEur).toBe(125.5);
    expect(inv.vatPercent).toBe(19);
    expect(inv.vatEur).toBe(23.85); // 125.50 * 0.19 = 23.845 → 23.85
    expect(inv.grossEur).toBe(149.35);
    expect(inv.items[0].lineTotalEur).toBe(100);
  });

  it('anderer MwSt.-Satz wird ehrlich mit „Satz prüfen“ markiert', () => {
    const inv = invoiceDraft({
      customer: 'X', date: '2026-12-09', vatPercent: 7,
      items: [{ description: 'A', quantity: 1, unitPriceEur: 100 }],
    });
    expect(inv.vatEur).toBe(7);
    expect(inv.grossEur).toBe(107);
    expect(inv.text).toContain('Satz prüfen');
    expect(inv.text).toContain('[Steuernummer eintragen]');
    expect(inv.text).toContain('[IBAN eintragen]');
  });

  it('fortlaufende Nummer-Vorschlag aus letzter Nummer', () => {
    expect(nextInvoiceNumber(41, '2026-12-09')).toBe('2026-0042');
    expect(nextInvoiceNumber(undefined, '2026-12-09')).toBe('2026-0001');
    const inv = invoiceDraft({ customer: 'X', date: '2026-12-09', lastInvoiceNumber: 7, items: [] });
    expect(inv.numberSuggestion).toBe('2026-0008');
    expect(inv.placeholders).toContain('[Mindestens eine Position eintragen]');
  });

  it('Rundung auf Cent stimmt', () => {
    const inv = invoiceDraft({
      customer: 'X', date: '2026-12-09',
      items: [{ description: 'A', quantity: 3, unitPriceEur: 33.33 }],
    });
    expect(inv.netEur).toBe(99.99);
    expect(inv.vatEur).toBe(19.0); // 99.99 * 0.19 = 18.9981 → 19.00
    expect(inv.grossEur).toBe(118.99);
  });
});

describe('customerList CRUD (reine Funktionen)', () => {
  it('addCustomer fügt hinzu, ohne die alte Liste zu verändern', () => {
    const list: Customer[] = [];
    const next = addCustomer(list, { name: 'Anna Beispiel', email: 'anna@example.de' });
    expect(list).toHaveLength(0);
    expect(next).toHaveLength(1);
    expect(next[0].name).toBe('Anna Beispiel');
    expect(next[0].id).toBeTruthy();
  });

  it('addCustomer ohne Namen ändert nichts', () => {
    expect(addCustomer([], { name: '  ' })).toEqual([]);
  });

  it('findCustomer findet per Name (Teiltreffer) und ID', () => {
    const list = addCustomer(addCustomer([], { name: 'Anna Beispiel' }), { name: 'Bernd Muster' });
    expect(findCustomer(list, 'anna')?.name).toBe('Anna Beispiel');
    expect(findCustomer(list, list[1].id)?.name).toBe('Bernd Muster');
    expect(findCustomer(list, 'gibtsnicht')).toBeNull();
  });

  it('removeCustomer entfernt per ID', () => {
    const list = addCustomer([], { name: 'Anna Beispiel' });
    expect(removeCustomer(list, list[0].id)).toEqual([]);
  });
});

describe('messageDraft + Ehrlichkeits-Hinweis', () => {
  it('Nachrichten sind Entwürfe mit Freigabe-Pflicht', () => {
    const msg = messageDraft('rechnung', 'Frau Beispiel');
    expect(msg.requiresApproval).toBe(true);
    expect(msg.text).toContain('Hallo Frau Beispiel');
    expect(msg.text).toContain('Rechnung');
  });

  it('Erinnerung enthält ehrlichen Platzhalter fürs Datum', () => {
    expect(messageDraft('erinnerung', { id: 'k1', name: 'Bernd' }).text).toContain('[Datum eintragen]');
  });

  it('businessHonestyNote: Entwürfe, keine Steuerberatung', () => {
    const note = businessHonestyNote();
    expect(note).toContain('Entwürfe');
    expect(note).toContain('keine Steuerberatung');
    expect(note).toContain('selbst prüfen');
  });
});
