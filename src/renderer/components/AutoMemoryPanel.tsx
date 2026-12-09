// 0.93: Einstellungen → „Kontakte & Notizen“ → Auto-Gedächtnis: was Jarvis sich aus Gesprächen gemerkt hat.
// Jeder Fakt ist einzeln löschbar; Geheimnisse werden nie gespeichert. Alles bleibt auf diesem Laptop.
import { useEffect, useState } from 'react';
import type { Settings } from '../../shared/types';
import type { AutoFact } from '../../shared/autoMemory';

export function AutoMemoryPanel({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => Promise<void> }) {
  const [facts, setFacts] = useState<AutoFact[]>([]);
  const [episodes, setEpisodes] = useState(0);
  const [msg, setMsg] = useState('');

  const load = () =>
    void window.jarvis.autoMemList().then((r) => {
      if (r.ok && r.value) {
        setFacts(r.value.facts);
        setEpisodes(r.value.episodes);
      }
    });
  useEffect(load, []);

  async function remove(id: string) {
    const r = await window.jarvis.autoMemDelete(id);
    setMsg(r.ok ? 'Vergessen. Der Fakt ist gelöscht.' : r.error ?? 'Fehler.');
    load();
  }

  return (
    <>
      <div className="kv-head" style={{ marginTop: 24 }}>Automatisches Gedächtnis</div>
      <label className="check">
        <input type="checkbox" checked={settings.autoMemory} onChange={(e) => onChange({ autoMemory: e.target.checked })} />
        Aus Gesprächen lernen (ohne „Merk dir …“)
      </label>
      <div className="hint">
        Jarvis merkt sich dauerhafte Fakten über dich (zum Beispiel Arbeit, Vorlieben, Ziele) und kurze Gesprächsausschnitte mit Datum – nur auf diesem
        Laptop. Passwörter, Codes und Nummern werden nie gespeichert. Frag zum Beispiel: „Erinnerst du dich an mein Projekt?“ Gesprächsausschnitte
        werden mit „Verlauf löschen“ entfernt; Fakten kannst du hier einzeln löschen.
      </div>
      <div className="hint">
        {facts.length === 0 ? 'Noch keine automatisch gemerkten Fakten.' : `${facts.length} gemerkte Fakten · ${episodes} Gesprächsausschnitte`}
      </div>
      {msg && <div className="hint">{msg}</div>}
      {facts.map((f) => (
        <div className="row" key={f.id} style={{ alignItems: 'flex-start' }}>
          <span style={{ flex: 1 }}>
            {f.text}{' '}
            <span className="muted">
              ({new Date(f.at).toLocaleDateString('de-DE')} · {f.source === 'ki' ? 'aus dem Gespräch' : 'automatisch'})
            </span>
          </span>
          <button className="btn danger small" onClick={() => void remove(f.id)}>
            Löschen
          </button>
        </div>
      ))}
    </>
  );
}
