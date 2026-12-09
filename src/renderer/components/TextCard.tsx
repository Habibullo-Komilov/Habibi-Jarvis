// Teil B: Textkarte (Kopieren / Word-Datei / Einfügen), Einfüge-Rückfrage und Vorher/Nachher-Karte.
// In ein fremdes Programm geschrieben wird NUR nach Klick.
import { useState } from 'react';
import type { TextCardData } from '../../shared/types';

type Card = TextCardData | { kind: 'text'; text: string };

interface Props {
  card: Card;
  done?: string;
  onDone: (result: string) => void;
}

const preview = (t: string, n = 400) => (t.length > n ? t.slice(0, n) + ' …' : t);

export function TextCard({ card, done, onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function run(fn: () => Promise<{ ok: boolean; value?: string; error?: string }>) {
    setBusy(true);
    setErr(null);
    const r = await fn().catch((e) => ({ ok: false, error: String(e) }) as { ok: boolean; value?: string; error?: string });
    setBusy(false);
    if (r.ok) onDone('✔ ' + (r.value ?? 'Erledigt.'));
    else setErr(r.error ?? 'Fehlgeschlagen.');
  }
  const text = card.kind === 'ersetzen' ? card.nachher : card.text;
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.jarvis.uiLog('Text kopiert');
  };

  return (
    <div className="action-card">
      {card.kind === 'text' && <div className="action-head">✍ FERTIGER TEXT</div>}
      {card.kind === 'einfuegen' && (
        <>
          <div className="action-head">✍ TEXT EINFÜGEN</div>
          <div className="action-row">
            <span>Wohin</span>
            <b>{card.app ?? 'in das zuletzt benutzte Fenster'}</b>
          </div>
          <div className="action-text-preview">{preview(card.text)}</div>
          <div className="hint">Jarvis holt das Programm nach vorne und fügt den Text an der Stelle des Cursors ein (Strg+V). Deine Zwischenablage bekommst du danach zurück.</div>
        </>
      )}
      {card.kind === 'ersetzen' && (
        <>
          <div className="action-head">✍ MARKIERTER TEXT – {card.label.toUpperCase()}</div>
          <div className="action-row">
            <span>Fenster</span>
            <b>{card.title}</b>
          </div>
          <div className="action-row">
            <span>Vorher</span>
          </div>
          <div className="action-text-preview old">{preview(card.vorher)}</div>
          <div className="action-row">
            <span>Nachher</span>
          </div>
          <div className="action-text-preview">{preview(card.nachher, 2000)}</div>
        </>
      )}
      {done ? (
        <div className="action-done">{done}</div>
      ) : (
        <div className="row action-buttons">
          {card.kind === 'text' && (
            <>
              <button className="btn small" disabled={busy} onClick={copy}>
                {copied ? '✔ Kopiert' : '📋 Kopieren'}
              </button>
              <button className="btn small" disabled={busy} onClick={() => run(() => window.jarvis.textToDocx(card.text))} title="Als .docx in Dokumente\Jarvis speichern und in Word öffnen">
                📄 Als Word-Datei
              </button>
              <button className="btn small" disabled={busy} onClick={() => run(() => window.jarvis.textInsert({ app: 'Word' }, card.text))} title="In das offene Word-Dokument einfügen (sonst neues Dokument)">
                ✍ In Word einfügen
              </button>
              <button className="btn small" disabled={busy} onClick={() => run(() => window.jarvis.textInsert({}, card.text))} title="In das Programm einfügen, das du zuletzt benutzt hast">
                ✍ Ins letzte Fenster
              </button>
            </>
          )}
          {card.kind === 'einfuegen' && (
            <>
              <button className="btn primary small" disabled={busy} onClick={() => run(() => window.jarvis.textInsert({ app: card.app }, card.text))}>
                Einfügen
              </button>
              <button className="btn ghost small" disabled={busy} onClick={() => onDone('Verworfen.')}>
                Verwerfen
              </button>
            </>
          )}
          {card.kind === 'ersetzen' && (
            <>
              <button className="btn primary small" disabled={busy} onClick={() => run(() => window.jarvis.textInsert({ hwnd: card.hwnd }, card.nachher))}>
                Ersetzen
              </button>
              <button className="btn small" disabled={busy} onClick={copy}>
                {copied ? '✔ Kopiert' : '📋 Kopieren'}
              </button>
              <button className="btn ghost small" disabled={busy} onClick={() => onDone('Verworfen.')}>
                Verwerfen
              </button>
            </>
          )}
        </div>
      )}
      {busy && <div className="hint">Einen Moment …</div>}
      {err && <div className="hint warn">{err}</div>}
    </div>
  );
}
