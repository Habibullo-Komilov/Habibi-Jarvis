import './tools-agent.css';

type Tool = {
  name: string;
  detail: string;
  status: string;
  command?: string;
};

const TOOLS: Tool[] = [
  { name: 'Gesprächsverlauf', detail: 'Kontext für diesen Chat', status: 'LOKAL' },
  { name: 'Gmail', detail: 'Neue E-Mails anzeigen', status: 'KONTO NÖTIG', command: 'Zeig meine neuen Mails' },
  { name: 'Kalender', detail: 'Heutige Termine anzeigen', status: 'KONTO NÖTIG', command: 'Was steht heute in meinem Kalender?' },
  { name: 'Kontakte', detail: 'Gespeicherte Kontakte anzeigen', status: 'LOKAL', command: 'Zeig meine Kontakte' },
  { name: 'Aufgaben & Notizen', detail: 'Lokale Liste anzeigen', status: 'LOKAL', command: 'Zeig meine Aufgabenliste' }
];

interface Props {
  busy: boolean;
  onClose: () => void;
  onSend: (text: string) => void;
}

export function ToolsAgentPanel({ busy, onClose, onSend }: Props) {
  return (
    <div className="modal-backdrop tools-agent-backdrop" role="dialog" aria-modal="true" aria-label="JARVIS Tools-Agent">
      <section className="tools-agent">
        <header className="tools-agent-head">
          <div>
            <div className="tools-agent-kicker">HABIBI J.A.R.V.I.S. · WORKFLOW</div>
            <h2>Tools-Agent</h2>
            <p>Ein Einstiegspunkt für Funktionen, die in JARVIS bereits vorhanden sind.</p>
          </div>
          <button type="button" className="btn small" onClick={onClose}>Schließen</button>
        </header>

        <div className="agent-flow" aria-label="Ablauf: Anfrage, JARVIS Tools-Agent, vorhandene Werkzeuge">
          <div className="agent-input">ANFRAGE <span>Text oder Sprache</span></div>
          <div className="agent-wire" aria-hidden="true"><i /></div>
          <div className="agent-core">
            <div className="agent-orb" aria-hidden="true"><span>HJ</span></div>
            <div><strong>J.A.R.V.I.S.</strong><span>Tools-Agent</span></div>
            <div className="agent-ready"><i />BEREIT</div>
          </div>
          <div className="agent-wire" aria-hidden="true"><i /></div>
          <div className="agent-chain">KI-KETTE<span>Antwort im Chat</span></div>
        </div>

        <div className="agent-connector-label">VERFÜGBARE WERKZEUGE</div>
        <div className="agent-tools">
          {TOOLS.map((tool, index) => (
            <article className="agent-tool" key={tool.name}>
              <div className={`agent-tool-icon${index === 0 ? ' memory' : ''}`} aria-hidden="true">
                {index === 0 ? '▤' : index === 1 ? '✉' : index === 2 ? '▦' : index === 3 ? '◉' : '✓'}
              </div>
              <strong>{tool.name}</strong>
              <span>{tool.detail}</span>
              <small>{tool.status}</small>
              {tool.command && (
                <button type="button" disabled={busy} onClick={() => onSend(tool.command!)}>
                  Öffnen
                </button>
              )}
            </article>
          ))}
        </div>

        <footer className="tools-agent-note">
          Gmail und Kalender verwenden nur die in JARVIS eingerichtete Verbindung. Externe Dienste wie SerpAPI sowie neue Schreibaktionen sind hier nicht eingerichtet.
          Kontaktänderungen müssen weiterhin separat geprüft und bestätigt werden.
        </footer>
      </section>
    </div>
  );
}
