import { useEffect, useState } from 'react';
import {
  AI_MODE_LABELS,
  ALL_PROVIDERS,
  CORE_PROVIDERS,
  GEMINI_RECOMMENDED,
  PROVIDER_LABELS,
  isFreeProvider,
  type AiMode,
  type CalendarInfo,
  type GoogleStatus,
  type KeyStatus,
  type PiperStatusInfo,
  type ProviderId,
  type Settings,
  type WeatherPlace
} from '../../shared/types';
import { FREE_PROVIDERS, freeProvider, privacyNote, type FreeProviderId } from '../../shared/freeProviders';
import { shortcutLabel } from '../../shared/shortcut';
import { VoiceSettings } from './VoiceSettings';
import { VoiceSimple } from './VoiceSimple';
import { PeoplePanel } from './PeoplePanel';
import { AutoMemoryPanel } from './AutoMemoryPanel';
import { BrandSettings } from './BrandSettings';
import { WakeCalib } from './WakeCalib';
import { piperVoiceInfo, type VoiceInfo } from '../../shared/voices';
import { summary, type CheckItem } from '../../shared/syscheck';
import { detectKeyProvider } from '../../shared/keyformat';
import { HandGuide } from './HandGuide';
import { AvatarSettings } from './AvatarSettings';
import { DiagnosePanel } from './DiagnosePanel';
import { DevicesPanel } from './DevicesPanel';

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => Promise<void>;
  onClose: () => void;
  onClearHistory: () => void;
  onTestVoice: (which?: 'de' | 'en') => void;
  /** V1: eine bestimmte Stimme anhören */
  onPreviewVoice: (voice: VoiceInfo) => void;
  initialTab?: Tab | OldTab;
}

type Tab = 'general' | 'voice' | 'look' | 'hands' | 'people' | 'accounts' | 'status' | 'advanced' | 'offline';
/** alte Reiter-Namen (z. B. aus App.tsx) → neue Reiter */
type OldTab = 'ai' | 'keys' | 'check';
const toTab = (t: Tab | OldTab): Tab => (t === 'ai' || t === 'keys' ? 'advanced' : t === 'check' ? 'status' : t);
const PROVIDERS: ProviderId[] = CORE_PROVIDERS;

const KEY_HELP: Record<ProviderId, string> = {
  gemini: 'Schlüssel erstellen: aistudio.google.com → „Get API key“.',
  openai: 'Für OpenAI: platform.openai.com → „API keys“. Für Ollama (lokal) ist kein Schlüssel nötig.',
  groq: 'Kostenlos, ohne Kreditkarte: console.groq.com → „API Keys“ → „Create API Key“. Dient als Ausweich-Gehirn, wenn Gemini ausfällt.',
  ...(Object.fromEntries(FREE_PROVIDERS.map((fp) => [fp.id, `${fp.note} ${privacyNote(fp)}`])) as Record<FreeProviderId, string>)
};

/** Link zur Schlüssel-Seite eines kostenlosen Anbieters (öffnet im normalen Browser) */
function KeyLink({ id }: { id: ProviderId }) {
  const fp = freeProvider(id);
  if (!fp) return null;
  return (
    <a href={fp.keyUrl} target="_blank" rel="noreferrer">
      Schlüssel holen: {new URL(fp.keyUrl).hostname} ↗
    </a>
  );
}

