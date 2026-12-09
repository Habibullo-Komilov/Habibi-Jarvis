// 0.50: Speicher-Assistent – Jarvis zeigt, was Platz belegt; DU entscheidest per echtem Klick.
// Papierkorb (wiederherstellbar), Ordner zeigen, auf Speicherkarte verschieben (geprüft), Apps nur über Windows deinstallieren.
import { useEffect, useState } from 'react';
import { bytesText, type StorageFile, type StorageReport } from '../../shared/storage';

interface Props {
  onClose: () => void;
}

const KIND: Record<StorageFile['kind'], string> = { video: '🎬', bild: '🖼', archiv: '🗜', installer: '📦', dokument: '📄', musik: '🎵', sonstiges: '📁' };
const short = (p: string) => p.replace(/^.*?\\Users\\[^\\]+\\/i, '');
const real = (e: React.MouseEvent) => e.nativeEvent.isTrusted && e.detail > 0;

export function StoragePanel({ onClose }: Props) {
  const [rep, setRep] = useState<StorageReport | null>(null);
  const [busy, setBusy] = useState(true);
  const [done, setDone] = useState<Record<string, string>>({});
  const [freed, setFreed] = useState(0);
  const [msg, setMsg] = useState('');

  const load = () => {
    setBusy(true);
    void window.jarvis
      .storageScan()
      .then(setRep)
      .catch(() => setMsg('Das Durchsuchen hat nicht geklappt.'))
      .finally(() => setBusy(false));
  };
  useEffect(load, []);

  async function trash(f: StorageFile, e: React.MouseEvent) {
    if (!real(e)) return;
    if (!confirm(`„${short(f.path)}“ (${bytesText(f.size)}) in den Papierkorb legen?\n\nDu kannst sie dort wiederherstellen.`)) return;
    const r = await window.jarvis.storageTrash(f.path);
    if (r.ok) {
      setDone((d) => ({ ...d, [f.path]: r.value?.test ? '(Test)' : 'im Papierkorb' }));
      setFreed((x) => x + (r.value?.freed ?? 0));
    } else setMsg(r.error ?? 'Fehler.');
  }
  async function toCard(f: StorageFile, letter: string, e: React.MouseEvent) {
    if (!real(e)) return;
    if (!confirm(`„${short(f.path)}“ (${bytesText(f.size)}) auf die Speicherkarte ${letter}: verschieben?\n\nJarvis kopiert, prüft die Kopie und legt das Original erst dann in den Papierkorb.`)) return;
    setDone((d) => ({ ...d, [f.path]: 'wird kopiert …' }));
    const r = await window.jarvis.storageToCard(f.path, letter);
    if (r.ok) {
      setDone((d) => ({ ...d, [f.path]: r.value?.test ? '(Test)' : `auf Karte ${letter}:` }));
      setFreed((x) => x + (r.value?.freed ?? 0));
    } else {
      setDone((d) => ({ ...d, [f.path]: '' }));
      setMsg(r.error ?? 'Fehler.');
    }
  }

  const drive = rep?.drives[0];
  const row = (f: StorageFile) => (
    <div key={f.path} className="sp-row">
      <div className="sp-name" title={f.path}>
        {KIND[f.kind]} {short(f.path)}
        <span>
          {bytesText(f.size)} · {new Date(f.mtime).toLocaleDateString('de-DE')}
        </span>
      </div>
      {done[f.path] ? (
        <span className="sp-done">{done[f.path]}</span>
      ) : (
        <div className="sp-btns">
          <button type="button" className="btn ghost small" tabIndex={-1} onClick={() => void window.jarvis.storageShow(f.path)}>
            Zeigen
          </button>
          {drive && (
            <button type="button" className="btn small" tabIndex={-1} onClick={(e) => void toCard(f, drive.letter, e)}>
              Auf Karte {drive.letter}:
            </button>
          )}
          <button type="button" className="btn small danger" tabIndex={-1} onClick={(e) => void trash(f, e)}>
            Papierkorb
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel storage-panel" role="dialog" aria-label="Speicher-Assistent">
        <div className="panel-title">
          ◈ SPEICHER-ASSISTENT
          <span className="spacer" />
          <button className="btn ghost small" onClick={load} disabled={busy}>
            Neu prüfen
          </button>
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>
        {busy && <div className="hint">Ich schaue nach, was Platz belegt … (bis zu 30 Sekunden, es wird nichts verändert)</div>}
        {rep && (
          <>
            <div className="sp-sum">
              <div>
                <b>C: {bytesText(rep.disk.free)} frei</b> von {bytesText(rep.disk.total)} ({Math.round((1 - rep.disk.free / Math.max(1, rep.disk.total)) * 100)} % belegt)
                {freed > 0 && <span className="sp-freed"> · gerade frei gemacht: {bytesText(freed)}</span>}
              </div>
              <div className="sp-chips">
                <span>Papierkorb {bytesText(rep.recycleBin)}</span>
                <span>Temp-Dateien {bytesText(rep.temp)}</span>
                <span>Offline-Gehirn {bytesText(rep.models)}</span>
                <span>{drive ? `Speicherkarte ${drive.letter}: ${bytesText(drive.free)} frei` : 'Keine Speicherkarte erkannt'}</span>
              </div>
              <div className="row">
                <button type="button" className="btn small" onClick={() => void window.jarvis.storageSettings('cleanup')}>
                  Windows-Aufräumen öffnen (Temp, Papierkorb)
                </button>
                <button type="button" className="btn small" onClick={() => void window.jarvis.storageSettings('apps')}>
                  Apps deinstallieren (Windows)
                </button>
              </div>
              {!rep.complete && <div className="hint">Nicht alles durchsucht (Zeitgrenze). „Neu prüfen“ geht weiter in die Tiefe nicht – die größten Brocken sind aber dabei.</div>}
            </div>

            {rep.areas.length > 0 && (
              <>
                <h3>Große geschützte Bereiche (nur zur Info)</h3>
                <div className="hint">Hier löscht Jarvis nichts. Platz sparen hier nur über „Apps deinstallieren“ oder Windows-Aufräumen.</div>
                <div className="sp-folders">
                  {rep.areas.map((a) => (
                    <span key={a.name} className="sp-folder">
                      {a.name} <b>{a.complete ? '' : 'mind. '}{bytesText(a.size)}</b>
                    </span>
                  ))}
                </div>
              </>
            )}
            <h3>Größte eigene Ordner</h3>
            <div className="sp-folders">
              {rep.folders.map((f) => (
                <span key={f.path} className="sp-folder" title={f.path}>
                  {f.name} <b>{bytesText(f.size)}</b>
                </span>
              ))}
            </div>

            {rep.oldDownloads.length > 0 && (
              <>
                <h3>Alte Downloads und Installer (meist nicht mehr nötig)</h3>
                {rep.oldDownloads.map(row)}
              </>
            )}
            <h3>Größte Dateien</h3>
            {rep.bigFiles.length ? rep.bigFiles.filter((f) => !rep.oldDownloads.some((o) => o.path === f.path)).map(row) : <div className="hint">Keine einzelnen Dateien über 100 MB gefunden.</div>}

            <h3>Größte Apps</h3>
            <div className="hint">Deinstallieren geht über Windows – Jarvis öffnet dir die Liste, du entscheidest dort.</div>
            {rep.apps.map((a) => (
              <div key={a.name} className="sp-row">
                <div className="sp-name">
                  {a.name}
                  <span>
                    {bytesText(a.sizeBytes)}
                    {a.publisher ? ` · ${a.publisher}` : ''}
                  </span>
                </div>
              </div>
            ))}
          </>
        )}
        {msg && <div className="hint warn">{msg}</div>}
      </div>
    </div>
  );
}
