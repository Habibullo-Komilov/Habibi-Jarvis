// 1.3.0 (Phase 8): Nutzungs-Übersicht als Abschnitt im Echte-Funktionen-Panel.
// Ehrlich: nur lokale Zähler + Zeitpunkt, keine Inhalte, keine Cloud.
// Ausblenden versteckt nur die Anzeige – gelöscht wird nichts.
import {
  longUnused,
  usagePrivacyNote,
  usageRanking,
  usageSummary,
  type LabelMap,
  type UsageStats,
} from '../../shared/usageStats';

interface Props {
  stats: UsageStats;
  /** „Jetzt" für die Lange-nicht-genutzt-Berechnung (Standard: aktuelle Zeit). */
  now?: Date;
  /** Panel aus-/einblenden. Ohne Callback werden keine Knöpfe gezeigt. */
  onTogglePanelHidden?: (panelId: string) => void;
  labels?: LabelMap;
}

export function UsageStatsSection({ stats, now, onTogglePanelHidden, labels }: Props) {
  const at = now ?? new Date();
  const ranking = usageRanking(stats, labels);
  const unused = longUnused(stats, at, 14, labels);
  const hidden = new Set(stats.hiddenPanels);

  return (
    <div className="card" style={{ padding: 12, marginTop: 14 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong>📊 Deine Nutzung</strong>
        <span className="hint">nur Zähler, keine Inhalte</span>
      </div>

      <div className="hint" role="status" style={{ marginTop: 6 }}>
        {usageSummary(stats, at, labels)}
      </div>

      {ranking.length === 0 ? (
        <div className="hint" style={{ marginTop: 10 }}>
          Noch keine Nutzung gezählt – öffne einfach eine Funktion, dann steht sie hier.
        </div>
      ) : (
        <div style={{ marginTop: 10 }}>
          <strong>Am meisten genutzt</strong>
          {ranking.map((r, i) => (
            <div key={r.functionId} className="row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
              <span>
                {i + 1}. {r.label}
              </span>
              <span className="hint">
                {r.count}×
                {r.lastUsedAt
                  ? ` · zuletzt ${new Date(r.lastUsedAt).toLocaleDateString('de-DE')}`
                  : ''}
              </span>
            </div>
          ))}
        </div>
      )}

      {unused.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <strong>Lange nicht genutzt</strong>
          <div className="hint" style={{ marginTop: 2 }}>
            Seit über 14 Tagen ungenutzt oder noch nie geöffnet. Ausblenden versteckt nur die Anzeige – deine Zähler bleiben.
          </div>
          {unused.map((u) => (
            <div key={u.functionId} className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
              <span>
                {u.label} <span className="hint">– {u.text}</span>
                {hidden.has(u.functionId) && <span className="hint"> · ausgeblendet</span>}
              </span>
              {onTogglePanelHidden && (
                <button
                  type="button"
                  className="btn small"
                  onClick={() => onTogglePanelHidden(u.functionId)}
                  title={hidden.has(u.functionId) ? 'Panel wieder anzeigen' : 'Panel ausblenden (löscht nichts)'}
                >
                  {hidden.has(u.functionId) ? 'Wieder anzeigen' : 'Ausblenden'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="hint" role="note" style={{ marginTop: 12 }}>
        🔒 {usagePrivacyNote()}
      </div>
    </div>
  );
}
