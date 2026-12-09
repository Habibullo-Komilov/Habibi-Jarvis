// 1.3.0 (Phase 8): Solo-Firma – nur Entwürfe/Vorlagen, keine Steuerberatung.
// Nachrichten gehen nur nach deiner Freigabe raus.
import { useEffect, useMemo, useState } from 'react';
import {
  addCustomer,
  businessHonestyNote,
  invoiceDraft,
  messageDraft,
  offerTemplate,
  type Customer,
  type MessageKind,
} from '../../shared/soloBusiness';

export function SoloPanel() {
  const [customers, setCustomers] = useState<Customer[]>(() => {
    try {
      const raw = localStorage.getItem('jarvis-solo-customers');
      return raw ? (JSON.parse(raw) as Customer[]) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('jarvis-solo-customers', JSON.stringify(customers));
    } catch {
      /* ignorieren */
    }
  }, [customers]);
  const [customerName, setCustomerName] = useState('');
  const [service, setService] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [vat, setVat] = useState('19');
  const [kind, setKind] = useState<MessageKind>('angebot');
  const [date] = useState(() => new Date().toISOString().slice(0, 10));

  const offer = useMemo(
    () => offerTemplate({ customer: customerName, service, priceEur: price ? Number(price) : undefined, date }),
    [customerName, service, price, date],
  );
  const invoice = useMemo(
    () => invoiceDraft({
      customer: customerName,
      date,
      vatPercent: Number(vat) || 19,
      items: service ? [{ description: service, quantity: Number(quantity) || 0, unitPriceEur: Number(unitPrice) || 0 }] : [],
    }),
    [customerName, date, vat, service, quantity, unitPrice],
  );
  const message = useMemo(() => messageDraft(kind, customerName), [kind, customerName]);

  return (
    <div className="card" style={{ padding: 12 }}>
      <h3 style={{ marginTop: 0 }}>🧾 Solo-Firma – Entwürfe</h3>
      <div className="hint">{businessHonestyNote()}</div>

      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        <label>Kunde: <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Name des Kunden" /></label>
        <label>Leistung: <input value={service} onChange={(e) => setService(e.target.value)} placeholder="z. B. Pflege-Beratung" /></label>
        <label>Angebotspreis (€): <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="z. B. 80" /></label>
        <label>Menge: <input value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="numeric" /></label>
        <label>Einzelpreis netto (€): <input value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} inputMode="decimal" placeholder="z. B. 50" /></label>
        <label>MwSt.-Satz % (Satz prüfen): <input value={vat} onChange={(e) => setVat(e.target.value)} inputMode="numeric" /></label>
      </div>

      <button style={{ marginTop: 10 }} onClick={() => setCustomers((c) => addCustomer(c, { name: customerName }))}>
        Kunden zur Liste hinzufügen
      </button>
      {customers.length > 0 && (
        <ul style={{ paddingLeft: 18 }}>
          {customers.map((c) => <li key={c.id}>{c.name}</li>)}
        </ul>
      )}

      <h4>Angebots-Entwurf</h4>
      <pre style={{ whiteSpace: 'pre-wrap' }}>{offer.text}</pre>
      <div className="hint">Noch auszufüllen: {offer.placeholders.join(', ')}</div>

      <h4>Rechnungs-Entwurf</h4>
      <pre style={{ whiteSpace: 'pre-wrap' }}>{invoice.text}</pre>
      <div className="hint">
        Netto {invoice.netEur.toFixed(2)} € + MwSt. {invoice.vatPercent} % ({invoice.vatEur.toFixed(2)} €) = Brutto {invoice.grossEur.toFixed(2)} €.
        Rechnungsnummer-Vorschlag: {invoice.numberSuggestion} (bitte Fortlauf prüfen).
      </div>

      <h4>Nachrichten-Entwurf</h4>
      <label>
        Art:{' '}
        <select value={kind} onChange={(e) => setKind(e.target.value as MessageKind)}>
          <option value="angebot">Angebot senden</option>
          <option value="rechnung">Rechnung senden</option>
          <option value="erinnerung">Zahlungserinnerung</option>
          <option value="danke">Dankeschön</option>
        </select>
      </label>
      <pre style={{ whiteSpace: 'pre-wrap' }}>{message.text}</pre>
      <div style={{ color: '#fbbf24' }}>⚠️ Entwurf – die Nachricht wird erst nach deiner ausdrücklichen Freigabe gesendet. Jarvis sendet nichts von selbst.</div>
    </div>
  );
}
