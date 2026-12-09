// 1.3.0 (Phase 8): Foto-Panel – sortiert nur lokal, löscht nie selbst.
// Löschvorschläge brauchen deine Freigabe pro Datei. Familienfotos bleiben privat.
import { useMemo, useState } from 'react';
import {
  deletionCandidates,
  findDuplicates,
  groupPhotos,
  photoSummary,
  suggestAlbums,
  type PhotoInfo,
} from '../../shared/photoOrganizer';

export function PhotoPanel({ photos, onScan }: { photos?: PhotoInfo[]; onScan?: (folder: string) => Promise<PhotoInfo[]> }) {
  const [scanned, setScanned] = useState<PhotoInfo[] | null>(null);
  const [approved, setApproved] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [folder, setFolder] = useState('');
  const [error, setError] = useState('');
  const list = scanned ?? photos ?? [];

  const groups = useMemo(() => groupPhotos(list), [list]);
  const dups = useMemo(() => findDuplicates(list), [list]);
  const candidates = useMemo(() => deletionCandidates(dups), [dups]);
  const albums = useMemo(() => suggestAlbums(groups), [groups]);
  const summary = useMemo(() => photoSummary(list), [list]);

  const scan = async () => {
    if (!onScan) return;
    if (!folder.trim()) {
      setError('Bitte zuerst den Foto-Ordner eintragen (z. B. C:\\Users\\User\\Pictures).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setScanned(await onScan(folder.trim()));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Der Ordner konnte nicht gelesen werden.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ padding: 12 }}>
      <h3 style={{ marginTop: 0 }}>🖼️ Fotos sortieren</h3>
      <div className="hint">Alles bleibt auf diesem PC – nichts wird hochgeladen, Familienfotos bleiben privat. Jarvis löscht nie selbst.</div>

      {onScan && (
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <input
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            placeholder="C:\Users\User\Pictures"
            style={{ flex: 1, minWidth: 240 }}
            aria-label="Foto-Ordner"
          />
          <button onClick={scan} disabled={busy}>
            {busy ? 'Ordner wird gelesen …' : '📁 Foto-Ordner einlesen'}
          </button>
        </div>
      )}
      {error && <div style={{ color: '#f87171', marginTop: 8 }}>{error}</div>}

      {list.length === 0 ? (
        <div className="hint" style={{ marginTop: 10 }}>Noch keine Fotos eingelesen. Wähle einen Ordner auf diesem PC – Jarvis liest nur die Dateiliste und das Aufnahmedatum.</div>
      ) : (
        <>
          <p>{summary}</p>

          <h4>Gruppen</h4>
          <ul style={{ paddingLeft: 18 }}>
            {groups.map((g) => (
              <li key={g.key}>{g.label}: {g.photos.length} Fotos</li>
            ))}
          </ul>

          <h4>Album-Vorschläge</h4>
          <ul style={{ paddingLeft: 18 }}>
            {albums.map((a) => (
              <li key={a.groupKey}>{a.name} – {a.reason}</li>
            ))}
          </ul>

          <h4>Duplikate</h4>
          {dups.groups.length === 0 ? (
            <div className="hint">{dups.honestNote}</div>
          ) : (
            <>
              <div className="hint">{dups.honestNote}</div>
              <div style={{ marginTop: 8, color: '#fbbf24' }}>
                ⚠️ Löschvorschläge – es wird nichts gelöscht, solange du nicht jede Datei einzeln freigibst:
              </div>
              {candidates.map((c) => (
                <label key={c.path} style={{ display: 'block', marginTop: 6 }}>
                  <input
                    type="checkbox"
                    checked={!!approved[c.path]}
                    onChange={(e) => setApproved((prev) => ({ ...prev, [c.path]: e.target.checked }))}
                  />{' '}
                  {c.path} <span className="hint">(Kopie von {c.keepPath} – Freigabe pro Datei nötig)</span>
                </label>
              ))}
              <button disabled style={{ marginTop: 10 }} title="Löschen ist hier bewusst deaktiviert">
                Ausgewählte löschen (nur nach deiner Freigabe pro Datei)
              </button>
              <div className="hint">Der Lösch-Knopf bleibt deaktiviert, bis du jede Datei einzeln freigegeben hast – Jarvis löscht nie ohne deine Freigabe.</div>
            </>
          )}
        </>
      )}
    </div>
  );
}
