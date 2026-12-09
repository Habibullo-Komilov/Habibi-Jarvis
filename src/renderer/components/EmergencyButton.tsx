// 0.98: Dezenter Notfall-Ringknopf (unten rechts) – ersetzt den großen roten Block.
// Ruhig und elegant: schmaler roter Ring, Kreuz in der Mitte, Beschriftung „Notfall“ darunter.
// Der Ablauf selbst bleibt unverändert (EmergencyFlow); hier wird nur gestartet (echt oder Test).
import { EMERGENCY_BUTTON } from '../../shared/uiControls';

interface Props {
  /** Notfall-Ablauf starten: false = echt, true = Testmodus (ruft nichts an) */
  onStart: (testMode: boolean) => void;
}

export function EmergencyButton({ onStart }: Props) {
  return (
    <div className="notfall-dock">
      <button
        type="button"
        className="notfall-ring"
        onClick={() => onStart(false)}
        title={EMERGENCY_BUTTON.title}
        aria-label="Notfall-Hilfe starten"
      >
        <span className="notfall-ring-symbol" aria-hidden="true">
          {EMERGENCY_BUTTON.symbol}
        </span>
      </button>
      <span className="notfall-dock-label" aria-hidden="true">
        {EMERGENCY_BUTTON.label}
      </span>
      <button
        type="button"
        className="notfall-testlink"
        onClick={() => onStart(true)}
        title={EMERGENCY_BUTTON.testTitle}
        aria-label="Notfall-Ablauf testen – ruft nichts an"
      >
        {EMERGENCY_BUTTON.testLabel}
      </button>
    </div>
  );
}