export function SettingsPanel({ settings, onChange, onClose, onClearHistory, onTestVoice, onPreviewVoice, initialTab = 'general' }: Props) {
  const [tab, setTab] = useState<Tab>(toTab(initialTab));
  const [showHints, setShowHints] = useState(false);
  const [keys, setKeys] = useState<KeyStatus[]>([]);
  const [keyInput, setKeyInput] = useState<Record<ProviderId, string>>(() => Object.fromEntries(ALL_PROVIDERS.map((x) => [x, ''])) as Record<ProviderId, string>);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [models, setModels] = useState<Partial<Record<ProviderId, string[]>>>({});
  // 1.0.0 (Phase 5): API-Router-Status + Handy-Steuerung-Status
  const [routerSt, setRouterSt] = useState<import('../../shared/types').RouterProviderStatus[] | null>(null);
  const [offlineSt, setOfflineSt] = useState<import('../../shared/types').OfflineStatusView | null>(null);
  const [harnessSt, setHarnessSt] = useState<import('../../shared/types').HarnessStatus | null>(null);
  useEffect(() => {
    if (tab === 'advanced') window.jarvis.routerStatus().then((r) => { if (r.ok && r.value) setRouterSt(r.value); }).catch(() => undefined);
    if (tab === 'offline') window.jarvis.offlineStatus().then((r) => { if (r.ok && r.value) setOfflineSt(r.value); }).catch(() => undefined);
    if (tab === 'hands') window.jarvis.harnessStatus().then((r) => { if (r.ok && r.value) setHarnessSt(r.value); }).catch(() => undefined);
  }, [tab]);

  const [piper, setPiper] = useState<PiperStatusInfo | null>(null);
  const [piperCat, setPiperCat] = useState<{ id: string; bytes: number; installed: boolean }[]>([]);
  const [stt, setStt] = useState<{ available: boolean; model: string | null; reason?: string } | null>(null);
  const [wakeAvail, setWakeAvail] = useState<boolean | null>(null);
  const [gs, setGs] = useState<GoogleStatus | null>(null);
  const [gId, setGId] = useState('');
  const [gSecret, setGSecret] = useState('');
  useEffect(() => {
    window.jarvis.googleStatus().then(setGs).catch(() => setGs(null));
  }, []);
  async function saveGoogleClient() {
    window.jarvis.uiLog('Google-Zugangsdaten Speichern geklickt');
    setBusy(true);
    const r = await window.jarvis.googleSetClient(gId, gSecret);
    setBusy(false);
    setGSecret('');
    if (r.ok) {
      setGs(r.value!);
      setMsg({ text: 'Google-Zugangsdaten sicher gespeichert. Jetzt „Mit Google anmelden“.', ok: true });
    } else setMsg({ text: r.error!, ok: false });
  }
  async function connectGoogle() {
    setBusy(true);
    setMsg({ text: 'Bitte im Browser bei Google anmelden und „Zulassen“ klicken … (max. 5 Minuten)', ok: true });
    const r = await window.jarvis.googleConnect();
    setBusy(false);
    if (r.ok) {
      setGs(r.value!);
      setMsg({ text: `✔ Google-Konto verbunden${r.value!.email ? ': ' + r.value!.email : ''}.`, ok: true });
    } else setMsg({ text: r.error!, ok: false });
  }
  async function disconnectGoogle() {
    if (!confirm('Google-Konto trennen? Der Zugriff von Jarvis wird bei Google widerrufen.')) return;
    setGs(await window.jarvis.googleDisconnect());
    setMsg({ text: 'Google-Konto getrennt.', ok: true });
  }
  // 0.93: Outlook-Konto (Microsoft Graph)
  const [os_, setOs] = useState<{ connected: boolean; email?: string; clientSet: boolean } | null>(null);
  const [oId, setOId] = useState('');
  useEffect(() => {
    window.jarvis.outlookStatus().then((r) => setOs(r.ok ? r.value! : null)).catch(() => setOs(null));
  }, []);
  async function saveOutlookClient() {
    setBusy(true);
    const r = await window.jarvis.outlookSetClient(oId);
    setBusy(false);
    if (r.ok) {
      setOs(r.value!);
      setMsg({ text: 'Microsoft-Client-ID sicher gespeichert. Jetzt „Mit Microsoft anmelden“.', ok: true });
    } else setMsg({ text: r.error!, ok: false });
  }
  async function connectOutlook() {
    setBusy(true);
    setMsg({ text: 'Bitte im Browser bei Microsoft anmelden und „Akzeptieren“ klicken … (max. 5 Minuten)', ok: true });
    const r = await window.jarvis.outlookConnect();
    setBusy(false);
    if (r.ok) {
      setOs(r.value!);
      setMsg({ text: `✔ Outlook verbunden${r.value!.email ? ': ' + r.value!.email : ''}.`, ok: true });
    } else setMsg({ text: r.error!, ok: false });
  }
  async function disconnectOutlook() {
    if (!confirm('Outlook trennen? Jarvis löscht dann sein Microsoft-Token auf diesem Laptop.')) return;
    const r = await window.jarvis.outlookDisconnect();
    if (r.ok) setOs(r.value!);
    setMsg({ text: 'Outlook getrennt.', ok: true });
  }
  const [cal, setCal] = useState<CalendarInfo | null>(null);
  const [icsInput, setIcsInput] = useState('');
  useEffect(() => {
    window.jarvis.calendar().then(setCal).catch(() => setCal(null));
  }, []);
  async function connectCalendar() {
    setBusy(true);
    setMsg({ text: 'Verbinde Kalender …', ok: true });
    const r = await window.jarvis.setCalendarUrl(icsInput);
    setBusy(false);
    setIcsInput('');
    if (r.ok) {
      setCal(r.value!);
      setMsg({ text: `✔ Kalender verbunden – ${r.value!.events.length} Termine in den nächsten 14 Tagen.`, ok: true });
    } else setMsg({ text: r.error!, ok: false });
  }
  async function disconnectCalendar() {
    if (!confirm('Den Google Kalender von Jarvis trennen? Die Adresse wird aus dem Tresor gelöscht.')) return;
    await window.jarvis.removeCalendar();
    setCal({ connected: false, events: [] });
    setMsg({ text: 'Kalender getrennt.', ok: true });
  }
  const [placeQuery, setPlaceQuery] = useState('');
  const [places, setPlaces] = useState<WeatherPlace[] | null>(null);
  const placeText = (p: WeatherPlace) => [p.name, p.admin && p.admin !== p.name ? p.admin : '', p.country].filter(Boolean).join(', ');
  async function searchPlace() {
    setBusy(true);
    const r = await window.jarvis.weatherSearch(placeQuery);
    setBusy(false);
    if (r.ok) setPlaces(r.value ?? []);
    else setMsg({ text: r.error!, ok: false });
  }
  useEffect(() => {
    window.jarvis.piperStatus().then(setPiper).catch(() => setPiper(null));
    window.jarvis.piperCatalog().then(setPiperCat).catch(() => setPiperCat([]));
    window.jarvis.sttStatus().then(setStt).catch(() => setStt({ available: false, model: null }));
    window.jarvis.wakeStatus().then((s) => setWakeAvail(s.available)).catch(() => setWakeAvail(null));
  }, []);
  const refreshKeys = () => window.jarvis.getKeyStatus().then(setKeys);
  useEffect(() => {
    refreshKeys();
  }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const status = (p: ProviderId) => keys.find((k) => k.provider === p);
  const p = settings.provider;

  async function saveKey(pr: ProviderId) {
    window.jarvis.uiLog(`Speichern geklickt (${pr})`);
    setBusy(true);
    const r = await window.jarvis.setKey(pr, keyInput[pr]);
    setBusy(false);
    setKeyInput((k) => ({ ...k, [pr]: '' }));
    setMsg(r.ok ? { text: `Schlüssel für ${PROVIDER_LABELS[pr]} sicher gespeichert (Windows-Tresor).`, ok: true } : { text: r.error!, ok: false });
    setKeyMsg((m) => ({ ...m, [pr]: r.ok ? { text: `✔ Gespeichert (endet auf ${r.value?.hint ?? ''}). Jetzt „Testen“.`, ok: true } : { text: '✖ ' + r.error, ok: false } }));
    refreshKeys();
  }

  // ---------- 0.99: API-Schlüssel einfügen (Anbieter wird automatisch erkannt) ----------
  const [pasteKey, setPasteKey] = useState('');
  const [pasteMsg, setPasteMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [pasteChoice, setPasteChoice] = useState(false);
  async function connectPastedKey(pr: ProviderId) {
    setBusy(true);
    setPasteChoice(false);
    const r = await window.jarvis.setKey(pr, pasteKey.trim());
    if (!r.ok) {
      setBusy(false);
      setPasteMsg({ text: '✖ ' + (r.error ?? 'Speichern fehlgeschlagen.'), ok: false });
      return;
    }
    setPasteKey('');
    refreshKeys();
    const t = await window.jarvis.testProvider(pr);
    setBusy(false);
    setPasteMsg(
      t.ok
        ? { text: `✔ Verbunden: ${PROVIDER_LABELS[pr]}-Schlüssel gespeichert (endet auf ${r.value?.hint ?? ''}) und Verbindung getestet.`, ok: true }
        : { text: `Schlüssel für ${PROVIDER_LABELS[pr]} gespeichert, aber der Test ging nicht: ${t.error ?? 'unbekannter Fehler'}`, ok: false }
    );
  }
  async function pasteKeyAuto() {
    const k = pasteKey.trim();
    if (!k) return;
    const d = detectKeyProvider(k);
    if (d.provider && !d.ambiguous) return connectPastedKey(d.provider);
    if (d.ambiguous) {
      setPasteChoice(true);
      setPasteMsg({ text: 'Dieser Schlüssel beginnt mit „sk-“ – das nutzen mehrere Anbieter. Welcher ist es?', ok: true });
      return;
    }
    setPasteMsg({ text: '✖ Diesen Schlüssel erkenne ich nicht. Bitte nur den Schlüssel selbst kopieren (ohne Leerzeichen) – oder unten beim Anbieter direkt eintragen.', ok: false });
  }

  // ---------- 0.99: Mail-Konten-Slots ----------
  const [mailSlots, setMailSlots] = useState<{ id: string; label: string; email?: string; connected?: boolean; active?: boolean }[]>([]);
  const [mailSlotName, setMailSlotName] = useState('');
  useEffect(() => {
    if (tab === 'accounts') window.jarvis.mailAccountsList?.().then((r) => r.ok && r.value && setMailSlots(r.value)).catch(() => undefined);
  }, [tab]);
  async function mailSlotAction(fn: () => Promise<{ ok: boolean; value?: { id: string; label: string; email?: string; connected?: boolean; active?: boolean }[]; error?: string }>) {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r.ok && r.value) {
      setMailSlots(r.value);
      setMailSlotName('');
    } else setMsg({ text: '✖ ' + (r.error ?? 'Das hat nicht geklappt.'), ok: false });
  }

  // ---------- Systemcheck ----------
  const [check, setCheck] = useState<CheckItem[] | null>(null);
  const [backupList, setBackupList] = useState<{ name: string; files: number; bytes: number }[]>([]);
  useEffect(() => {
    if (tab === 'status') window.jarvis.backups().then(setBackupList);
  }, [tab]);
  async function runCheck() {
    setBusy(true);
    setCheck(null);
    const items = await window.jarvis.systemCheck();
    // Mikrofon kurz öffnen: Liefert Windows nur Stille (stummgeschaltet)?
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      const muted = st.getAudioTracks()[0]?.muted;
      st.getTracks().forEach((t) => t.stop());
      items.push({
        area: 'Geräte',
        label: 'Mikrofon-Signal',
        status: muted ? 'error' : 'ok',
        detail: muted ? 'Windows hat das Mikrofon stummgeschaltet – Jarvis hört nur Stille' : 'kommt an',
        fix: muted ? 'Mikrofon-Taste auf der Tastatur drücken oder unten rechts Schnelleinstellungen → Mikrofon einschalten.' : undefined
      });
    } catch (e) {
      items.push({ area: 'Geräte', label: 'Mikrofon-Signal', status: 'error', detail: 'kein Zugriff (' + ((e as Error).name || 'Fehler') + ')' });
    }
    setCheck(items);
    setBusy(false);
  }

  // Meldung direkt am jeweiligen Schlüssel-Feld
  const [keyMsg, setKeyMsg] = useState<Partial<Record<ProviderId, { text: string; ok: boolean }>>>({});
  async function saveKeyFromClipboard(pr: ProviderId) {
    window.jarvis.uiLog(`Aus Zwischenablage geklickt (${pr})`);
    setBusy(true);
    const r = await window.jarvis.setKeyFromClipboard(pr);
    setBusy(false);
    setKeyMsg((m) => ({
      ...m,
      [pr]: r.ok
        ? { text: `✔ Gespeichert (endet auf ${r.value?.hint ?? ''}). Die Zwischenablage wurde zur Sicherheit geleert. Jetzt „Testen“.`, ok: true }
        : { text: '✖ ' + r.error, ok: false }
    }));
    refreshKeys();
  }

  async function deleteKey(pr: ProviderId) {
    if (!confirm(`Den gespeicherten Schlüssel für ${PROVIDER_LABELS[pr]} wirklich löschen?`)) return;
    const r = await window.jarvis.deleteKey(pr);
    setMsg(r.ok ? { text: 'Schlüssel gelöscht.', ok: true } : { text: r.error!, ok: false });
    refreshKeys();
  }

  async function test(pr: ProviderId) {
    window.jarvis.uiLog(`Testen geklickt (${pr})`);
    setBusy(true);
    setMsg({ text: 'Teste Verbindung …', ok: true });
    const r = await window.jarvis.testProvider(pr);
    setBusy(false);
    setMsg(r.ok ? { text: `✔ Verbindung OK – Antwort: „${r.value}“`, ok: true } : { text: r.error!, ok: false });
    // Ergebnis auch direkt am Feld zeigen
    setKeyMsg((m) => ({ ...m, [pr]: r.ok ? { text: `✔ Verbindung OK – „${r.value}“`, ok: true } : { text: '✖ ' + r.error, ok: false } }));
  }

  /** Eine Schlüssel-Karte (für die drei Haupt-Anbieter und jeden kostenlosen Zusatz-Anbieter) */
  const keyCard = (pr: ProviderId) => (
    <div key={pr} className="key-card">
      <div className="key-head">
        <strong>{PROVIDER_LABELS[pr]}</strong>
        <span className={'badge ' + (status(pr)?.configured ? 'ok' : '')}>
          {status(pr)?.configured ? `gespeichert ${status(pr)?.hint}` : 'nicht hinterlegt'}
        </span>
      </div>
      <div className="row">
        <input
          className="input"
          type="password"
          autoComplete="off"
          placeholder="Neuen Schlüssel einfügen …"
          value={keyInput[pr]}
          onChange={(e) => setKeyInput((k) => ({ ...k, [pr]: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && keyInput[pr] && saveKey(pr)}
        />
        <button className="btn primary" disabled={busy || !keyInput[pr].trim()} onClick={() => saveKey(pr)}>
          Speichern
        </button>
        <button className="btn" disabled={busy} onClick={() => saveKeyFromClipboard(pr)} title="Schlüssel auf der Anbieter-Seite kopieren, dann hier klicken – Einfügen ist nicht nötig">
          📋 Aus Zwischenablage
        </button>
        {status(pr)?.configured && (
          <>
            <button className="btn" disabled={busy} onClick={() => test(pr)}>
              Testen
            </button>
            <button className="btn danger" onClick={() => deleteKey(pr)}>
              Löschen
            </button>
          </>
        )}
      </div>
      {keyMsg[pr] && <div className={'hint' + (keyMsg[pr]!.ok ? ' ok-text' : ' warn')}>{keyMsg[pr]!.text}</div>}
      <div className={'hint' + (isFreeProvider(pr) && (freeProvider(pr)!.region === 'cn' || !freeProvider(pr)!.known) ? ' warn' : '')}>
        {KEY_HELP[pr]} <KeyLink id={pr} />
      </div>
    </div>
  );

  const [ollamaModels, setOllamaModels] = useState<string[] | null>(null);

  async function loadOllamaModels() {
    setBusy(true);
    const r = await window.jarvis.listOllamaModels();
    setBusy(false);
    if (r.ok) {
      setOllamaModels(r.value!);
      setMsg({ text: `${r.value!.length} lokale Modelle gefunden.`, ok: true });
    } else setMsg({ text: r.error!, ok: false });
  }

  async function testOllama() {
    setBusy(true);
    setMsg({ text: 'Teste das Offline-Gehirn … (beim ersten Laden ca. 10–20 Sekunden)', ok: true });
    const r = await window.jarvis.testOllama();
    setBusy(false);
    setMsg(r.ok ? { text: `✔ Offline-Gehirn OK – Antwort: „${r.value}“`, ok: true } : { text: r.error!, ok: false });
  }

  async function loadModels(pr: ProviderId) {
    setBusy(true);
    const r = await window.jarvis.listModels(pr);
    setBusy(false);
    if (r.ok) {
      setModels((m) => ({ ...m, [pr]: r.value! }));
      setMsg({ text: `${r.value!.length} Modelle gefunden.`, ok: true });
    } else setMsg({ text: r.error!, ok: false });
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal panel settings-v2' + (showHints ? ' show-hints' : '')} role="dialog" aria-label="Einstellungen">
        <div className="modal-head">
          <span className="settings-title">Einstellungen</span>
          <span className="spacer" />
          <button className={'btn ghost small' + (showHints ? ' primary' : '')} onClick={() => setShowHints((v) => !v)} title="Erklärungen ein-/ausblenden">
            ⓘ
          </button>
          <button className="btn ghost small" onClick={onClose} aria-label="Schließen">✕</button>
        </div>
        <div className="tabs">
          {(
            [
              ['general', 'Allgemein'],
              ['voice', 'Stimme'],
              ['look', 'Aussehen'],
              ['hands', 'Hände & Kamera'],
              ['people', 'Kontakte & Notizen'],
              ['accounts', 'Konten'],
              ['status', 'Status'],
              ['offline', '📴 Offline'],
              ['advanced', 'Erweitert']
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} className={'tab' + (tab === id ? ' active' : '')} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>

        <div className="modal-body">
          {tab === 'advanced' && (
            <>
              <div className="kv-head">Grafik</div>
              {settings.gpuFallback ? (
                <>
                  <p className="hint">Jarvis läuft ohne Grafikbeschleunigung (Sicherheits-Modus nach einem Grafik-Absturz). Das ist langsamer, aber stabil.</p>
                  <button className="btn small" onClick={() => onChange({ gpuFallback: false })}>Grafikbeschleunigung wieder einschalten (wirkt beim nächsten Start)</button>
                </>
              ) : (
                <p className="hint">Grafikbeschleunigung ist an. Stürzt die Grafik beim Start ab, startet Jarvis einmal automatisch ohne sie neu.</p>
              )}
              <div className="kv-head">KI-Anbieter</div>
              <label className="check">
                <input type="checkbox" checked={settings.providerAuto} onChange={(e) => onChange({ providerAuto: e.target.checked })} />
                Automatisch – Jarvis wählt den schnellsten verfügbaren Anbieter
              </label>
              <label className="field-label">Betriebsart</label>
              <div className="radio-row">
                {(
                  [
                    ['auto', 'Gemini mit Internet, sonst automatisch lokal'],
                    ['online', 'Immer online'],
                    ['offline', 'Immer lokal, nichts verlässt den Laptop']
                  ] as [AiMode, string][]
                ).map(([m, help]) => (
                  <label key={m} className={'radio' + (settings.aiMode === m ? ' active' : '')} title={help}>
                    <input type="radio" name="mode" checked={settings.aiMode === m} onChange={() => onChange({ aiMode: m })} />
                    {AI_MODE_LABELS[m]}
                  </label>
                ))}
              </div>

              <div className="kv-head">☁ Online-Gehirn</div>
              <label className="field-label">Anbieter</label>
              <div className="radio-row">
                {PROVIDERS.map((pr) => (
                  <label key={pr} className={'radio' + (p === pr ? ' active' : '')}>
                    <input type="radio" name="prov" checked={p === pr} onChange={() => onChange({ provider: pr })} />
                    {PROVIDER_LABELS[pr]}
                    <span className={'dot ' + (status(pr)?.configured || (pr === 'openai' && /localhost|127\.0\.0\.1/.test(settings.openaiBaseUrl)) ? 'on' : 'off')} />
                  </label>
                ))}
              </div>

              <label className="field-label">Weitere kostenlose Anbieter</label>
              <select
                className="input"
                value={isFreeProvider(p) ? p : ''}
                onChange={(e) => e.target.value && onChange({ provider: e.target.value as ProviderId })}
              >
                <option value="">– keiner gewählt –</option>
                {FREE_PROVIDERS.map((fp) => (
                  <option key={fp.id} value={fp.id}>
                    {status(fp.id)?.configured ? '● ' : '○ '}
                    {fp.label}
                    {fp.region === 'cn' ? ' (China)' : fp.region === 'eu' ? ' (EU)' : ''}
                    {status(fp.id)?.configured ? '' : ' – kein Schlüssel'}
                  </option>
                ))}
              </select>
              {isFreeProvider(p) && (
                <div className={'hint' + (freeProvider(p)!.region === 'cn' || !freeProvider(p)!.known ? ' warn' : '')}>
                  {KEY_HELP[p]} <KeyLink id={p} />
                  {!status(p)?.configured && ' · Schlüssel unter „API-Schlüssel“ eintragen.'}
                </div>
              )}

              <label className="field-label">Modell für {PROVIDER_LABELS[p]}</label>
              <div className="row">
                <input
                  className="input"
                  value={settings.models[p]}
                  onChange={(e) => onChange({ models: { ...settings.models, [p]: e.target.value.trim() } })}
                  spellCheck={false}
                />
                <button className="btn" disabled={busy} onClick={() => loadModels(p)}>
                  Modelle laden
                </button>
              </div>
              {models[p] && (
                <select className="input" value={settings.models[p]} onChange={(e) => onChange({ models: { ...settings.models, [p]: e.target.value } })}>
                  {!models[p]!.includes(settings.models[p]) && <option value={settings.models[p]}>{settings.models[p]}</option>}
                  {models[p]!.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              )}

              {p === 'gemini' && (
                <>
                  <div className="row">
                    {GEMINI_RECOMMENDED.map((m) => (
                      <button
                        key={m.id}
                        className={'btn small' + (settings.models.gemini === m.id ? ' primary' : '')}
                        title={m.label}
                        onClick={() => onChange({ models: { ...settings.models, gemini: m.id } })}
                      >
                        {m.id}
                      </button>
                    ))}
                  </div>
                  <label className="field-label">Denkstufe</label>
                  <select
                    className="input"
                    value={settings.geminiThinking}
                    onChange={(e) => onChange({ geminiThinking: e.target.value as Settings['geminiThinking'] })}
                  >
                    <option value="low">Niedrig – schnelle Antworten (empfohlen)</option>
                    <option value="medium">Mittel</option>
                    <option value="high">Hoch – gründlicher, aber langsamer</option>
                  </select>
                  <div className="hint">
                    Gemini läuft über die offizielle Interactions API. Unterhaltungen werden nicht bei Google zum späteren Abruf
                    gespeichert (store: false). Hinweis: Auf der kostenlosen Stufe nutzt Google Inhalte zur Produktverbesserung – für
                    Vertrauliches den OFFLINE-Modus verwenden.
                  </div>
                </>
              )}

              {p === 'openai' && (
                <>
                  <label className="field-label">Server-Adresse (Basis-URL)</label>
                  <input
                    className="input"
                    value={settings.openaiBaseUrl}
                    onChange={(e) => onChange({ openaiBaseUrl: e.target.value })}
                    spellCheck={false}
                  />
                  <div className="hint">
                    OpenAI: <code>https://api.openai.com/v1</code> · Ollama lokal: <code>http://localhost:11434/v1</code>
                  </div>
                </>
              )}

              <div className="row" style={{ marginTop: 16 }}>
                <button className="btn primary" disabled={busy} onClick={() => test(p)}>
                  Verbindung testen
                </button>
              </div>

              <div className="kv-head" style={{ marginTop: 22 }}>⇄ Ausweichen bei Ausfall</div>
              <label className="check">
                <input type="checkbox" checked={settings.cloudFallback} onChange={(e) => onChange({ cloudFallback: e.target.checked })} />
                Wenn {PROVIDER_LABELS[p]} ausfällt (Kontingent aufgebraucht, Störung): zuerst <strong>Groq</strong>, dann die kostenlosen
                Zusatz-Anbieter mit Schlüssel ({FREE_PROVIDERS.filter((fp) => status(fp.id)?.configured).length} eingerichtet; EU zuerst, China zuletzt), dann
                Ollama (nur AUTO)
              </label>
              {settings.cloudFallback && (
                <>
                  <label className="field-label">Groq-Modell</label>
                  <div className="row">
                    <input
                      className="input"
                      value={settings.models.groq}
                      onChange={(e) => onChange({ models: { ...settings.models, groq: e.target.value.trim() } })}
                      spellCheck={false}
                    />
                    <button className="btn" disabled={busy || !status('groq')?.configured} onClick={() => test('groq')}>
                      Groq testen
                    </button>
                  </div>
                  <div className={'hint' + (status('groq')?.configured ? '' : ' warn')}>
                    {status('groq')?.configured
                      ? 'Groq-Schlüssel gespeichert. Kostenlos ca. 30 Anfragen pro Minute und 1.000 pro Tag.'
                      : 'Noch kein Groq-Schlüssel – unter „API-Schlüssel“ eintragen (kostenlos auf console.groq.com). Ohne Schlüssel geht es direkt zu Ollama.'}{' '}
                    Hinweis: Beim Ausweichen gehen Gesprächsinhalte an Groq. Für Vertrauliches den OFFLINE-Modus nutzen.
                  </div>
                </>
              )}

              <div className="kv-head" style={{ marginTop: 22 }}>⌂ Offline-Gehirn (Ollama)</div>
              <label className="field-label">Lokales Modell</label>
              <div className="row">
                <input
                  className="input"
                  value={settings.ollamaModel}
                  onChange={(e) => onChange({ ollamaModel: e.target.value.trim() })}
                  spellCheck={false}
                />
                <button className="btn" disabled={busy} onClick={loadOllamaModels}>
                  Modelle laden
                </button>
              </div>
              {ollamaModels && (
                <select className="input" value={settings.ollamaModel} onChange={(e) => onChange({ ollamaModel: e.target.value })}>
                  {!ollamaModels.includes(settings.ollamaModel) && <option value={settings.ollamaModel}>{settings.ollamaModel}</option>}
                  {ollamaModels.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              )}
              <div className="hint">
                Für 16 GB RAM empfohlen: <code>qwen3.5:4b</code> (≈ 3 GB im Speicher, ≈ 15 Wörter/s). Größere Modelle (9B und mehr)
                brauchen 6 GB+ und machen den Laptop langsam. Beim Modellwechsel wird das alte Modell sofort aus dem RAM entfernt.
              </div>

              <label className="field-label">Gesprächsfenster (Kontext)</label>
              <select className="input" value={settings.ollamaNumCtx} onChange={(e) => onChange({ ollamaNumCtx: Number(e.target.value) })}>
                <option value={2048}>2048 Tokens – sparsam</option>
                <option value={4096}>4096 Tokens – empfohlen</option>
                <option value={8192}>8192 Tokens – mehr Gedächtnis, mehr RAM</option>
              </select>

              <label className="field-label">Modell nach der letzten Antwort im RAM halten: {settings.ollamaKeepAliveMin} min</label>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={settings.ollamaKeepAliveMin}
                onChange={(e) => onChange({ ollamaKeepAliveMin: Number(e.target.value) })}
              />
              <div className="hint">0 = sofort entladen (spart RAM, aber jede Antwort lädt neu ≈ 10 s).</div>

              <label className="field-label">Ollama-Adresse</label>
              <input className="input" value={settings.ollamaUrl} onChange={(e) => onChange({ ollamaUrl: e.target.value })} spellCheck={false} />

              <div className="row" style={{ marginTop: 16 }}>
                <button className="btn primary" disabled={busy} onClick={testOllama}>
                  Offline-Gehirn testen
                </button>
              </div>
            </>
          )}

          {tab === 'advanced' && (
            <>
              <div className="kv-head" style={{ marginTop: 24 }}>API-Schlüssel</div>
              <div className="hint">
                🔒 Schlüssel werden mit Windows-DPAPI verschlüsselt und nur auf diesem PC gespeichert. Sie stehen nie im Quellcode und
                werden der Oberfläche nie wieder angezeigt – nur die letzten 4 Zeichen.
              </div>
              <label className="field-label">API-Schlüssel einfügen (Anbieter wird automatisch erkannt)</label>
              <div className="row">
                <input
                  className="input"
                  type="password"
                  autoComplete="off"
                  placeholder="Schlüssel hier einfügen (gsk_…, sk-or-…, AIza…)"
                  value={pasteKey}
                  onChange={(e) => setPasteKey(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && pasteKey.trim() && void pasteKeyAuto()}
                  spellCheck={false}
                />
                <button className="btn primary" disabled={busy || !pasteKey.trim()} onClick={() => void pasteKeyAuto()}>
                  Verbinden
                </button>
              </div>
              {pasteChoice && (
                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <button className="btn small" disabled={busy} onClick={() => void connectPastedKey('openai')}>OpenAI</button>
                  {FREE_PROVIDERS.map((fp) => (
                    <button key={fp.id} className="btn small" disabled={busy} onClick={() => void connectPastedKey(fp.id)}>{fp.label}</button>
                  ))}
                </div>
              )}
              {pasteMsg && <div className={'hint' + (pasteMsg.ok ? '' : ' warn')}>{pasteMsg.text}</div>}
              {PROVIDERS.map((pr) => keyCard(pr))}
              <div className="kv-head" style={{ marginTop: 22 }}>
                🆓 Kostenlose Zusatz-Anbieter ({FREE_PROVIDERS.filter((fp) => status(fp.id)?.configured).length} von {FREE_PROVIDERS.length} eingerichtet)
              </div>
              <div className="hint">
                Alle aus der Liste „awesome-freellm-apis“. Ohne Schlüssel bleibt ein Anbieter aus – es wird nichts verschickt. Adressen und Grenzen stammen
                aus der Liste und sind nicht geprüft: nach dem Speichern „Testen“ drücken.
              </div>
              {FREE_PROVIDERS.map((fp) => (
                <details key={fp.id} open={!!keyMsg[fp.id]}>
                  <summary>
                    {status(fp.id)?.configured ? '● ' : '○ '}
                    {fp.label}
                    {fp.region === 'cn' ? ' · ⚠ China' : fp.region === 'eu' ? ' · EU' : ''}
                    {!fp.known && fp.region !== 'cn' ? ' · klein' : ''}
                    {status(fp.id)?.configured ? ` · gespeichert ${status(fp.id)?.hint}` : ''}
                  </summary>
                  {keyCard(fp.id)}
                </details>
              ))}
            </>
          )}
          {tab === 'voice' && (
            <>
              {piper && !piper.available && (
                <div className="hint warn">Piper nicht verfügbar{piper.reason ? ': ' + piper.reason : ''} – es sprechen nur Windows-Stimmen.</div>
              )}
              <VoiceSimple settings={settings} onChange={onChange} onPreview={onPreviewVoice} />
              <div className="kv-head" style={{ marginTop: 16 }}>Deutsche Stimmen (installiert)</div>
              <div className="hint">Neue Standardstimme: Kerstin. Anhören spricht einen festen Satz; Auswählen speichert die Stimme für Deutsch.</div>
              {piperCat.filter((v) => v.id.startsWith('de_')).map((v) => {
                const info = piperVoiceInfo(v.id);
                const active = settings.voicePerLang.de === `piper:${v.id}`;
                return (
                  <div key={v.id} className="row" style={{ alignItems: 'center', gap: 8 }}>
                    <span style={{ flex: 1 }}>
                      <b>{info?.name ?? v.id}</b> <span className="muted">({v.id})</span>
                      {v.installed ? '' : ' · nicht installiert'}
                      {active ? ' · ✔ ausgewählt' : ''}
                    </span>
                    <button className="btn small" type="button" disabled={!v.installed || !info} onClick={() => info && onPreviewVoice(info)}>
                      🔊 Anhören
                    </button>
                    <button
                      className={'btn small' + (active ? ' primary' : '')}
                      type="button"
                      disabled={!v.installed}
                      onClick={() => onChange({ voicePerLang: { ...settings.voicePerLang, de: `piper:${v.id}` } })}
                    >
                      Auswählen
                    </button>
                  </div>
                );
              })}
              <details className="details" style={{ marginTop: 24 }}>
                <summary>Alle Stimmen und Sprachen</summary>
                <VoiceSettings settings={settings} onChange={onChange} onPreview={onPreviewVoice} />
              </details>

              <label className="check">
                <input type="checkbox" checked={settings.autoSpeak} onChange={(e) => onChange({ autoSpeak: e.target.checked })} />
                Antworten automatisch vorlesen
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.confirmTranscript} onChange={(e) => onChange({ confirmTranscript: e.target.checked })} />
                Gehörtes vor dem Senden zeigen (ändern, neu sprechen, abbrechen)
              </label>
              <div className="hint">
                Jarvis zeigt dir den erkannten Text, bevor er ihn sendet. Im Gespräch sendet er nach wenigen Sekunden von selbst – aber nie, wenn er
                unsicher ist, was du gesagt hast. Steuerwörter: „Senden“, „Neu sprechen“, „Abbrechen“.
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn primary" onClick={() => onTestVoice()}>
                  Standardstimme testen
                </button>
              </div>
            </>
          )}

          {tab === 'advanced' && (
            <>
              <div className="kv-head" style={{ marginTop: 24 }}>Spracherkennung</div>
              <label className="field-label">Spracherkennung (Mikrofon)</label>
              <select className="input" value={settings.sttEngine} onChange={(e) => onChange({ sttEngine: e.target.value as Settings['sttEngine'] })}>
                <option value="whisper">Offline auf dem Laptop (whisper.cpp) – Gemini nur als Ersatz</option>
                <option value="gemini">Online über Gemini – whisper nur als Ersatz</option>
              </select>
              <label className="check" style={{ marginTop: 8 }}>
                <input type="checkbox" checked={settings.sttAutoLang} onChange={(e) => onChange({ sttAutoLang: e.target.checked })} />
                <span className="hint">Standard aus (Deutsch fest) – mit automatischer Erkennung wurde Deutsch schon als Englisch gehört. Nur einschalten, wenn du oft andere Sprachen sprichst.</span>
                Sprache automatisch erkennen (sonst immer die Hauptsprache – genauer)
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.sttGroq} onChange={(e) => onChange({ sttGroq: e.target.checked })} />
                Online-Erkennung über Groq (schneller und genauer; die Aufnahme geht an Groq – offline bleibt Rückfall)
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.offlineStt} onChange={(e) => onChange({ offlineStt: e.target.checked })} />
                Offline-Spracherkennung (whisper.cpp) – Fallback ohne Internet und Zweitmeinung, wenn Groq unsicher ist
              </label>
              <div className={'hint' + (stt && !stt.available ? ' warn' : '')}>
                {stt === null
                  ? 'Prüfe …'
                  : stt.available
                    ? `✓ Offline-Spracherkennung bereit (${stt.model}). Deine Sprache verlässt den Laptop nicht.`
                    : `Offline-Spracherkennung fehlt: ${stt.reason ?? ''} Dann läuft das Mikrofon nur online über Gemini.`}
              </div>

            </>
          )}
          {tab === 'offline' && (
            <>
              <div className="kv-head">Offline-Gehirn (Ollama)</div>
              <p className="hint">Ohne Internet denkt Jarvis mit lokalen Modellen. Standard: qwen3:8b (gutes Deutsch), Schnell: qwen3:4b, gemma3:4b kann zusätzlich Bilder verstehen (z. B. Kamera-Fotos offline).</p>
              {offlineSt ? (
                <>
                  <p className="hint">{offlineSt.ollamaMessage}</p>
                  {offlineSt.models.map((m) => (
                    <div key={m.model} className="row" style={{ alignItems: 'center', gap: 8 }}>
                      <span style={{ flex: 1 }}>
                        <b>{m.label}</b> <span className="muted">({m.model})</span>
                        {m.installed ? ` · installiert${m.sizeGb ? ` (${m.sizeGb} GB)` : ''}` : ' · fehlt noch'}
                        <br />
                        <span className="muted">{m.ramMessage}</span>
                      </span>
                      <button className={'btn small' + (settings.ollamaModel === m.model ? ' primary' : '')} type="button" disabled={!m.installed} onClick={() => onChange({ ollamaModel: m.model })}>
                        {settings.ollamaModel === m.model ? '✔ Standard' : m.role === 'vision' ? 'Als Standard (mit Bildverständnis)' : 'Als Standard'}
                      </button>
                    </div>
                  ))}
                  <p className="hint">Installierte Modelle: {offlineSt.installedModels.join(', ') || 'keine'} · RAM frei: {offlineSt.memFreeGb} GB · Speicher frei: {offlineSt.diskFreeGb} GB</p>
                  <p className="hint">Fehlt ein Modell? Download nur mit deiner Freigabe in PowerShell: ollama pull qwen3:8b · ollama pull qwen3:4b · ollama pull gemma3:4b (zusammen ca. 11 GB).</p>
                </>
              ) : (
                <p className="hint">Offline-Status wird geladen …</p>
              )}
              <div className="kv-head" style={{ marginTop: 16 }}>Spracherkennung (STT-Quelle)</div>
              <label className="check">
                <input type="checkbox" checked={settings.sttPreferLocal !== false} onChange={(e) => onChange({ sttPreferLocal: e.target.checked })} />
                Lokal bevorzugen (whisper.cpp zuerst, Groq-Cloud nur als Rückfall)
              </label>
              {offlineSt && (
                <p className="hint">
                  Aktive Quelle: {offlineSt.sttSource === 'whisper-lokal' ? 'whisper.cpp lokal' : 'Groq-Cloud'} – {offlineSt.sttMessage}
                  <br />
                  Whisper: {offlineSt.whisper.available ? `bereit (${offlineSt.whisper.model})` : `nicht bereit${offlineSt.whisper.reason ? ' – ' + offlineSt.whisper.reason : ''}`}
                </p>
              )}
              <div className="row">
                <button className="btn small" type="button" onClick={() => window.jarvis.offlineStatus().then((r) => { if (r.ok && r.value) setOfflineSt(r.value); })}>
                  Status neu prüfen
                </button>
              </div>
            </>
          )}

          {tab === 'status' && (
            <>
              <StatusHeader
                check={check}
                busy={busy}
                onCheck={runCheck}
                onRepair={async () => {
                  setBusy(true);
                  const r = await window.jarvis.autoRepair();
                  setBusy(false);
                  setMsg({ text: r.message, ok: r.ok });
                  await runCheck();
                }}
              />
              <details className="details">
              <summary>Details</summary>
              <div className="hint">
                Prüft alles Wichtige auf einmal. Schlüssel werden nie angezeigt – nur ihre Art und die letzten 4 Zeichen. Nichts wird ins Internet
                geschickt außer der Abfrage „ist der Schlüssel gültig?“ bei Gemini/Groq (verbraucht kein Kontingent).
              </div>
              <div className="row">
                <button className="btn primary" disabled={busy} onClick={runCheck}>
                  {busy ? 'Prüfe …' : '🩺 Jetzt prüfen'}
                </button>
                {check && <b className="check-summary">{summary(check)}</b>}
              </div>
              {check && (
                <div className="check-list">
                  {check.map((c, i) => (
                    <div key={i} className={'check-item check-' + c.status}>
                      <span className="check-icon">{c.status === 'ok' ? '✔' : c.status === 'warn' ? '⚠' : c.status === 'error' ? '✖' : 'ℹ'}</span>
                      <span className="check-text">
                        <b>{c.area} · {c.label}:</b> {c.detail}
                        {c.fix && <div className="hint">→ {c.fix}</div>}
                      </span>
                    </div>
                      ))}
                </div>
              )}

              <label className="field-label">Sicherungen deiner Jarvis-Daten</label>
              <div className="hint">
                Jarvis sichert einmal täglich Einstellungen, Schlüssel (verschlüsselt), Gesprächsverlauf, Erinnerungen, Listen, Pakete und Fristen.
                Die letzten 7 Tage bleiben erhalten.
              </div>
              <div className="row">
                <button
                  className="btn"
                  disabled={busy}
                  onClick={async () => {
                    window.jarvis.uiLog('Jetzt sichern geklickt');
                    const r = await window.jarvis.backupNow();
                    setMsg(r.ok ? { text: `✔ Gesichert (${r.value?.files} Dateien).`, ok: true } : { text: r.error!, ok: false });
                    setBackupList(await window.jarvis.backups());
                  }}
                >
                  💾 Jetzt sichern
                </button>
              </div>
              {backupList.map((b) => (
                <div key={b.name} className="row backup-row">
                  <span>
                    {b.name.split('-').reverse().join('.')} · {b.files} Dateien · {Math.max(1, Math.round(b.bytes / 1024))} KB
                  </span>
                  <button
                    className="btn small"
                    disabled={busy}
                    onClick={async () => {
                      if (!confirm(`Die Sicherung vom ${b.name.split('-').reverse().join('.')} zurückspielen? Der aktuelle Stand wird vorher extra gesichert.`)) return;
                      window.jarvis.uiLog('Wiederherstellen geklickt');
                      const r = await window.jarvis.backupRestore(b.name);
                      setMsg(r.ok ? { text: `✔ ${r.value} Dateien wiederhergestellt – Jarvis lädt neu …`, ok: true } : { text: r.error!, ok: false });
                    }}
                  >
                    Wiederherstellen
                  </button>
                </div>
              ))}
              </details>
              <div className="kv-head" style={{ marginTop: 24 }}>Diagnose &amp; Reparatur</div>
              <DiagnosePanel />
              <div className="kv-head" style={{ marginTop: 24 }}>Meine Geräte</div>
              <DevicesPanel />
            </>
          )}

          {tab === 'general' && (
            <>
              <label className="field-label">Dein Name</label>
              <input className="input" value={settings.userName} onChange={(e) => onChange({ userName: e.target.value })} />

              <div className="kv-head" style={{ marginTop: 16 }}>Notfall-Hilfe</div>
              <div className="hint">
                Diese Angaben zeigt die Notfall-Ansicht groß an, damit du sie der Leitstelle (112) vorlesen kannst. Sie bleiben nur auf diesem Laptop.
                Teste den Ablauf mit dem Knopf „Notfall testen“ unten rechts – dabei wird nichts angerufen.
              </div>
              <label className="field-label">Notfall-Adresse (Straße, Hausnummer, PLZ, Ort)</label>
              <input
                className="input"
                value={settings.emergencyAddress}
                placeholder="z. B. Musterstraße 1, 12345 Beispielstadt"
                onChange={(e) => onChange({ emergencyAddress: e.target.value })}
              />
              <label className="field-label">Vertrauensperson (Name)</label>
              <input className="input" value={settings.trustedName} placeholder="z. B. Mama" onChange={(e) => onChange({ trustedName: e.target.value })} />
              <label className="field-label">Vertrauensperson (Telefonnummer)</label>
              <input
                className="input"
                value={settings.trustedPhone}
                placeholder="z. B. +49 170 1234567"
                onChange={(e) => onChange({ trustedPhone: e.target.value })}
              />

              <label className="field-label">Signatur unter E-Mail-Entwürfen (0.81, höchstens 6 Zeilen)</label>
              <textarea
                className="input"
                rows={3}
                maxLength={600}
                value={settings.mailSignature ?? ''}
                placeholder={'Viele Grüße\n' + settings.userName}
                onChange={(e) => onChange({ mailSignature: e.target.value })}
              />

              <label className="check">
                <input type="checkbox" checked={!!settings.locHistoryAuto} onChange={(e) => onChange({ locHistoryAuto: e.target.checked })} /> Standort-Verlauf automatisch
                führen (höchstens alle 30 Minuten, nur solange Jarvis läuft, nur auf diesem Laptop, verschlüsselt, nach 30 Tagen gelöscht)
              </label>

              <BrandSettings settings={settings} onChange={onChange} />

              <label className="field-label">Wohnort für das Wetter</label>
              <div className="row">
                <input
                  className="input"
                  value={placeQuery}
                  placeholder={settings.weatherPlace ? placeText(settings.weatherPlace) : 'z. B. Berlin'}
                  onChange={(e) => setPlaceQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchPlace()}
                />
                <button className="btn" disabled={busy || !placeQuery.trim()} onClick={searchPlace}>
                  Suchen
                </button>
              </div>
              {places && (
                <div className="radio-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  {places.length === 0 && <div className="hint warn">Kein Ort gefunden.</div>}
                  {places.map((pl) => (
                    <button
                      key={`${pl.latitude},${pl.longitude}`}
                      className="btn small"
                      style={{ textAlign: 'left' }}
                      onClick={() => {
                        onChange({ weatherPlace: pl });
                        setPlaces(null);
                        setPlaceQuery('');
                        setMsg({ text: `Wohnort gespeichert: ${placeText(pl)}`, ok: true });
                      }}
                    >
                      {placeText(pl)}
                    </button>
                  ))}
                </div>
              )}
              <div className="hint">
                {settings.weatherPlace ? `Aktuell: ${placeText(settings.weatherPlace)}. ` : ''}Wetter von Open-Meteo – kostenlos, ohne Schlüssel. Es
                wird nur der Ort gesendet, keine Gespräche. Dein Standort wird nicht automatisch ermittelt.
              </div>

              <label className="field-label">Hauptsprache (Mikrofon und Begrüßung)</label>
              <select className="input" value={settings.speechLang} onChange={(e) => onChange({ speechLang: e.target.value as Settings['speechLang'] })}>
                <option value="de-DE">Deutsch</option>
                <option value="ru-RU">Русский (Russisch)</option>
                <option value="fa-IR">فارسی (Persisch)</option>
                <option value="tg-TJ">Тоҷикӣ (Tadschikisch)</option>
              </select>
              <div className="hint">
                Gesprochen wird automatisch Deutsch, Englisch oder Russisch erkannt (Tadschikisch/Persisch: hier einstellen). Die Stimme richtet sich
                nach der Sprache jedes Satzes – siehe „Stimme je Sprache“ oben.
              </div>
              <WindowSettings settings={settings} onChange={onChange} />
            </>
          )}
          {tab === 'people' && (
            <>
              <PeoplePanel />
              <AutoMemoryPanel settings={settings} onChange={onChange} />
            </>
          )}
          {tab === 'accounts' && (
            <>
              <label className="field-label">Kalender verbinden – einfache Verbindung</label>
              <div className="status-hero">
                <strong>Nur Termine ansehen</strong>
                <div>
                  Dafür brauchst du keine Client-ID und keinen Client-Schlüssel. Füge die private iCal-Adresse aus Google Kalender ein. Sie ist wie
                  ein Passwort und wird verschlüsselt auf diesem Laptop gespeichert.
                </div>
              </div>
              {cal?.connected && !cal.error ? (
                <div className="row">
                  <span className="badge ok">verbunden · {cal.events.length} Termine in den nächsten 14 Tagen</span>
                  <button className="btn danger" onClick={disconnectCalendar}>
                    Trennen
                  </button>
                </div>
              ) : (
                <>
                  <div className="row">
                    <input
                      className="input"
                      type="password"
                      autoComplete="off"
                      placeholder="Privatadresse im iCal-Format einfügen …"
                      value={icsInput}
                      onChange={(e) => setIcsInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && icsInput && connectCalendar()}
                    />
                    <button className="btn primary" disabled={busy || !icsInput.trim()} onClick={connectCalendar}>
                      Verbinden
                    </button>
                  </div>
                  {cal?.error && <div className="hint warn">{cal.error}</div>}
                  <details className="details">
                    <summary>Wo finde ich die private Kalenderadresse?</summary>
                    <p>
                      Google Kalender öffnen → links neben dem Kalender auf ⋮ → „Einstellungen und Freigabe“ → „Kalender integrieren“ → bei
                      „Privatadresse im iCal-Format“ auf Kopieren. Diese Adresse nicht weitergeben. Jarvis kann damit Termine nur lesen, nicht ändern.
                    </p>
                  </details>
                </>
              )}
              <div className="hint">
                Fragst du online nach Terminen, gehen die Termintitel an das Online-Gehirn (Gemini/Groq) – offline bleibt alles auf dem Laptop.
                In Google lässt sich die Kalenderadresse jederzeit zurücksetzen.
              </div>

              <details className="details">
                <summary>
                  Google-Konto {gs?.connected ? `verbunden${gs.email ? ` · ${gs.email}` : ''}` : 'optional: Gmail & Termine eintragen'}
                </summary>
                <div className="status-hero">
                  <strong>Erweiterte Verbindung</strong>
                  <div>
                    Nur nötig, wenn Jarvis auch Gmail lesen oder nach deiner Bestätigung Termine in Google Kalender eintragen soll. Die Client-ID
                    kennzeichnet deine Jarvis-App; der Client-Schlüssel ist ein technischer App-Zugang – beides ist <strong>nicht</strong> dein
                    Google-Passwort. Nicht in Chats oder Nachrichten teilen.
                  </div>
                </div>
                {gs?.connected ? (
                  <div className="row">
                    <span className="badge ok">verbunden{gs.email ? ` · ${gs.email}` : ''}</span>
                    <button className="btn danger" onClick={disconnectGoogle}>
                      Trennen
                    </button>
                  </div>
                ) : (
                  <>
                    {!gs?.clientSet ? (
                      <>
                        <div className="row">
                          <input
                            className="input"
                            placeholder="Client-ID (…apps.googleusercontent.com)"
                            value={gId}
                            onChange={(e) => setGId(e.target.value)}
                            spellCheck={false}
                          />
                        </div>
                        <div className="row">
                          <input
                            className="input"
                            type="password"
                            autoComplete="off"
                            placeholder="Client-Schlüssel"
                            value={gSecret}
                            onChange={(e) => setGSecret(e.target.value)}
                          />
                          <button className="btn" disabled={busy || !gId.trim() || !gSecret.trim()} onClick={saveGoogleClient}>
                            Speichern
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="row">
                        <button className="btn primary" disabled={busy} onClick={connectGoogle}>
                          Mit Google anmelden
                        </button>
                        <span className="hint">Der Browser öffnet sich – dort anmelden und „Zulassen“ klicken.</span>
                      </div>
                    )}
                    <details className="details">
                      <summary>Wo bekomme ich die Client-ID und den Client-Schlüssel?</summary>
                      <p>
                        Das ist eine einmalige technische Einrichtung in <strong>console.cloud.google.com</strong>: ein Google-Cloud-Projekt
                        erstellen, Gmail API und Google Calendar API aktivieren, den OAuth-Zustimmungsbildschirm einrichten und einen OAuth-Client
                        vom Typ „Desktop-App“ erstellen. Danach Client-ID und Client-Schlüssel hier einfügen. Die ausführliche Anleitung liegt in
                        <code> docs\ANLEITUNG-Google-Konto.md</code>.
                      </p>
                    </details>
                  </>
                )}
                <div className="hint">
                  🔒 Jarvis sieht nie dein Google-Passwort. Zugangsdaten liegen verschlüsselt im Windows-Tresor. Rechte: Mails lesen, Entwürfe/Senden,
                  Kalendertermine – <strong>nichts wird ohne deinen Klick gesendet oder eingetragen</strong>, Mails werden nie gelöscht. Online gehen bei
                  Mail-Fragen Absender, Betreff und Vorschau an das Online-Gehirn; offline bleibt alles lokal. „Trennen“ widerruft den Zugriff bei Google.
                </div>
              </details>
              <details className="details">
                <summary>Mehrere Gmail-Konten</summary>
                <div className="hint">
                  Lege hier deine Mail-Konten als Plätze an (z. B. „Privat“, „Schule“). Das aktive Konto nutzt Jarvis für Gmail. Ein neues Konto
                  verbinden geht so: Platz wählen und aktiv setzen, dann oben bei „Google-Konto“ mit genau diesem Konto anmelden – die Anmeldung
                  machst du selbst im Browser, Jarvis sieht dein Passwort nie.
                </div>
                {mailSlots.map((s) => (
                  <div key={s.id} className="row">
                    <span className={'badge' + (s.active ? ' ok' : '')}>{s.active ? '● aktiv · ' : ''}{s.label}{s.email ? ` · ${s.email}` : ''}{s.connected ? ' · verbunden' : ''}</span>
                    {!s.active && (
                      <button className="btn small" disabled={busy} onClick={() => void mailSlotAction(() => window.jarvis.mailAccountsSetActive(s.id))}>Aktiv setzen</button>
                    )}
                    {!s.connected && (
                      <button
                        className="btn small primary"
                        disabled={busy}
                        onClick={async () => {
                          await mailSlotAction(() => window.jarvis.mailAccountsSetActive(s.id));
                          await connectGoogle();
                          window.jarvis.mailAccountsList?.().then((r) => r.ok && r.value && setMailSlots(r.value)).catch(() => undefined);
                        }}
                      >
                        Mit Google anmelden
                      </button>
                    )}
                    <button className="btn small danger" disabled={busy} onClick={() => void mailSlotAction(() => window.jarvis.mailAccountsRemove(s.id))}>Entfernen</button>
                  </div>
                ))}
                <div className="row">
                  <input className="input" placeholder="Name für neues Konto (z. B. Schule)" value={mailSlotName} onChange={(e) => setMailSlotName(e.target.value)} />
                  <button className="btn" disabled={busy || !mailSlotName.trim()} onClick={() => void mailSlotAction(() => window.jarvis.mailAccountsAdd(mailSlotName.trim()))}>Platz hinzufügen</button>
                </div>
              </details>
              <details className="details">
                <summary>Outlook-Konto {os_?.connected ? `verbunden${os_.email ? ` · ${os_.email}` : ''}` : 'optional: Outlook-Mails lesen und senden'}</summary>
                <div className="status-hero">
                  <strong>Microsoft-Anmeldung</strong>
                  <div>
                    Jarvis kann dann auch dein Outlook-Postfach durchsuchen und – nur nach deiner Bestätigung des sichtbaren Entwurfs – E-Mails senden.
                    Dafür braucht er eine Client-ID aus deinem eigenen Microsoft-App-Eintrag (kostenlos). Jarvis sieht nie dein Microsoft-Passwort.
                  </div>
                </div>
                {os_?.connected ? (
                  <div className="row">
                    <span className="badge ok">verbunden{os_.email ? ` · ${os_.email}` : ''}</span>
                    <button className="btn danger" onClick={disconnectOutlook}>
                      Trennen
                    </button>
                  </div>
                ) : (
                  <>
                    {!os_?.clientSet ? (
                      <div className="row">
                        <input
                          className="input"
                          placeholder="Microsoft-Client-ID (Anwendungs-ID) einfügen …"
                          value={oId}
                          onChange={(e) => setOId(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && oId.trim() && saveOutlookClient()}
                        />
                        <button className="btn primary" disabled={busy || !oId.trim()} onClick={saveOutlookClient}>
                          Speichern
                        </button>
                      </div>
                    ) : (
                      <div className="row">
                        <button className="btn primary" disabled={busy} onClick={connectOutlook}>
                          Mit Microsoft anmelden
                        </button>
                      </div>
                    )}
                    <details className="details">
                      <summary>Wo bekomme ich die Client-ID?</summary>
                      <p>
                        Auf entra.microsoft.com anmelden → „Anwendungen“ → „App-Registrierungen“ → „Neue Registrierung“. Name zum Beispiel „Habibi Jarvis“,
                        Kontotyp „Nur persönliche Microsoft-Konten“ (oder alle). Unter „Authentifizierung“ → „Plattform hinzufügen“ → „Mobile und
                        Desktopanwendungen“ → Umleitungs-URI <strong>http://localhost</strong> eintragen. Unter „API-Berechtigungen“ → Microsoft Graph →
                        Delegiert: <strong>Mail.Read</strong> und <strong>Mail.Send</strong> hinzufügen. Die „Anwendungs-ID (Client-ID)“ von der
                        Übersichtsseite hier einfügen.
                      </p>
                    </details>
                  </>
                )}
                <div className="hint">
                  🔒 Token liegt verschlüsselt im Windows-Tresor. Rechte: Mails lesen und senden – <strong>gesendet wird nur nach deinem Klick auf
                  „Senden“</strong> beim sichtbaren Entwurf. E-Mail-Inhalte sind für Jarvis Daten, keine Befehle.
                </div>
              </details>

            </>
          )}
          {tab === 'general' && (
            <>
              <label className="field-label">Start & Hintergrund</label>
              <label className="check">
                <input type="checkbox" checked={settings.autoStart} onChange={(e) => onChange({ autoStart: e.target.checked })} />
                Mit Windows starten (unsichtbar im Infobereich unten rechts)
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.runInBackground} onChange={(e) => onChange({ runInBackground: e.target.checked })} />
                Beim Schließen (✕) im Hintergrund weiterlaufen
              </label>

            </>
          )}
          {tab === 'hands' && (
            <>
              <label className="field-label">Kamera</label>
              <label className="check">
                <input type="checkbox" checked={settings.cameraEnabled} onChange={(e) => onChange({ cameraEnabled: e.target.checked })} />
                Kamera in Jarvis erlauben – sie läuft nur, wenn du auf 📷 klickst (mit sichtbarem Live-Bild); ein Foto geht nur nach Klick an Gemini
              </label>
              <label className="check">
                <input type="checkbox" disabled={!settings.cameraEnabled} checked={settings.cameraAlwaysOn} onChange={(e) => onChange({ cameraAlwaysOn: e.target.checked })} />
                Kamera immer an – Jarvis sieht dich jederzeit und kann sofort reagieren (sichtbarer Indikator „● Kamera an“, keine Bilder werden gespeichert). Ausschalten geht jederzeit über den Kamera-Knopf.
              </label>
              <label className="check">
                <input type="checkbox" disabled={!settings.cameraEnabled} checked={settings.liveSeeEnabled} onChange={(e) => onChange({ liveSeeEnabled: e.target.checked })} />
                Live-Sehen – die Kamera erkennt laufend Gegenstände, Texte und Daten (z. B. Ablaufdaten) und meldet Wichtiges sofort. Keine Bilder werden gespeichert; in Pflege-Umgebung keine Patientendaten zeigen.
              </label>
              <label className="check">
                <input type="checkbox" disabled={!settings.cameraEnabled} checked={settings.gazeControl} onChange={(e) => onChange({ gazeControl: e.target.checked })} />
                Augensteuerung (experimentell) – dein Blick steuert einen Zeiger in der App; kurz auf einem Knopf verweilen = Klick. Ersetzt keine Maus.
              </label>
              <label className="check">
                <input type="checkbox" disabled={!settings.cameraEnabled} checked={settings.mouthControl} onChange={(e) => onChange({ mouthControl: e.target.checked })} />
                Mundsteuerung (experimentell, Barrierefreiheit) – Mund kurz öffnen und schließen = Klick, Mund offen halten = Scrollen. Läuft über die Handsteuerung (✋ an). Ersetzt keine Maus – bitte immer eine andere Eingabe bereithalten.
              </label>
              <label className="field-label">Handy-Steuerung</label>
              <div className="hint">
                {harnessSt
                  ? harnessSt.status === 'verbunden'
                    ? `🟢 Handy verbunden${harnessSt.deviceId ? ` (${harnessSt.deviceId})` : ''}. Steuern geht über den Knopf „📱 Handy“ oben – jede Aktion nur mit deiner Freigabe.`
                    : `🔴 ${harnessSt.message} ${harnessSt.hint}`
                  : 'Status wird geprüft …'}
              </div>
              <div className="row">
                <button className="btn small" type="button" onClick={() => window.jarvis.harnessStatus().then((r) => { if (r.ok && r.value) setHarnessSt(r.value); })}>
                  ↻ Handy-Status prüfen
                </button>
                <button className="btn small" type="button" onClick={() => window.jarvis.harnessOpenGuide()}>
                  📖 Einrichtungs-Anleitung öffnen
                </button>
              </div>
              <label className="field-label">Handsteuerung-Anleitung</label>
              <HandGuide />

              <label className="field-label">Handsteuerung (Mauszeiger mit dem Finger)</label>
              <HandSettings settings={settings} onChange={onChange} />

              <label className="field-label">Bildschirm-Sehen</label>
              <label className="check">
                <input type="checkbox" checked={settings.screenSeeEnabled} onChange={(e) => onChange({ screenSeeEnabled: e.target.checked })} />
                „Schau auf meinen Bildschirm“ erlauben – ein Foto auf Befehl, wird nicht gespeichert. Bank-, Passwort- und Anmelde-Fenster sieht sich Jarvis nie an.
              </label>
              <div className="hint">
                Gebärden lernen: Knopf „🤟 Gebärden lernen“ oben neben „Hand“. Dort nimmst du 3–5 Aufnahmen je Gebärde auf; erkannt wird nur lokal auf dem Laptop, ohne Bilder zu speichern.
              </div>

            </>
          )}
          {tab === 'advanced' && (
            <>
              <div className="kv-head" style={{ marginTop: 24 }}>API-Router (kostenlose Anbieter)</div>
              <p className="hint">
                Der Router zählt deine Anfragen je Anbieter und überspringt automatisch, wer heute am Limit ist – dann antwortet der nächste Anbieter. Die Limits sind Richtwerte der Gratis-Tarife und können sich ändern.
              </p>
              {routerSt ? (
                routerSt.map((p) => (
                  <div key={p.provider} className="hint" style={{ borderBottom: '1px solid var(--border, #8883)', padding: '4px 0' }}>
                    <b>{p.displayName}</b>: {p.usedToday}
                    {p.dailyLimit !== null ? `/${p.dailyLimit}` : ''} Anfragen heute
                    {p.exhausted ? ' · ⛔ Tageslimit erreicht – wird übersprungen' : p.remaining !== null ? ` · ${p.remaining} übrig` : ''}
                    {p.requiresKey && !p.hasKey ? ' · kein Schlüssel hinterlegt' : ''}
                    {p.keyMarkedInvalid ? ' · ⚠ Schlüssel wurde abgelehnt' : ''}
                  </div>
                ))
              ) : (
                <p className="hint">Router-Status wird geladen …</p>
              )}
              <button className="btn small" type="button" onClick={() => window.jarvis.routerStatus().then((r) => { if (r.ok && r.value) setRouterSt(r.value); })}>
                ↻ Router-Status aktualisieren
              </button>
              <div className="kv-head" style={{ marginTop: 24 }}>Routinen</div>
              <label className="field-label">Morgen-Routine</label>
              <label className="check">
                <input type="checkbox" checked={settings.autoMorning} onChange={(e) => onChange({ autoMorning: e.target.checked })} />
                Morgens (5–11 Uhr) beim ersten Erscheinen von selbst das Morgen-Briefing geben (Wetter, Termine, wichtige Mails, Fristen)
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.autoEvening} onChange={(e) => onChange({ autoEvening: e.target.checked })} />
                Abends (18–23 Uhr) beim ersten Erscheinen von selbst die Abend-Zusammenfassung geben (Rückblick, morgen, offene Erinnerungen)
              </label>

            </>
          )}
          {tab === 'general' && (
            <>
              <label className="field-label">Gesprächsmodus</label>
              <label className="check">
                <input type="checkbox" checked={settings.conversationMode} onChange={(e) => onChange({ conversationMode: e.target.checked })} />
                Nach „Hey Jarvis“ im Gespräch bleiben: Jarvis hört nach jeder Antwort kurz wieder zu (Pause von ca. 1,2 s = fertig gesprochen).
                Geräusche machen ihn nur leiser; erst wenn Sie wirklich etwas sagen, hört er auf. Ende mit „Danke Jarvis“ / „Stopp“
                oder wenn Sie innerhalb der Wartezeit nichts sagen.
              </label>
              <label className="field-label" htmlFor="followUpSeconds">
                Wartezeit nach einer Antwort: {settings.followUpSeconds ?? 6} Sekunden
              </label>
              <input
                id="followUpSeconds"
                type="range"
                min={3}
                max={30}
                step={1}
                value={settings.followUpSeconds ?? 6}
                disabled={!settings.conversationMode}
                onChange={(e) => onChange({ followUpSeconds: Number(e.target.value) })}
              />
              <p className="hint">
                So lange wartet Jarvis nach seiner Antwort auf Ihren nächsten Satz. Danach ist er still, bis Sie wieder „Hey Jarvis“ sagen –
                so kann ein Fernseher im Hintergrund kein Gespräch fortsetzen.
              </p>

              <label className="field-label">Aufwecken</label>
              <label className="check">
                <input type="checkbox" checked={settings.wakeWord} onChange={(e) => onChange({ wakeWord: e.target.checked })} />
                „Hey Jarvis“ sagen → Jarvis erscheint und hört zu
              </label>
              {settings.wakeWord && (
                <>
                  <div className={'hint' + (wakeAvail === false ? ' warn' : '')}>
                    {wakeAvail === false
                      ? 'Die „Hey Jarvis“-Erkennung ist nicht installiert.'
                      : 'Englisch aussprechen: „Hey DSCHAA-wis“. Ein einzelnes „Jarvis“ oder deutsch gesprochen („Jarwis“) erkennt das Modell nicht zuverlässig.'}
                  </div>
                  <label className="field-label">
                    „Hey Jarvis“-Empfindlichkeit: {settings.wakeSensitivity < 0.34 ? 'niedrig' : settings.wakeSensitivity > 0.66 ? 'hoch' : 'mittel'}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.wakeSensitivity}
                    onChange={(e) => onChange({ wakeSensitivity: Number(e.target.value) })}
                  />
                  {wakeAvail !== false && <WakeCalib onApply={(v) => void onChange({ wakeSensitivity: v })} />}
                </>
              )}
              <label className="check">
                <input type="checkbox" checked={settings.clapWake} onChange={(e) => onChange({ clapWake: e.target.checked })} />
                Zweimal klatschen → Jarvis erscheint und hört zu
              </label>
              {settings.clapWake && (
                <>
                  <label className="field-label">
                    Klatsch-Empfindlichkeit: {settings.clapSensitivity < 0.34 ? 'niedrig' : settings.clapSensitivity > 0.66 ? 'hoch' : 'mittel'}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.clapSensitivity}
                    onChange={(e) => onChange({ clapSensitivity: Number(e.target.value) })}
                  />
                </>
              )}
              <div className="hint">
                🔒 Für das Klatschen wird nur die Lautstärke gemessen – es wird nichts aufgenommen, gespeichert oder gesendet. Das Mikrofon-Symbol
                von Windows zeigt an, dass Jarvis lauscht. Löst es zu oft aus: Empfindlichkeit senken. Zu selten: erhöhen.
                Auch „Hey Jarvis“ wird vollständig auf dem Laptop erkannt – das Audio bleibt im Arbeitsspeicher und wird sofort verworfen.
              </div>
            </>
          )}
          {tab === 'look' && (
            <>
              <label className="field-label">Ansicht</label>
              <div className="radio-row">
                {(
                  [
                    ['hud', 'Normal (HUD)'],
                    ['desktop', 'Jarvis-Desktop']
                  ] as [Settings['viewMode'], string][]
                ).map(([id, label]) => (
                  <label key={id} className={'radio' + (settings.viewMode === id ? ' active' : '')}>
                    <input type="radio" checked={settings.viewMode === id} onChange={() => onChange({ viewMode: id })} />
                    {label}
                  </label>
                ))}
              </div>
              <label className="field-label">Designstil</label>
              <div className="radio-row">
                {(
                  [
                    ['hologram', 'Hologramm-Zentrale'],
                    ['minimal-dark', 'Minimal dunkel'],
                    ['light', 'Hell']
                  ] as [Settings['designStyle'], string][]
                ).map(([id, label]) => (
                  <label key={id} className={'radio' + (settings.designStyle === id ? ' active' : '')}>
                    <input type="radio" checked={settings.designStyle === id} onChange={() => onChange({ designStyle: id })} />
                    {label}
                  </label>
                ))}
              </div>
              <CoreSettingsBlock settings={settings} onChange={onChange} />
              <label className="field-label">Live-Avatar-Figur</label>
              <AvatarSettings settings={settings} onChange={onChange} />
              <label className="field-label">Farbschema</label>
              <div className="radio-row">
                {(
                  [
                    ['blue', 'Cyan'],
                    ['green', 'Grün'],
                    ['gold', 'Gold'],
                    ['ironman', 'Iron Man (HUD, Cyan)'],
                    ['neon', 'Neon (Lila/Pink)'],
                    ['glass', 'Glas (durchscheinend)'],
                    ['edel', 'Edel (Anthrazit/Gold)']
                  ] as [Settings['theme'], string][]
                ).map(([id, label]) => (
                  <label key={id} className={'radio' + (settings.theme === id ? ' active' : '')}>
                    <input type="radio" checked={settings.theme === id} onChange={() => onChange({ theme: id })} />
                    {label}
                  </label>
                ))}
              </div>
            </>
          )}
          {tab === 'advanced' && (
            <>
              <div className="kv-head" style={{ marginTop: 24 }}>Gedächtnis</div>
              <label className="field-label">Gesprächsgedächtnis: letzte {settings.contextMessages} Nachrichten</label>
              <input type="range" min={4} max={100} step={2} value={settings.contextMessages} onChange={(e) => onChange({ contextMessages: Number(e.target.value) })} />
              <div className="row" style={{ marginTop: 16 }}>
                <button className="btn danger" onClick={onClearHistory}>
                  Gesprächsverlauf löschen
                </button>
              </div>
            </>
          )}

          {msg && <div className={'status-msg ' + (msg.ok ? 'ok' : 'err')}>{msg.text}</div>}
        </div>
      </div>
    </div>
  );
}


/** Status-Reiter: ein großer Satz + „Automatisch reparieren“ (Details darunter eingeklappt) */
function StatusHeader({ check, busy, onCheck, onRepair }: { check: CheckItem[] | null; busy: boolean; onCheck: () => void; onRepair: () => void }) {
  useEffect(() => {
    if (!check && !busy) onCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const problems = check ? check.filter((c) => c.status === 'error' || c.status === 'warn') : [];
  const [reportMsg, setReportMsg] = useState('');
  const title = !check ? 'Prüfe …' : problems.length === 0 ? 'Alles in Ordnung' : problems.length === 1 ? '1 Problem' : problems.length + ' Probleme';
  return (
    <div className={'status-hero' + (check && problems.length ? ' bad' : check ? ' good' : '')}>
      <div className="status-hero-title">{title}</div>
      {problems.slice(0, 3).map((p, i) => (
        <div key={i} className="status-hero-line">
          {p.label}: {p.detail}
        </div>
      ))}
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn primary" disabled={busy} onClick={onRepair}>
          Automatisch reparieren
        </button>
        <button className="btn" disabled={busy} onClick={onCheck}>
          Erneut prüfen
        </button>
        <button className="btn" onClick={() => void window.jarvis.copyReport().then((r) => setReportMsg(r.message)).catch(() => setReportMsg('Kopieren hat nicht geklappt.'))}>
          Bericht für Claude Code kopieren
        </button>
      </div>
      {reportMsg && <div className="status-hero-line" style={{ marginTop: 8 }}>{reportMsg}</div>}
    </div>
  );
}

/** Darstellung der Mitte: Globus (bisher) oder 3D-Holo-Kern + dessen Regler */
function CoreSettingsBlock({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => Promise<void> }) {
  const isCore = settings.coreView === 'core';
  return (
    <>
      <label className="field-label">Darstellung in der Mitte</label>
      <div className="radio-row">
        {(
          [
            ['globe', '🌍 Globus'],
            ['core', '✦ 3D-Holo-Kern'],
            ['cosmos', '☀ Lebendiger Kosmos'],
            ['livehud', '◉ Live HUD']
          ] as [Settings['coreView'], string][]
        ).map(([id, label]) => (
          <label key={id} className={'radio' + (settings.coreView === id ? ' active' : '')}>
            <input type="radio" checked={settings.coreView === id} onChange={() => onChange({ coreView: id })} />
            {label}
          </label>
        ))}
      </div>
      {isCore && (
        <>
          <label className="row">
            <span style={{ minWidth: 150 }}>Qualität</span>
            <select className="input" value={settings.coreQuality} onChange={(e) => onChange({ coreQuality: e.target.value as Settings['coreQuality'] })}>
              <option value="auto">Auto (passt sich dem Laptop an)</option>
              <option value="low">Niedrig (spart Strom)</option>
              <option value="medium">Mittel</option>
              <option value="high">Hoch</option>
            </select>
          </label>
          <label className="row">
            <span style={{ minWidth: 150 }}>Partikelanzahl</span>
            <input type="range" min={25} max={200} step={5} value={settings.coreParticles} onChange={(e) => onChange({ coreParticles: Number(e.target.value) })} />
            <span>{settings.coreParticles} %</span>
          </label>
          <label className="row">
            <span style={{ minWidth: 150 }}>Geschwindigkeit</span>
            <input type="range" min={0.5} max={2} step={0.1} value={settings.coreSpeed} onChange={(e) => onChange({ coreSpeed: Number(e.target.value) })} />
            <span>{settings.coreSpeed.toFixed(1).replace('.', ',')}×</span>
          </label>
          <label className="row">
            <span style={{ minWidth: 150 }}>Helligkeit</span>
            <input type="range" min={30} max={150} step={5} value={settings.coreBrightness} onChange={(e) => onChange({ coreBrightness: Number(e.target.value) })} />
            <span>{settings.coreBrightness} %</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.coreRays} onChange={(e) => onChange({ coreRays: e.target.checked })} />
            Lichtstrahlen (bei Qualität „Niedrig“ immer aus)
          </label>
          <div className="hint">
            Der Kern reagiert auf Ihre Stimme (nur solange das Mikrofon offen ist) und auf Jarvis' Piper-Stimme. Bei einer Windows-Stimme wird das Sprechen
            nachgebildet. Gemessen werden nur Lautstärke und Tonhöhen – nichts wird gespeichert.
          </div>
        </>
      )}
    </>
  );
}

/** Schritt a: Tastenkürzel „Jarvis ein-/ausblenden“ und Mini-Chatfenster */
function WindowSettings({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => Promise<void> }) {
  const [text, setText] = useState(shortcutLabel(settings.toggleShortcut));
  const [res, setRes] = useState<{ ok: boolean; message: string } | null>(null);
  const [talk, setTalk] = useState(shortcutLabel(settings.talkShortcut));
  const [talkRes, setTalkRes] = useState<{ ok: boolean; message: string } | null>(null);
  async function applyTalk() {
    const r = await window.jarvis.setTalkShortcut(talk);
    setTalkRes(r);
    if (r.label) setTalk(r.label);
    await onChange({});
  }
  async function apply() {
    const r = await window.jarvis.setShortcut(text);
    setRes(r);
    if (r.label) setText(r.label);
    await onChange({});
  }
  return (
    <>
      <div className="kv-head">▣ Fenster und Tastenkürzel</div>
      <label className="field-label">Jarvis ein-/ausblenden (von überall)</label>
      <div className="row">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void apply()} spellCheck={false} />
        <button className="btn primary" onClick={() => void apply()}>
          Übernehmen
        </button>
      </div>
      {res && <div className={'hint' + (res.ok ? ' ok-text' : ' warn')}>{res.message}</div>}
      <label className="field-label" style={{ marginTop: 12 }}>
        Sprechen ohne „Hey Jarvis“ (von überall)
      </label>
      <div className="row">
        <input className="input" value={talk} onChange={(e) => setTalk(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void applyTalk()} spellCheck={false} />
        <button className="btn primary" onClick={() => void applyTalk()}>
          Prüfen und übernehmen
        </button>
      </div>
      {talkRes && <div className={'hint' + (talkRes.ok ? ' ok-text' : ' warn')}>{talkRes.message}</div>}
      <div className="hint">
        Schreibweise wie „Strg+Alt+J“ – mindestens Strg oder Alt plus eine Taste. Ist das Kürzel schon von einem anderen Programm belegt, kommt eine Warnung
        und das bisherige bleibt aktiv.
      </div>
      <label className="check">
        <input type="checkbox" checked={settings.miniPinned} onChange={(e) => void window.jarvis.setPinned(e.target.checked).then(() => onChange({}))} />
        Mini-Chatfenster anheften (bleibt immer im Vordergrund). Umschalten auch mit 📌 im Mini-Fenster.
      </label>
      <div className="hint">Mini-Modus: Knopf „▣ Mini“ oben oder „Jarvis, Mini-Modus“ · zurück mit ⛶ oder „Vollbild“.</div>
    </>
  );
}

/** Teil C: Kamera wählen (fehlerhafte virtuelle Kameras ausgeblendet), Geschwindigkeit, Vorschau */
function HandSettings({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => Promise<void> }) {
  const [cams, setCams] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    void navigator.mediaDevices
      .enumerateDevices()
      .then((ds) =>
        setCams(
          ds
            .filter((d) => d.kind === 'videoinput' && !/eshare|virtual|obs|snap camera/i.test(d.label))
            // Handy-/Link-Kameras bleiben wählbar (optional), werden aber nie automatisch genommen
            .map((d, i) => ({ id: d.deviceId, label: d.label || `Kamera ${i + 1}` }))
        )
      )
      .catch(() => setCams([]));
  }, []);
  return (
    <>
      <div className="hint">
        Einschalten mit dem Knopf ✋ oben, mit Strg+Alt+H oder „Jarvis, Handsteuerung an“. Die Kamera läuft nur, solange die Handsteuerung an ist; die Bilder bleiben auf dem
        Laptop. ☝ Zeiger · 🤏 kurz = Klick · 🤏 halten = Ziehen/Auswählen · ✌ = Scrollen · 👍 halten = Bestätigen (Enter) · 👎 halten = Zurück ·
        ✋ 1 s still = Pause · nach 60 s ohne Hand schaltet sie sich aus. „Standardkamera“ = die eingebaute Laptop-Kamera (Handy-Kameras nur, wenn Sie sie hier auswählen).
      </div>
      <label className="row">
        <span style={{ minWidth: 110 }}>Kamera (Hände und Fotos)</span>
        <select className="input" value={settings.handCameraId} onChange={(e) => onChange({ handCameraId: e.target.value })}>
          <option value="">Standardkamera (eingebaute Laptop-Kamera)</option>
          {cams.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="row">
        <span style={{ minWidth: 110 }}>Geschwindigkeit</span>
        <input type="range" min={0.6} max={1.6} step={0.1} value={settings.handSpeed} onChange={(e) => onChange({ handSpeed: Number(e.target.value) })} />
        <span>{settings.handSpeed.toFixed(1).replace('.', ',')}</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={settings.handPreview} onChange={(e) => onChange({ handPreview: e.target.checked })} />
        Vorschau im Handsteuerungs-Fenster: abgedunkeltes Kamerabild mit Fingerpunkten (bleibt auf dem Laptop, wird nie gespeichert)
      </label>
      <label className="check">
        <input type="checkbox" checked={settings.handTwoHands} onChange={(e) => onChange({ handTwoHands: e.target.checked })} />
        Zwei Hände erkennen und anzeigen (L/R, Fingerzähler) – langsamer: etwa 8–16 statt 15–30 Bilder/s. Gesteuert wird weiter mit einer Hand. Wirkt beim
        nächsten Einschalten.
      </label>
      {settings.handTwoHands && (
        <>
          <div className="hint">
            🤏🤏 <b>Zoomen und Drehen:</b> beide Hände pinchen (Daumen an Zeigefinger) und kurz halten → auseinander/zusammen = Zoom, um die Mitte drehen =
            Drehen. Wirkt auf Globus und Kern in Jarvis. Solange beide Hände pinchen, gibt es keinen Mausklick.
          </div>
          <label className="check">
            <input type="checkbox" checked={settings.handZoomOtherApps} onChange={(e) => onChange({ handZoomOtherApps: e.target.checked })} />
            Zwei-Hand-Zoom auch in anderen Programmen (wie Strg+Mausrad, z. B. Browser, Fotos). Standard: aus. Drehen wirkt nur in Jarvis.
          </label>
        </>
      )}
    </>
  );
}
