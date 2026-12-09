// 0.63: Fenster „Übertragen“ – Speicherkarte/USB-Stick wählen, Ordner wählen, kopieren + prüfen, danach optional Papierkorb.
import { useEffect, useState } from 'react';
import { gb, planFits, SOURCE_LABEL, type DriveInfo, type TransferSource } from '../../shared/transfer';

type Scan = { id: string; folder: string; label: string; files: number; bytes: number; truncated: boolean };
type Result = { jobId: string; copied: number; skipped: number; failed: string[]; failedCount: number; bytes: number; dest: string; verified: number; freeable: number; cancelled: boolean };

export function TransferPanel({ initial, onClose, onDone }: { initial: TransferSource | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [drives, setDrives] = useState<DriveInfo[] | null>(null);
  const [drive, setDrive] = useState<string>('');
  const [scan, setScan] = useState<Scan | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; bytes: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDrives = async () => {
    const r = await window.jarvis.transferDrives();
    const list = r.ok && r.value ? r.value : [];
    setDrives(list);
    if (list.length && !list.some((d) => d.root === drive)) setDrive(list[0].root);
  };
  const choose = async (src: TransferSource | 'custom') => {
    setError(null);
    setResult(null);
    setBusy('Ordner wird eingelesen …');
    const r = await window.jarvis.transferScan(src);
    setBusy(null);
    if (!r.ok) return setError(r.error ?? 'Ordner nicht lesbar.');
    if (r.value) setScan(r.value);
  };
  useEffect(() => {
    void loadDrives();
    if (initial) void choose(initial);
    return window.jarvis.onTransferProgress(setProgress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const d = drives?.find((x) => x.root === drive);
  const fits = scan && d ? planFits(scan.bytes, d.free) : false;

  const start = async () => {
    if (!scan || !d) return;
    setError(null);
    setBusy('Kopiere und prüfe …');
    setProgress({ done: 0, total: scan.files, bytes: 0 });
    const r = await window.jarvis.transferStart(scan.id, d.root);
    setBusy(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Das Übertragen hat nicht geklappt.');
    setResult(r.value);
    void loadDrives();
    onDone(
      `${r.value.cancelled ? 'Abgebrochen. ' : 'Fertig. '}${r.value.copied} Dateien kopiert${r.value.skipped ? `, ${r.value.skipped} waren schon da` : ''}${r.value.failedCount ? `, ${r.value.failedCount} gingen nicht` : ''}. Alles geprüft – deine Originale sind noch auf dem PC.`
    );
  };
  const trash = async () => {
    if (!result) return;
    setBusy('Verschiebe Originale in den Papierkorb …');
    const r = await window.jarvis.transferTrash(result.jobId);
    setBusy(null);
    setConfirmTrash(false);
    if (!r.ok || !r.value) return setError(r.error ?? 'Das hat nicht geklappt.');
    onDone(`${r.value.trashed} Originale liegen jetzt im Papierkorb (wiederherstellbar). Das macht etwa ${gb(r.value.freed)} frei, sobald du den Papierkorb leerst.`);
    setResult(null);
    setScan(null);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Übertragen">
      <div className="modal transfer-panel">
        <div className="modal-head">
          <strong>💾 AUF SPEICHERKARTE / USB-STICK ÜBERTRAGEN</strong>
          <button className="btn small" type="button" onClick={onClose} disabled={!!busy && !!progress && !result}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          <h4>1. Ziel</h4>
          {drives === null ? (
            <p className="muted">Suche Laufwerke …</p>
          ) : drives.length === 0 ? (
            <p className="warn">
              Keine Speicherkarte und kein USB-Stick gefunden. Bitte einstecken und{' '}
              <button className="link" type="button" onClick={() => void loadDrives()}>
                neu suchen
              </button>
              .
            </p>
          ) : (
            <div className="transfer-drives">
              {drives.map((x) => (
                <label key={x.root} className={x.root === drive ? 'active' : ''}>
                  <input type="radio" name="drive" checked={x.root === drive} onChange={() => setDrive(x.root)} />
                  {x.root} {x.label} · frei {gb(x.free)} von {gb(x.size)}
                </label>
              ))}
            </div>
          )}
          <h4>2. Was übertragen?</h4>
          <div className="transfer-sources">
            {(Object.keys(SOURCE_LABEL) as TransferSource[]).map((s) => (
              <button key={s} type="button" className="btn small" disabled={!!busy} onClick={() => void choose(s)}>
                {SOURCE_LABEL[s]}
              </button>
            ))}
            <button type="button" className="btn small" disabled={!!busy} onClick={() => void choose('custom')}>
              Ordner wählen …
            </button>
          </div>
          {scan && (
            <p>
              <b>{scan.label}</b>: {scan.files} Dateien, {gb(scan.bytes)} {scan.truncated && '(sehr viele Dateien – nur die ersten 200.000)'}
              {d && !fits && <span className="err"> – passt nicht auf {d.root} (frei {gb(d.free)})</span>}
            </p>
          )}
          {error && <p className="err">⚠ {error}</p>}
          {busy && <p className="muted">⏳ {busy}</p>}
          {progress && busy && (
            <div className="transfer-progress">
              <i style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
              <span>
                {progress.done} / {progress.total} · {gb(progress.bytes)}
              </span>
              <button className="btn small" type="button" onClick={() => void window.jarvis.transferCancel()}>
                Abbrechen
              </button>
            </div>
          )}
          {!result && (
            <button className="btn primary" type="button" disabled={!scan || !d || !fits || !!busy || scan.files === 0} onClick={() => void start()}>
              3. Kopieren (Originale bleiben)
            </button>
          )}
          {result && (
            <div className="transfer-result">
              <p>
                ✓ {result.copied} kopiert{result.skipped ? `, ${result.skipped} schon vorhanden` : ''}
                {result.failedCount ? `, ${result.failedCount} nicht möglich` : ''} → <code>{result.dest}</code>
              </p>
              {result.failed.length > 0 && (
                <details>
                  <summary>Nicht übertragen</summary>
                  <ul>{result.failed.map((f) => <li key={f}>{f}</li>)}</ul>
                </details>
              )}
              {result.verified > 0 &&
                (confirmTrash ? (
                  <div className="transfer-confirm">
                    <p>
                      Wirklich <b>{result.verified} Originale</b> vom PC in den <b>Papierkorb</b> verschieben? Sie sind geprüft auf der Karte; aus dem Papierkorb kannst du sie
                      jederzeit zurückholen.
                    </p>
                    <button className="btn danger" type="button" disabled={!!busy} onClick={() => void trash()}>
                      Ja, in den Papierkorb ({gb(result.freeable)})
                    </button>
                    <button className="btn" type="button" onClick={() => setConfirmTrash(false)}>
                      Nein, behalten
                    </button>
                  </div>
                ) : (
                  <button className="btn" type="button" onClick={() => setConfirmTrash(true)}>
                    Platz schaffen: Originale in den Papierkorb …
                  </button>
                ))}
            </div>
          )}
          <p className="hint">Es wird nie etwas überschrieben. Löschen nur in den Papierkorb, nur nach deinem Klick und nur für Dateien, die geprüft auf der Karte sind.</p>
        </div>
      </div>
    </div>
  );
}
