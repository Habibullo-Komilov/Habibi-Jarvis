// 0.42: Galerie weiterer echter Stimmen (Piper, kostenlos, offline).
// Hörprobe = kleine MP3 von der offiziellen Piper-Beispielseite (vor dem Download).
// Laden nur nach Klick + zweitem Klick „Ja, laden“ (echte Mausklicks); Fortschritt sichtbar; Prüfsumme im Hauptprozess.
import { useEffect, useRef, useState } from 'react';
import { genderText, piperVoiceInfo } from '../../shared/voices';
import { sizeText } from '../../shared/piperCatalog';

interface Props {
  /** Sprache der Einstellungen – diese Stimmen zuerst */
  lang: string;
  onInstalled: () => void;
  onSelect: (id: string) => void;
  /** gewählte Stimmen („piper:…“) */
  selectedIds: string[];
}

interface Row {
  id: string;
  bytes: number;
  installed: boolean;
}

export function VoiceGallery({ lang, onInstalled, onSelect, selectedIds }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [ask, setAsk] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ id: string; pct: number } | null>(null);
  const [msg, setMsg] = useState('');
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const load = () =>
    void window.jarvis
      .piperCatalog()
      .then(setRows)
      .catch(() => setRows([]));
  useEffect(load, []);
  useEffect(() => window.jarvis.onPiperProgress((p) => setBusy((b) => (b && b.id === p.id ? { id: p.id, pct: p.pct } : b))), []);
  useEffect(
    () => () => {
      audio.current?.pause();
    },
    []
  );

  async function probe(id: string) {
    audio.current?.pause();
    setPlaying(id);
    setMsg('');
    const r = await window.jarvis.piperSample(id);
    if (!r.ok || !r.value) {
      setPlaying(null);
      return setMsg(r.error ?? 'Hörprobe nicht erreichbar.');
    }
    const url = URL.createObjectURL(new Blob([r.value], { type: 'audio/mpeg' }));
    const a = new Audio(url);
    audio.current = a;
    a.onended = () => {
      setPlaying(null);
      URL.revokeObjectURL(url);
    };
    a.play().catch(() => setPlaying(null));
  }

  async function download(id: string) {
    setAsk(null);
    setBusy({ id, pct: 0 });
    setMsg('');
    const r = await window.jarvis.piperDownload(id);
    setBusy(null);
    if (!r.ok) return setMsg(r.error ?? 'Laden fehlgeschlagen.');
    setMsg(r.value?.test ? '(Test) Laden wäre jetzt gestartet.' : 'Fertig geladen und geprüft. Du kannst die Stimme jetzt auswählen.');
    load();
    onInstalled();
  }

  const sorted = [...rows].sort((a, b) => (a.id.startsWith(lang) === b.id.startsWith(lang) ? 0 : a.id.startsWith(lang) ? -1 : 1));
  return (
    <div className="vg">
      <div className="vg-hint">
        Alles echte Sprecherinnen und Sprecher (Piper, kostenlos, läuft offline). Die Hörprobe kommt aus dem Internet; geladen wird erst nach deinem Ja.
      </div>
      {sorted.map((row) => {
        const info = piperVoiceInfo(row.id);
        if (!info) return null;
        const sel = selectedIds.includes(`piper:${row.id}`);
        return (
          <div key={row.id} className="vg-row">
            <div className="vg-name">
              <b>{info.name}</b>
              <span>
                {row.id.startsWith('de') ? 'Deutsch' : 'Englisch (britisch)'} · {genderText(info.gender)}
                {info.note ? ` · ${info.note}` : ''} · {sizeText(row.bytes)}
              </span>
            </div>
            <div className="vg-btns">
              <button type="button" className="btn ghost" tabIndex={-1} disabled={playing === row.id} onClick={() => void probe(row.id)}>
                {playing === row.id ? '♪ …' : '▶ Hörprobe'}
              </button>
              {row.installed ? (
                sel ? (
                  <span className="vs-selected">✓ Ausgewählt</span>
                ) : (
                  <button type="button" className="btn" tabIndex={-1} onClick={() => onSelect(row.id)}>
                    Auswählen
                  </button>
                )
              ) : busy?.id === row.id ? (
                <span className="vg-busy">Lade … {busy.pct} %</span>
              ) : ask === row.id ? (
                <>
                  <button type="button" className="btn primary" tabIndex={-1} onClick={(e) => e.detail > 0 && void download(row.id)}>
                    Ja, laden ({sizeText(row.bytes)})
                  </button>
                  <button type="button" className="btn ghost" tabIndex={-1} onClick={() => setAsk(null)}>
                    Nein
                  </button>
                </>
              ) : (
                <button type="button" className="btn" tabIndex={-1} disabled={!!busy} onClick={() => setAsk(row.id)}>
                  ⬇ Laden
                </button>
              )}
            </div>
          </div>
        );
      })}
      {msg && <div className="vg-msg">{msg}</div>}
    </div>
  );
}
