// 0.43: Einstellungen → „Kontakte & Notizen“: Kontakte eintippen (sicherer als diktieren), Notfallkontakt-Haken,
// Notizen und eigene Termine einzeln löschen. Alles verschlüsselt nur auf diesem Laptop.
import { useEffect, useState } from 'react';
import { isEmail, normPhone, phoneForCheck, type Contact, type LocalEvent, type Note } from '../../shared/personal';

const EMPTY = { name: '', relation: '', phone: '', email: '', emergency: false };

export function PeoplePanel() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [events, setEvents] = useState<LocalEvent[]>([]);
  const [form, setForm] = useState({ ...EMPTY, id: '' });
  const [msg, setMsg] = useState('');
  const load = () =>
    void window.jarvis.personalGet().then((d) => {
      setContacts(d.contacts);
      setNotes(d.notes);
      setEvents(d.events);
    });
  useEffect(load, []);

  const phone = form.phone.trim() ? normPhone(form.phone) : '';
  const emailOk = !form.email.trim() || isEmail(form.email.trim());
  const canSave = form.name.trim() && phone !== null && emailOk;

  // 0.99: Kontakte aus .vcf/.csv importieren (Dubletten werden übersprungen)
  async function importContacts() {
    setMsg('Datei wählen …');
    const r = await window.jarvis.contactsImport();
    if (r.ok) {
      const n = r.value?.length ?? 0;
      setMsg(`Import fertig. Du hast jetzt ${n} Kontakt${n === 1 ? '' : 'e'} (Dubletten wurden übersprungen).`);
      load();
    } else setMsg(r.error ?? 'Import fehlgeschlagen.');
  }

  async function save() {
    const r = await window.jarvis.contactSave({
      ...(form.id ? { id: form.id } : {}),
      name: form.name,
      relation: form.relation,
      phone: phone || undefined,
      email: form.email.trim() || undefined,
      emergency: form.emergency
    });
    setMsg(r.ok ? `${form.name} gespeichert.` : r.error ?? 'Fehler.');
    if (r.ok) setForm({ ...EMPTY, id: '' });
    load();
  }

  return (
    <div className="people">
      <h3>Kontakte & Vertrauenspersonen</h3>
      <div className="hint">Verschlüsselt nur auf diesem Laptop. Notfallkontakte erscheinen im Notfall-Modus mit „Anrufen“ und „E-Mail“.</div>
      <div className="row">
        <button type="button" className="btn" onClick={() => void importContacts()}>
          📥 Kontakte importieren (.vcf / .csv)
        </button>
      </div>
      <div className="hint">Import: vCard-Datei (.vcf) oder CSV mit Name, Telefon, E-Mail. Dubletten (gleiche E-Mail oder Nummer) werden übersprungen. Oder unten manuell hinzufügen.</div>
      <div className="people-form">
        <input className="input" placeholder="Name (z. B. Mama)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="input" placeholder="Beziehung (optional)" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} />
        <input className="input" placeholder="Telefon (z. B. 0151 2345678)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <input className="input" placeholder="E-Mail (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <label className="people-check">
          <input type="checkbox" checked={form.emergency} onChange={(e) => setForm({ ...form, emergency: e.target.checked })} /> Notfallkontakt / Vertrauensperson
        </label>
        <div className="row">
          <button type="button" className="btn primary" disabled={!canSave} onClick={() => void save()}>
            {form.id ? 'Änderung speichern' : 'Kontakt speichern'}
          </button>
          {form.id && (
            <button type="button" className="btn ghost" onClick={() => setForm({ ...EMPTY, id: '' })}>
              Abbrechen
            </button>
          )}
        </div>
        {phone === null && <div className="hint warn">Die Telefonnummer sieht nicht richtig aus (6 bis 15 Ziffern).</div>}
        {!emailOk && <div className="hint warn">Die E-Mail-Adresse sieht nicht richtig aus.</div>}
        {msg && <div className="hint">{msg}</div>}
      </div>
      {contacts.map((c) => (
        <div key={c.id} className="people-row">
          <div>
            <b>
              {c.emergency ? '🆘 ' : ''}
              {c.name}
            </b>
            {c.relation && c.relation !== c.name ? ` (${c.relation})` : ''}
            <div className="people-sub">
              {c.phone ? phoneForCheck(c.phone) : 'keine Nummer'} · {c.email ?? 'keine E-Mail'}
            </div>
          </div>
          <div className="row">
            <button type="button" className="btn small" onClick={() => setForm({ id: c.id, name: c.name, relation: c.relation ?? '', phone: c.phone ?? '', email: c.email ?? '', emergency: c.emergency })}>
              Ändern
            </button>
            <button type="button" className="btn ghost small" onClick={() => confirm(`${c.name} wirklich aus den Kontakten löschen?`) && void window.jarvis.contactRemove(c.id).then(load)}>
              ✕
            </button>
          </div>
        </div>
      ))}

      <h3>Notizen</h3>
      {!notes.length && <div className="hint">Noch keine. Sag: „Notiere, Praxisanleitung fragen.“</div>}
      {[...notes].reverse().map((n) => (
        <div key={n.id} className="people-row">
          <div>
            {n.text}
            <div className="people-sub">{new Date(n.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</div>
          </div>
          <button type="button" className="btn ghost small" onClick={() => void window.jarvis.noteRemove(n.id).then(load)}>
            ✕
          </button>
        </div>
      ))}

      <h3>Meine Termine (Jarvis-Kalender)</h3>
      {!events.length && <div className="hint">Noch keine. Sag: „Trag morgen um 10 Uhr Zahnarzt ein.“</div>}
      {[...events]
        .sort((a, b) => a.start.localeCompare(b.start))
        .map((e) => (
          <div key={e.id} className="people-row">
            <div>
              <b>{e.title}</b>
              <div className="people-sub">{new Date(e.start).toLocaleString('de-DE', { dateStyle: 'full', timeStyle: e.start.length > 10 ? 'short' : undefined })}</div>
            </div>
            <button type="button" className="btn ghost small" onClick={() => confirm(`Termin „${e.title}“ löschen?`) && void window.jarvis.eventRemove(e.id).then(load)}>
              ✕
            </button>
          </div>
        ))}
    </div>
  );
}
