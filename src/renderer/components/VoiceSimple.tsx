// 0.36: Reiter „Stimme“ wie im Soll-Bild (docs/design-referenz/soll/soll-einstellungen.png):
// Stimmen-Karten (Probe/Auswählen), Tempo, Lautstärke, „Kurz antworten“, „Immer dieselbe Stimme“.
import { useEffect, useState } from 'react';
import type { Settings } from '../../shared/types';
import { voiceLangOf, type VoiceInfo } from '../../shared/voices';
import { loadVoiceCatalog } from '../lib/voiceCatalog';
import { VoiceGallery } from './VoiceGallery';

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => Promise<void>;
  onPreview: (voice: VoiceInfo) => void;
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={'vs-toggle' + (on ? ' on' : '')} onClick={onClick} />;
}

export function VoiceSimple({ settings, onChange, onPreview }: Props) {
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [reload, setReload] = useState(0);
  const [gallery, setGallery] = useState(false);
  useEffect(() => {
    void loadVoiceCatalog()
      .then(setVoices)
      .catch(() => setVoices([]));
  }, [reload]);
  const lang = voiceLangOf(settings.speechLang) ?? 'de';
  // Piper (natürlich) zuerst, höchstens zwei Karten – wie im Soll-Bild
  const list = voices.filter((v) => v.lang === lang).sort((a, b) => (a.engine === b.engine ? 0 : a.engine === 'piper' ? -1 : 1));
  const current = settings.voicePerLang[lang] || settings.voiceDefault || list[0]?.id || '';
  // 0.42: alle echten (Piper-)Stimmen zeigen, dazu höchstens eine Windows-Stimme
  const ordered = [...list.filter((v) => v.id === current), ...list.filter((v) => v.id !== current)];
  const shown = [...ordered.filter((v) => v.engine === 'piper' || v.id === current), ...ordered.filter((v) => v.engine !== 'piper' && v.id !== current).slice(0, 1)];
  // Tempo: Piper nimmt die Dehnung (größer = langsamer), Windows die Rate – beide Regler gleich bewegen
  const tempo = Math.round(((1.6 - settings.piperLengthScale) / 0.9) * 100);
  const setTempo = (pct: number) => {
    const p = Math.max(0, Math.min(100, pct)) / 100;
    void onChange({ piperLengthScale: Math.round((1.6 - p * 0.9) * 100) / 100, speechRate: Math.round((0.6 + p * 1.0) * 100) / 100 });
  };
  return (
    <div className="vs">
      <h1 className="vs-h1">Stimme</h1>
      <div className="vs-sub">Wie Jarvis spricht. Du kannst auch einfach sagen: „Jarvis, andere Stimme.“</div>
      <div className="vs-cards">
        {shown.map((v) => {
          const sel = v.id === current;
          return (
            <div key={v.id} className={'vs-card' + (sel ? ' sel' : '')}>
              <b>{v.name}</b>
              <p>
                {lang === 'de' ? 'Deutsch' : v.lang} · {v.engine === 'piper' ? 'echte Stimme' : 'Windows'}
                {v.note ? ` · ${v.note}` : ''} · offline
              </p>
              <div className="vs-row">
                <button className="btn ghost" onClick={() => onPreview(v)}>
                  ▶ Probe
                </button>
                {sel ? (
                  <span className="vs-selected">✓ Ausgewählt</span>
                ) : (
                  <button className="btn" onClick={() => void onChange({ voicePerLang: { ...settings.voicePerLang, [lang]: v.id }, voiceDefault: v.id })}>
                    Auswählen
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <button type="button" className="vs-card add" onClick={() => setGallery((g) => !g)}>
          <b>{gallery ? '− Weitere Stimmen ausblenden' : '+ Weitere Stimmen'}</b>
          <p>Echte Stimmen zum Anhören. Geladen wird erst nach deinem Ja.</p>
        </button>
      </div>
      {gallery && (
        <VoiceGallery
          lang={lang}
          onInstalled={() => setReload((n) => n + 1)}
          onSelect={(id) => void onChange({ voicePerLang: { ...settings.voicePerLang, [id.slice(0, 2)]: `piper:${id}` }, ...(id.slice(0, 2) === lang ? { voiceDefault: `piper:${id}` } : {}) })}
          selectedIds={Object.values(settings.voicePerLang).filter(Boolean) as string[]}
        />
      )}
      <div className="vs-set">
        <div>
          <b>Tempo</b>
          <p>Wie schnell Jarvis spricht</p>
        </div>
        <label className="vs-slider">
          langsamer
          <input type="range" min={0} max={100} value={tempo} onChange={(e) => setTempo(Number(e.target.value))} aria-label="Tempo" />
          schneller
        </label>
      </div>
      <div className="vs-set">
        <div>
          <b>Lautstärke</b>
        </div>
        <label className="vs-slider">
          leise
          <input type="range" min={10} max={100} value={Math.round(settings.voiceVolume * 100)} onChange={(e) => void onChange({ voiceVolume: Number(e.target.value) / 100 })} aria-label="Lautstärke" />
          laut
        </label>
      </div>
      <div className="vs-set">
        <div>
          <b>Mikrofon einrichten</b>
          <p>{settings.micSetupResult ? `Zuletzt: ${settings.micSetupResult}` : 'Du liest 8 Sätze vor, Jarvis wählt die beste Einstellung.'}</p>
        </div>
        <button className="btn" onClick={() => window.dispatchEvent(new Event('jarvis:mic-setup'))}>
          Einrichten
        </button>
      </div>
      <div className="vs-set">
        <div>
          <b>Sprache automatisch erkennen</b>
          <p>Aus: Jarvis hört fest auf Deutsch (am genauesten). An: Er erkennt auch Englisch, Russisch, Persisch und andere Sprachen.</p>
        </div>
        <Toggle label="Sprache automatisch erkennen" on={settings.sttAutoLang} onClick={() => void onChange({ sttAutoLang: !settings.sttAutoLang })} />
      </div>
      <div className="vs-set">
        <div>
          <b>Kurz antworten</b>
          <p>Gesprochen höchstens 2 Sätze, Details im Fenster</p>
        </div>
        <Toggle label="Kurz antworten" on={settings.speakShort} onClick={() => void onChange({ speakShort: !settings.speakShort })} />
      </div>
      <div className="vs-set">
        <div>
          <b>Mehr Zeit zum Sprechen</b>
          <p>Aus: Jarvis antwortet schneller (wartet 1 Sekunde nach deinem letzten Wort). An: Er wartet länger, gut bei langen Pausen.</p>
        </div>
        <Toggle label="Mehr Zeit zum Sprechen" on={settings.morePause} onClick={() => void onChange({ morePause: !settings.morePause })} />
      </div>
      <div className="vs-set">
        <div>
          <b>Butler-Stil</b>
          <p>Ruhig und höflich wie ein Butler („Sehr gern.“, „Erledigt.“)</p>
        </div>
        <Toggle label="Butler-Stil" on={settings.butlerStyle} onClick={() => void onChange({ butlerStyle: !settings.butlerStyle })} />
      </div>
      <div className="vs-set">
        <div>
          <b>Immer dieselbe Stimme</b>
          <p>Kein automatischer Wechsel bei anderen Sprachen</p>
        </div>
        <Toggle label="Immer dieselbe Stimme" on={settings.voiceFixed} onClick={() => void onChange({ voiceFixed: !settings.voiceFixed })} />
      </div>
    </div>
  );
}
