// 0.78: Wenn-Dann-Regeln ansehen, an/aus schalten, löschen (zwei Klicks) und neu anlegen.
import { useEffect, useState } from 'react';
import { describeRule, parseRuleCommand, type Rule } from '../../shared/rules';

interface Props {
  onClose: () => void;
}

const EXAMPLES = [
  'Jeden Tag um 7 Uhr: lies mir das Morgen-Briefing vor',
  'Wochentags um 6:30 sag: Zeit für die Frühschicht',
  'Jeden Freitag um 18 Uhr zeig die Einkaufsliste',
  'Wenn ich Jarvis starte, wie wird das Wetter heute?',
  'Wenn das Internet wieder da ist, habe ich neue Mails?'
];

export function RulesPanel({ onClose }: Props) {
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [arm, setArm] = useState<string | null>(null);

  useEffect(() => {
    void window.jarvis.rulesList().then(setRules);
  }, []);

  async function add() {
    const p = parseRuleCommand(text);
    if (!p) return setMsg('Das habe ich nicht als Regel verstanden. Beginne zum Beispiel mit „Jeden Tag um …“, „Wenn ich Jarvis starte …“ oder „Wenn das Internet wieder da ist …“.');
    if ('error' in p) return setMsg(p.error);
    const r = await window.jarvis.rulesAdd(p.rule);
    if (!r.ok || !r.value) return setMsg(r.error ?? 'Die Regel konnte ich nicht speichern.');
    setRules(await window.jarvis.rulesList());
    setText('');
    setMsg(`Gespeichert: ${describeRule(r.value)}`);
  }

  async function del(id: string) {
    if (arm !== id) return setArm(id);
    setArm(null);
    setRules(await window.jarvis.rulesDelete(id));
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Wenn-Dann-Regeln">
      <div className="modal transfer-panel rules-panel">
        <div className="modal-head">
          <strong>⚙ Wenn-Dann-Regeln</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {!rules && <p className="muted">⏳ …</p>}
          {rules && !rules.length && <p className="muted">Noch keine Regeln. Sag oder tipp zum Beispiel einen der Sätze unten.</p>}
          {rules && rules.length > 0 && (
            <ul className="rules-list">
              {rules.map((r) => (
                <li key={r.id} className={r.on ? '' : 'off'}>
                  <label>
                    <input type="checkbox" checked={r.on} onChange={async (e) => setRules(await window.jarvis.rulesToggle(r.id, e.target.checked))} /> {describeRule(r)}
                  </label>
                  <button className="btn small" type="button" onClick={() => void del(r.id)}>
                    {arm === r.id ? 'Wirklich löschen?' : 'Löschen'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="wiki-search"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Neue Regel, z. B. Jeden Tag um 7 Uhr: Morgen-Briefing" aria-label="Neue Regel" />
            <button className="btn small" type="submit" disabled={!text.trim()}>
              Speichern
            </button>
          </form>
          {msg && <p className="muted">{msg}</p>}
          <p className="hint">
            Beispiele: {EXAMPLES.map((x) => `„${x}“`).join(' · ')}
            <br />
            Regeln können nie etwas senden, löschen, ausschalten, kaufen oder bezahlen – das geht nur, wenn du es selbst sagst oder klickst.
          </p>
        </div>
      </div>
    </div>
  );
}
