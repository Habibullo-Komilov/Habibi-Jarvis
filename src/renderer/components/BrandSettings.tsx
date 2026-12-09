// 0.83: Einstellungen → Allgemein → „Mein Business-Design“ – Firmenname, Slogan, Farben, Schrift, Logo, mit Live-Vorschau.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BRAND_FONTS, brandFont, cleanBrand, contrast, inkOnWhite, readableOn, type Brand } from '../../shared/brand';
import type { Settings } from '../../shared/types';

/** Schnellauswahl – gut lesbare Farbpaare */
const PRESETS: { label: string; primary: string; accent: string }[] = [
  { label: 'Marine & Gold', primary: '#0E3B5E', accent: '#E8B54A' },
  { label: 'Anthrazit & Orange', primary: '#2B2D33', accent: '#FF8A1F' },
  { label: 'Waldgrün & Creme', primary: '#1F4D3A', accent: '#E9D8A6' },
  { label: 'Bordeaux & Rosé', primary: '#5A1E2B', accent: '#F2B5B5' },
  { label: 'Petrol & Türkis', primary: '#0B4F5C', accent: '#4FD1C5' }
];

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => Promise<void>;
}

export function BrandSettings({ settings, onChange }: Props) {
  const saved = cleanBrand(settings.brand);
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const [draft, setDraft] = useState<Brand>(saved);
  const dirty = useRef(false);
  const [logo, setLogo] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const key = JSON.stringify(saved);

  // Änderungen von außen (Sprachbefehl, Logo) übernehmen – Texte nur, wenn sie wirklich anders sind (sonst verschwindet ein gerade getipptes Leerzeichen)
  useEffect(() => {
    if (dirty.current) return;
    const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
    setDraft((d) => ({ ...saved, name: tidy(d.name) === saved.name ? d.name : saved.name, slogan: tidy(d.slogan) === saved.slogan ? d.slogan : saved.slogan }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Speichern 400 ms nach der letzten Änderung (Farbwähler meldet sonst jede Bewegung)
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(() => {
      dirty.current = false;
      void onChange({ brand: { ...draft, logo: savedRef.current.logo } });
    }, 400);
    return () => clearTimeout(t);
  }, [draft, onChange]);
  useEffect(() => {
    void window.jarvis.brandLogo().then(setLogo);
  }, [saved.logo]);

  const set = (p: Partial<Brand>) => {
    dirty.current = true;
    setDraft((d) => ({ ...d, ...p }));
  };

  async function pickLogo() {
    setBusy(true);
    setMsg(null);
    const r = await window.jarvis.brandPickLogo();
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.error ?? 'Das Logo ließ sich nicht übernehmen.', ok: false });
    if (!r.value) return;
    setLogo(r.value.dataUrl);
    setMsg({ text: `✔ Logo übernommen (${r.value.width} × ${r.value.height} Pixel). Dein Original bleibt, wo es ist – Jarvis nutzt eine Kopie.`, ok: true });
  }
  async function removeLogo() {
    const r = await window.jarvis.brandRemoveLogo();
    if (!r.ok) return setMsg({ text: r.error ?? 'Das hat nicht geklappt.', ok: false });
    setLogo('');
    setMsg({ text: 'Logo entfernt. Dein Original-Bild ist davon nicht betroffen.', ok: true });
  }

  const b = draft;
  const font = brandFont(b).css;
  const onP = readableOn(b.primary);
  const ink = inkOnWhite(b.primary);
  const similar = contrast(b.primary, b.accent) < 1.4;
  const foot = [b.name, b.slogan].filter(Boolean).join(' · ');
  const slide: CSSProperties = { width: 224, height: 126, borderRadius: 6, position: 'relative', overflow: 'hidden', fontFamily: font, boxShadow: '0 1px 4px rgba(0,0,0,.35)', flex: '0 0 auto' };

  return (
    <>
      <label className="field-label">Mein Business-Design (0.83)</label>
      <label className="check">
        <input type="checkbox" checked={b.on} onChange={(e) => set({ on: e.target.checked })} /> Für meine Präsentationen, Word-Dateien, Flyer und Excel-Tabellen verwenden
      </label>
      <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <input className="input" style={{ flex: '1 1 180px' }} value={b.name} maxLength={60} placeholder="Firmenname" aria-label="Firmenname" onChange={(e) => set({ name: e.target.value })} />
        <input className="input" style={{ flex: '2 1 240px' }} value={b.slogan} maxLength={100} placeholder="Slogan (optional)" aria-label="Slogan" onChange={(e) => set({ slogan: e.target.value })} />
      </div>
      <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <label className="row" style={{ gap: 6 }}>
          Hauptfarbe <input type="color" value={b.primary.toLowerCase()} aria-label="Hauptfarbe" onChange={(e) => set({ primary: e.target.value.toUpperCase() })} />
        </label>
        <label className="row" style={{ gap: 6 }}>
          Akzentfarbe <input type="color" value={b.accent.toLowerCase()} aria-label="Akzentfarbe" onChange={(e) => set({ accent: e.target.value.toUpperCase() })} />
        </label>
        <select className="input" style={{ flex: '1 1 200px' }} value={b.font} aria-label="Schrift" onChange={(e) => set({ font: e.target.value as Brand['font'] })}>
          {BRAND_FONTS.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      <div className="row" style={{ marginTop: 6, flexWrap: 'wrap', gap: 6 }}>
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className="btn small ghost" title={p.label} onClick={() => set({ primary: p.primary, accent: p.accent })}>
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: p.primary, marginRight: 3, verticalAlign: 'middle' }} />
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: p.accent, marginRight: 5, verticalAlign: 'middle' }} />
            {p.label}
          </button>
        ))}
      </div>
      {similar && <div className="hint warn">⚠ Haupt- und Akzentfarbe sind sich sehr ähnlich – Linien und Punkte fallen dann kaum auf.</div>}
      <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn small" disabled={busy} onClick={() => void pickLogo()}>
          {busy ? '⏳' : logo ? 'Anderes Logo wählen …' : 'Logo wählen …'}
        </button>
        {logo && (
          <button type="button" className="btn small ghost" onClick={() => void removeLogo()}>
            Logo entfernen
          </button>
        )}
        <span className="hint" style={{ marginTop: 0 }}>
          PNG oder JPG, höchstens 2 MB
        </span>
      </div>
      {msg && (
        // „warn“/„ok-text“: bleibt sichtbar, auch wenn die Hilfetexte (ⓘ) ausgeblendet sind
        <div className={'hint ' + (msg.ok ? 'ok-text' : 'warn')}>{msg.text}</div>
      )}
      {/* Vorschau: Titelfolie und Inhaltsfolie */}
      <div className="row" style={{ marginTop: 10, gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }} aria-label="Vorschau">
        <div style={{ ...slide, background: b.primary, color: onP }}>
          {logo && (
            <div style={{ position: 'absolute', left: 12, top: 10, background: '#fff', borderRadius: 4, padding: '3px 5px' }}>
              <img src={logo} alt="Logo" style={{ display: 'block', maxWidth: 70, maxHeight: 22 }} />
            </div>
          )}
          <div style={{ position: 'absolute', left: 16, top: 52, width: 30, height: 2, background: b.accent }} />
          <div style={{ position: 'absolute', left: 16, top: 58, right: 12, fontWeight: 700, fontSize: 14 }}>Beispiel-Präsentation</div>
          <div style={{ position: 'absolute', left: 16, top: 82, right: 12, fontSize: 9 }}>
            <b>{b.name || 'Firmenname'}</b>
            {b.slogan ? ` · ${b.slogan}` : ''}
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, background: b.accent }} />
        </div>
        <div style={{ ...slide, background: '#fff', color: '#262626' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, background: b.primary }} />
          <div style={{ position: 'absolute', left: 16, top: 10, fontWeight: 700, fontSize: 12, color: ink }}>Unser Angebot</div>
          <div style={{ position: 'absolute', left: 16, top: 28, width: 24, height: 2, background: b.accent }} />
          <div style={{ position: 'absolute', left: 16, top: 38, fontSize: 9, lineHeight: 1.6 }}>
            {['Beratung vor Ort', 'Faire Preise', 'Schnelle Termine'].map((t) => (
              <div key={t}>
                <span style={{ display: 'inline-block', width: 5, height: 5, background: b.accent, marginRight: 5, verticalAlign: 'middle' }} />
                {t}
              </div>
            ))}
          </div>
          {foot && <div style={{ position: 'absolute', left: 16, right: 58, bottom: 6, fontSize: 7, color: '#7f7f7f', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{foot}</div>}
          {logo && <img src={logo} alt="" style={{ position: 'absolute', right: 8, bottom: 6, maxWidth: 44, maxHeight: 14 }} />}
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={b.all} onChange={(e) => set({ all: e.target.checked })} /> Auch für Schule, Pflege und Feiern verwenden (sonst nur für Business-Themen – deine Ausbildungs-Präsentationen bleiben dann im Schul-Design)
      </label>
      <div className="hint">
        Gilt für Präsentationen (Titelfolie mit Logo, Farben, Schrift), Ausarbeitungen und Word-Dateien (Kopfzeile mit Logo, Fußzeile mit Seitenzahl), Flyer (Farben, Logo,
        Firmenname) und Excel-Tabellen (Farben, Schrift, Firmenname im Druckkopf – ohne Logo). Alles bleibt auf diesem Laptop, kostet nichts. Sag „Business-Design an“ oder „aus“.
      </div>
    </>
  );
}
