// 0.80: Knöpfe eines Programms anzeigen („Was kann ich in Word klicken?“). Ein Klick hier wählt nur aus –
// geklickt wird erst nach der Freigabe (Ja / Bestätigen). Gesperrte Knöpfe sind grau mit 🔒.
import { uiOverview, uiSpokenName, type UiItem } from '../../shared/uiControl';

interface Props {
  label: string;
  title: string;
  items: UiItem[];
  onPick: (item: UiItem) => void;
  onClose: () => void;
}

export function UiPanel({ label, title, items, onPick, onClose }: Props) {
  const list = uiOverview(items, 60);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Programm bedienen">
      <div className="modal transfer-panel ui-panel">
        <div className="modal-head">
          <strong>🖱 {label} bedienen</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          <p className="muted">Fenster: {title || label}</p>
          <ul className="ui-list">
            {list.map((x) => {
              const it = items.find((i) => i.name.replace(/\s+/g, ' ').trim() === x.name);
              return (
                <li key={x.name} className={x.blocked ? 'blocked' : ''}>
                  <span>
                    {x.blocked ? '🔒 ' : ''}
                    {uiSpokenName(x.name)} <small className="muted">({x.type})</small>
                  </span>
                  {!x.blocked && it && (
                    <button className="btn small" type="button" onClick={() => onPick(it)}>
                      Auswählen
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="hint">
            Sag zum Beispiel „Klick in {label} auf {list.find((x) => !x.blocked)?.name ? uiSpokenName(list.find((x) => !x.blocked)!.name) : 'Datei'}“. Jarvis klickt erst nach deinem „Ja“.
            Löschen, Senden, Bezahlen, Installieren, Teilen und Bestätigungen wie „OK“ klickst du immer selbst.
          </p>
        </div>
      </div>
    </div>
  );
}
