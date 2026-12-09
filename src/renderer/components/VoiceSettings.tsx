// V1 (0.32.0): Stimmen frei wählen – je Sprache, mit Hörprobe, Lautstärke, Tempo und Rückfall.
// Zeigt NUR Stimmen, die auf diesem Laptop installiert sind und den Test bestanden haben (Piper + Windows, offline, kostenlos).
import { useEffect, useMemo, useState } from 'react';
import type { Settings } from '../../shared/types';
import { genderIcon, genderText, VOICE_LANG_LABEL, VOICE_LANGS, type VoiceInfo, type VoiceLang } from '../../shared/voices';
import { loadVoiceCatalog, verifyVoice, type VoiceCheck } from '../lib/voiceCatalog';

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => Promise<void>;
  onPreview: (voice: VoiceInfo) => void;
}

const ENGINE_LABEL = { piper: 'Piper · offline', windows: 'Windows · offline', gemini: 'Gemini · online, kostenlos', edge: 'Online · sehr natürlich' } as const;

export function VoiceSettings({ settings, onChange, onPreview }: Props) {
  const [catalog, setCatalog] = useState<VoiceInfo[] | null>(null);
  const [checks, setChecks] = useState<Record<string, VoiceCheck | 'pending'>>({});

  // Stimmen laden und jede einzeln (unhörbar) ausprobieren
  useEffect(() => {
    let stop = false;
    void (async () => {
      const c = await loadVoiceCatalog();
      if (stop) return;
      setCatalog(c);
      setChecks(Object.fromEntries(c.map((v) => [v.id, 'pending' as const])));
      for (const v of c) {
        if (v.engine === 'gemini' && v.lang !== 'de') continue; // dieselbe Stimme für alle Sprachen – einmal reicht
        const r = await verifyVoice(v);
        if (stop) return;
        setChecks((x) => ({ ...x, [v.id]: r }));
        if (v.engine !== 'gemini' && v.engine !== 'edge') window.jarvis.uiLog(`Stimmen-Prüfung: ${v.name} (${v.lang}, ${v.engine}) ${r.ok ? `funktioniert (${r.ms} ms)` : `NICHT verfügbar: ${r.error}`}`);
      }
    })();
    return () => {
      stop = true;
    };
  }, []);

  const works = (v: VoiceInfo) => {
    const c = checks[v.id];
    return !!c && c !== 'pending' && c.ok;
  };
  const working = useMemo(() => (catalog ?? []).filter(works), [catalog, checks]);
  const failed = (catalog ?? []).filter((v) => {
    const c = checks[v.id];
    return c && c !== 'pending' && !c.ok;
  });
  const pending = (catalog ?? []).some((v) => checks[v.id] === 'pending');
  // Tadschikisch nur anzeigen, wenn es eine funktionierende Stimme gibt
  const langs = VOICE_LANGS.filter((l) => l !== 'tg' || working.some((v) => v.lang === 'tg'));

  const setLangVoice = (lang: VoiceLang, id: string) => onChange({ voicePerLang: { ...settings.voicePerLang, [lang]: id || undefined } });
  const byId = (id?: string) => working.find((v) => v.id === id);
  const label = (v: VoiceInfo) => `${genderIcon(v.gender)} ${v.name}${v.note ? ` (${v.note})` : ''} · ${ENGINE_LABEL[v.engine]}`;

  return (
    <div className="voice-settings">
      <div className="voice-card">
        <div className="voice-card-head">
          <strong>Stimme je Sprache</strong>
          <span className="hint">unabhängig davon, welche KI antwortet</span>
        </div>
        {catalog === null && <div className="hint">Stimmen werden gesucht …</div>}
        {catalog !== null &&
          langs.map((lang) => {
            const opts = working.filter((v) => v.lang === lang);
            const chosen = byId(settings.voicePerLang[lang]);
            const isDefault = !!chosen && settings.voiceDefault === chosen.id;
            return (
              <div key={lang} className="voice-row" data-lang={lang}>
                <span className="voice-lang">{VOICE_LANG_LABEL[lang]}</span>
                {opts.length ? (
                  <>
                    <select className="input" value={chosen?.id ?? ''} onChange={(e) => void setLangVoice(lang, e.target.value)} aria-label={`Stimme für ${VOICE_LANG_LABEL[lang]}`}>
                      <option value="">Automatisch (Rückfall-Reihenfolge)</option>
                      {opts.some((v) => v.engine === 'edge') && (
                        <optgroup label="Online-Stimmen (sehr natürlich, braucht Internet)">
                          {opts.filter((v) => v.engine === 'edge').map((v) => (
                            <option key={`${v.id}-${v.lang}`} value={v.id}>
                              {label(v)}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Offline-Stimmen (immer verfügbar)">
                        {opts.filter((v) => v.engine !== 'edge').map((v) => (
                          <option key={`${v.id}-${v.lang}`} value={v.id}>
                            {label(v)}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <button className="btn small" title="Hörprobe" onClick={() => onPreview(chosen ?? opts[0])}>
                      ▶
                    </button>
                    <button
                      className={'btn small voice-star' + (isDefault ? ' primary' : '')}
                      disabled={!chosen}
                      title={isDefault ? 'Das ist die Standardstimme' : 'Als Standardstimme festlegen'}
                      onClick={() => chosen && void onChange({ voiceDefault: chosen.id })}
                    >
                      ★
                    </button>
                  </>
                ) : (
                  <span className="hint warn voice-none">
                    {pending ? 'wird geprüft …' : 'Keine funktionierende Stimme auf diesem Laptop.'}
                    {lang === 'fa' && !pending && ' (Persische Stimme bräuchte einen Download – nur mit deiner Zustimmung.)'}
                  </span>
                )}
              </div>
            );
          })}
        <div className="hint">
          Neue Standardstimme: Conrad (online, sehr natürlich) – ohne Internet springt Kerstin (offline) ein.
        </div>
        <div className="hint">
          ★ Standardstimme: {byId(settings.voiceDefault) ? label(byId(settings.voiceDefault)!) : 'keine gewählt'} – für Begrüßung und „Stimme testen“.
          Für jede Sprache spricht die dort gewählte Stimme; bei „Automatisch“ die erste funktionierende nach der Rückfall-Reihenfolge.
          {!working.some((v) => v.lang === 'tg') && ' Tadschikisch: keine eigene Stimme – tadschikischer Text wird mit der russischen Stimme gelesen.'}
        </div>
      </div>

      <div className="voice-card">
        <div className="voice-card-head">
          <strong>Alle Stimmen auf diesem Laptop</strong>
          <span className="hint">{pending ? 'Prüfe …' : `${working.length} funktionieren`}</span>
        </div>
        <div className="voice-list">
          {working.some((v) => v.engine === 'edge') && <div className="hint"><strong>Online-Stimmen (sehr natürlich, braucht Internet)</strong> – ohne Internet spricht automatisch die Offline-Stimme.</div>}
          {working.filter((v) => v.engine !== 'gemini' || v.lang === 'de').map((v) => {
            const c = checks[v.id] as VoiceCheck;
            return (
              <div key={`${v.id}-${v.lang}`} className="voice-item" data-voice={v.id}>
                <span className={'voice-gender g-' + v.gender} title={genderText(v.gender)}>
                  {genderIcon(v.gender)}
                </span>
                <span className="voice-name">
                  {v.name}
                  <small>
                    {VOICE_LANG_LABEL[v.lang]}
                    {v.note ? ` · ${v.note}` : ''} · {ENGINE_LABEL[v.engine]}
                  </small>
                </span>
                <span className="badge ok" title={`bereit nach ${c.ms} ms`}>
                  ✓ funktioniert
                </span>
                <button className="btn small" onClick={() => onPreview(v)} title={`Hörprobe ${v.name}`}>
                  ▶ Hörprobe
                </button>
              </div>
            );
          })}
        </div>
        {failed.length > 0 && (
          <div className="hint warn">
            Nicht verfügbar (wird nicht zur Auswahl angeboten): {failed.map((v) => `${v.name} – ${(checks[v.id] as VoiceCheck).error}`).join(' · ')}
          </div>
        )}
      </div>

      <div className="voice-card">
        <div className="voice-card-head">
          <strong>Klang</strong>
        </div>
        <label className="field-label">Lautstärke: {Math.round(settings.voiceVolume * 100)} %</label>
        <input type="range" min={0.05} max={1} step={0.05} value={settings.voiceVolume} onChange={(e) => void onChange({ voiceVolume: Number(e.target.value) })} />
        <label className="field-label">
          Tempo Piper-Stimmen: {settings.piperLengthScale <= 1.02 ? 'normal' : settings.piperLengthScale >= 1.12 ? 'ruhig' : 'etwas ruhiger'} ({settings.piperLengthScale.toFixed(2)})
        </label>
        <input type="range" min={0.9} max={1.4} step={0.05} value={settings.piperLengthScale} onChange={(e) => void onChange({ piperLengthScale: Number(e.target.value) })} />
        <div className="hint">Kleiner = schneller, größer = langsamer.</div>
        <label className="field-label">Tempo Windows-Stimmen: {settings.speechRate.toFixed(2)}×</label>
        <input type="range" min={0.6} max={1.6} step={0.05} value={settings.speechRate} onChange={(e) => void onChange({ speechRate: Number(e.target.value) })} />
        <label className="field-label">Rückfall, wenn eine Stimme nicht funktioniert</label>
        <select className="input" value={settings.voiceFallback} onChange={(e) => void onChange({ voiceFallback: e.target.value as Settings['voiceFallback'] })}>
          <option value="piper-windows">Erst Piper, dann Windows (empfohlen)</option>
          <option value="windows-piper">Erst Windows, dann Piper</option>
          <option value="off">Kein Rückfall – nur die gewählte Stimme</option>
        </select>
      </div>
    </div>
  );
}

