import { Fragment, useEffect, useState } from 'react';
import { reminderIcon, repeatText } from '../../shared/repeat';
import type { ListItem, ListName } from '../../shared/lists';
import { wordOfDay } from '../../shared/words';
import { CARRIER_LABEL, type Parcel } from '../../shared/parcels';
import type { DocHit } from '../../shared/docsearch';
import {
  AI_MODE_LABELS,
  BRAIN_LABELS,
  PROVIDER_LABELS,
  type AiStatus,
  type CalEvent,
  type DeadlineSuggestion,
  type CalendarInfo,
  type MailInfo,
  type Reminder,
  type Settings,
  type SystemInfo,
  type WeatherReport
} from '../../shared/types';

function remWhen(t: number) {
  const d = new Date(t);
  const today = new Date();
  const tomorrow = new Date(Date.now() + 86400000);
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `heute ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `morgen ${time}`;
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' ' + time;
}

/** Erinnerungen und Fristen (lokal gespeichert, nichts geht ins Internet). */
export function ReminderPanel({ refreshKey }: { refreshKey: number }) {
  const [list, setList] = useState<Reminder[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => window.jarvis.reminders().then((l) => alive && setList(l));
    load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [refreshKey]);
  if (!list.length) return null;
  const now = Date.now();
  return (
    <div className="panel weather">
      <div className="panel-title">◈ ERINNERUNGEN · FRISTEN</div>
      {list.slice(0, 5).map((r) => (
        <div key={r.id} className={'rem-line' + (r.due < now ? ' late' : '')} title={r.text}>
          <span>{reminderIcon(r)}</span>
          <span className="rem-text">
            <b>{remWhen(r.due)}</b> – {r.text}
            {r.repeat && <i className="rem-rep"> · {repeatText(r.repeat)}</i>}
          </span>
          <button className="link" title={r.repeat ? 'Für diesmal erledigt' : 'Erledigt'} onClick={() => window.jarvis.reminderDone(r.id).then(setList)}>
            ✓
          </button>
          <button className="link" title={r.repeat ? 'Wiederholung beenden (löschen)' : 'Löschen'} onClick={() => window.jarvis.reminderRemove(r.id).then(setList)}>
            ✕
          </button>
        </div>
      ))}
      {list.length > 5 && <div className="weather-sub">… und {list.length - 5} weitere</div>}
    </div>
  );
}

/** Suchergebnisse (Dokumente per Sprache) – Öffnen, im Ordner zeigen, von Jarvis erklären lassen */
export function DocResultsPanel({ onExplain }: { onExplain: (id: string) => void }) {
  const [res, setRes] = useState<{ query: string; hits: DocHit[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => window.jarvis.onDocResults((r) => (setRes(r), setErr(null))), []);
  if (!res) return null;
  const icon = (e: string) => (e === '.pdf' ? '📕' : /\.(jpe?g|png|heic|webp)$/.test(e) ? '🖼' : /\.(xlsx?|ods|csv)$/.test(e) ? '📊' : '📄');
  return (
    <div className="panel weather">
      <div className="panel-title">
        ◈ SUCHERGEBNISSE
        <span className="spacer" />
        <button className="link" title="Schließen" onClick={() => setRes(null)}>
          ✕
        </button>
      </div>
      {!res.hits.length && <div className="weather-sub">Nichts gefunden zu „{res.query}“.</div>}
      {res.hits.slice(0, 6).map((h) => (
        <div key={h.id} className="dl-item">
          <div className="rem-text">
            {icon(h.ext)} <b>{h.name}</b>
          </div>
          <div className="weather-sub">
            {h.folder} · {new Date(h.modified).toLocaleDateString('de-DE')}
          </div>
          <div className="row">
            <button className="btn small primary" onClick={() => window.jarvis.docOpen(h.id).then((r) => !r.ok && setErr(r.error ?? 'Fehler'))}>
              Öffnen
            </button>
            <button className="btn small" onClick={() => window.jarvis.docReveal(h.id)}>
              Ordner
            </button>
            {/\.(pdf|jpe?g|png|webp|txt)$/.test(h.ext) && (
              <button className="btn small" title="Jarvis liest die Datei und erklärt sie einfach (Briefe-Hilfe)" onClick={() => onExplain(h.id)}>
                Erklären
              </button>
            )}
          </div>
        </div>
      ))}
      {err && <div className="weather-sub warn-text">{err}</div>}
    </div>
  );
}

/** Pakete: Liste, „Verfolgen“ öffnet die offizielle Seite des Paketdienstes, ✓ angekommen, Nummer eintippen */
export function ParcelPanel({ refreshKey }: { refreshKey: number }) {
  const [list, setList] = useState<Parcel[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    window.jarvis.parcels().then(setList);
    return window.jarvis.onDeadlinesFound(() => window.jarvis.parcels().then(setList));
  }, [refreshKey]);
  const add = async () => {
    if (!text.trim()) return;
    const r = await window.jarvis.parcelAdd(text.trim());
    if (r.ok) {
      setList(r.value ?? []);
      setText('');
      setErr(null);
    } else setErr(r.error ?? 'Fehlgeschlagen.');
  };
  return (
    <div className="panel weather">
      <div className="panel-title">◈ PAKETE {list.length ? `(${list.length})` : ''}</div>
      {!list.length && <div className="weather-sub">Keine Sendung. Nummer eintippen oder sagen: „Verfolge Paket …“</div>}
      {list.slice(0, 5).map((p) => (
        <div key={p.id} className="rem-line" title={p.label}>
          <span>📦</span>
          <span className="rem-text">
            <b>{CARRIER_LABEL[p.carrier]}</b> {p.label || p.number}
          </span>
          <button className="link" title="Sendungsverfolgung öffnen" onClick={() => window.jarvis.parcelOpen(p.id)}>
            Verfolgen
          </button>
          <button className="link" title="Angekommen" onClick={() => window.jarvis.parcelDone(p.id).then(setList)}>
            ✓
          </button>
          <button className="link" title="Löschen" onClick={() => window.jarvis.parcelRemove(p.id).then(setList)}>
            ✕
          </button>
        </div>
      ))}
      <div className="list-add">
        <input className="input" value={text} placeholder="Sendungsnummer …" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
      </div>
      {err && <div className="weather-sub warn-text">{err}</div>}
    </div>
  );
}

/** Wort des Tages (offline, wechselt um Mitternacht) */
export function WordPanel() {
  const [day, setDay] = useState(() => new Date().toDateString());
  useEffect(() => {
    const t = setInterval(() => setDay(new Date().toDateString()), 60_000);
    return () => clearInterval(t);
  }, []);
  const w = wordOfDay(new Date(day));
  return (
    <div className="panel weather">
      <div className="panel-title">◈ WORT DES TAGES</div>
      <div className="word-main">
        {w.wort} <span className="weather-sub">· {w.art}</span>
      </div>
      <div className="weather-sub">{w.bedeutung}</div>
      <div className="word-example">„{w.beispiel}“</div>
    </div>
  );
}

/** Fristen aus E-Mails: Vorschläge zum Speichern oder Ignorieren (nur sichtbar, wenn es welche gibt) */
export function DeadlinePanel({ refreshKey, onSaved }: { refreshKey: number; onSaved: () => void }) {
  const [list, setList] = useState<DeadlineSuggestion[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    window.jarvis.deadlines().then(setList);
    return window.jarvis.onDeadlinesFound(() => window.jarvis.deadlines().then(setList));
  }, [refreshKey]);
  if (!list.length && !msg) return null;
  const KIND: Record<DeadlineSuggestion['kind'], string> = {
    kündigung: 'Kündigung',
    vertragsende: 'Vertragsende',
    zahlung: 'Zahlung',
    widerspruch: 'Widerspruch',
    probeabo: 'Probeabo endet',
    frist: 'Frist'
  };
  return (
    <div className="panel weather">
      <div className="panel-title">◈ FRISTEN AUS MAILS</div>
      {msg && <div className="weather-sub">{msg}</div>}
      {list.slice(0, 4).map((f) => (
        <div key={f.id} className="dl-item" title={f.sentence}>
          <div className="rem-text">
            <b>{new Date(f.due).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })}</b> · {KIND[f.kind]} – {f.from}
          </div>
          <div className="weather-sub dl-sentence">„{f.sentence}“</div>
          <div className="row">
            <button
              className="btn small primary"
              onClick={async () => {
                const r = await window.jarvis.deadlineSave(f.id);
                setMsg(r.ok ? '✔ ' + r.value : r.error ?? 'Fehlgeschlagen.');
                setList(await window.jarvis.deadlines());
                onSaved();
              }}
            >
              Als Frist speichern
            </button>
            <button className="btn small ghost" onClick={() => window.jarvis.deadlineIgnore(f.id).then(setList)}>
              Ignorieren
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

type NewsData = Awaited<ReturnType<typeof window.jarvis.news>>;

/** Schlagzeilen von tagesschau.de (alle 20 min, offline zuletzt geladener Stand). Klick öffnet die Meldung im Browser. */
export function NewsPanel() {
  const [n, setN] = useState<NewsData | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => window.jarvis.news().then((x) => alive && setN(x)).catch(() => undefined);
    load();
    const t = setInterval(load, 20 * 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  if (!n) return null;
  return (
    <div className="panel weather">
      <div className="panel-title">
        ◈ NACHRICHTEN
        <span className="spacer" />
        <span className="weather-sub">{n.stale && n.items.length ? '⚠ offline' : 'tagesschau.de'}</span>
      </div>
      {!n.items.length && <div className="weather-sub">{n.error ?? 'Keine Meldungen.'}</div>}
      {n.items.slice(0, 4).map((h) => (
        <div key={h.link} className="mail-line news-line" title={h.summary} onClick={() => window.jarvis.openNews(h.link)}>
          {h.title}
        </div>
      ))}
    </div>
  );
}

/** Aufgaben- und Einkaufsliste (lokal). Per Sprache: „Setz Milch auf die Einkaufsliste“. */
export function ListPanel({ refreshKey }: { refreshKey: number }) {
  const [items, setItems] = useState<ListItem[]>([]);
  const [tab, setTab] = useState<ListName>('einkauf');
  const [text, setText] = useState('');
  useEffect(() => {
    window.jarvis.lists().then(setItems);
  }, [refreshKey]);
  const shown = items.filter((i) => i.list === tab).sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt - b.createdAt);
  const openCount = (l: ListName) => items.filter((i) => i.list === l && !i.done).length;
  const add = () => {
    if (!text.trim()) return;
    window.jarvis.listAdd(tab, text.trim()).then(setItems);
    setText('');
  };
  return (
    <div className="panel weather">
      <div className="panel-title">
        ◈ LISTEN
        <span className="spacer" />
        {(['einkauf', 'aufgaben'] as ListName[]).map((l) => (
          <button key={l} className={'list-tab' + (tab === l ? ' active' : '')} onClick={() => setTab(l)}>
            {l === 'einkauf' ? '🛒 Einkauf' : '✅ Aufgaben'} {openCount(l) ? `(${openCount(l)})` : ''}
          </button>
        ))}
      </div>
      {shown.length === 0 && <div className="weather-sub">Leer. Sag z. B. „Setz Milch auf die {tab === 'einkauf' ? 'Einkaufsliste' : 'Aufgabenliste'}“.</div>}
      {shown.slice(0, 8).map((i) => (
        <div key={i.id} className={'rem-line list-line' + (i.done ? ' done' : '')}>
          <input type="checkbox" checked={i.done} onChange={(e) => window.jarvis.listToggle(i.id, e.target.checked).then(setItems)} />
          <span className="rem-text">{i.text}</span>
          <button className="link" title="Löschen" onClick={() => window.jarvis.listRemove(i.id).then(setItems)}>
            ✕
          </button>
        </div>
      ))}
      {shown.length > 8 && <div className="weather-sub">… und {shown.length - 8} weitere</div>}
      <div className="list-add">
        <input
          className="input"
          value={text}
          placeholder={tab === 'einkauf' ? 'Hinzufügen …' : 'Neue Aufgabe …'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        {shown.some((i) => i.done) && (
          <button className="link" title="Abgehakte entfernen" onClick={() => window.jarvis.listClearDone(tab).then(setItems)}>
            🧹
          </button>
        )}
      </div>
    </div>
  );
}

/** Posteingang: ungelesene Mails (nur sichtbar, wenn ein Google-Konto verbunden ist). */
export function MailPanel({ refreshKey }: { refreshKey: number }) {
  const [info, setInfo] = useState<MailInfo | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => window.jarvis.mail().then((i) => alive && setInfo(i));
    load();
    const t = setInterval(load, 5 * 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [refreshKey]);
  if (!info?.connected) return null;
  const unread = info.items.filter((m) => m.unread).slice(0, 3);
  return (
    <div className="panel weather">
      <div className="panel-title">◈ POSTEINGANG · {info.unread} UNGELESEN</div>
      {info.error && !info.items.length ? (
        <div className="weather-sub">{info.error}</div>
      ) : unread.length === 0 ? (
        <div className="weather-sub">Keine neuen Mails.</div>
      ) : (
        unread.map((m) => (
          <div key={m.id} className="mail-line" title={m.snippet}>
            <b>{m.from}</b> – {m.subject}
          </div>
        ))
      )}
    </div>
  );
}

/** Termine heute und morgen aus dem Google Kalender (nur lesen). */
export function CalendarPanel({ onConnect, refreshKey }: { onConnect: () => void; refreshKey: number }) {
  const [info, setInfo] = useState<CalendarInfo | null>(null);
  useEffect(() => {
    let alive = true;
    const load = (force = false) => window.jarvis.calendar(force).then((i) => alive && setInfo(i));
    load();
    const t = setInterval(() => load(), 10 * 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [refreshKey]);
  if (!info) return null;
  const now = Date.now();
  const endTomorrow = (() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime() + 2 * 86400000;
  })();
  const soon = info.events.filter((e) => e.end > now && e.start < endTomorrow).slice(0, 5);
  const day = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? 'Heute' : 'Morgen');
  const time = (e: CalEvent) =>
    e.allDay ? 'ganztägig' : new Date(e.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="panel weather">
      <div className="panel-title">◈ TERMINE</div>
      {!info.connected ? (
        <div className="weather-sub">
          Kein Kalender verbunden.{' '}
          <button className="link" onClick={onConnect}>
            Google Kalender verbinden
          </button>
        </div>
      ) : info.error ? (
        <div className="weather-sub">{info.error}</div>
      ) : soon.length === 0 ? (
        <div className="weather-sub">Heute und morgen keine Termine.</div>
      ) : (
        <div className="weather-days" style={{ gridTemplateColumns: 'auto auto 1fr' }}>
          {soon.map((e, i) => (
            <Fragment key={i}>
              <span className="wd">{day(e.start)}</span>
              <span className="wt" style={{ textAlign: 'left' }}>{time(e)}</span>
              <span title={e.location ?? ''} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {e.title}
              </span>
            </Fragment>
          ))}
        </div>
      )}
      {info.connected && info.stale && <div className="weather-foot stale">⚠ offline – zuletzt geladene Termine</div>}
    </div>
  );
}

/** Wetter für den Wohnort (Open-Meteo). Aktualisiert sich alle 15 Minuten; offline werden die letzten Daten gezeigt. */
export function WeatherPanel({ settings, onSetPlace }: { settings: Settings; onSetPlace: () => void }) {
  const [w, setW] = useState<WeatherReport | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const placeKey = settings.weatherPlace ? `${settings.weatherPlace.latitude},${settings.weatherPlace.longitude}` : '';

  useEffect(() => {
    if (!placeKey) {
      setW(null);
      return;
    }
    let alive = true;
    const load = (force = false) =>
      window.jarvis.weather(force).then((r) => {
        if (!alive) return;
        if (r.ok) {
          setW(r.value ?? null);
          setErr(null);
        } else setErr(r.error ?? 'Wetter nicht abrufbar.');
      });
    load();
    const t = setInterval(() => load(), 15 * 60_000);
    window.addEventListener('online', () => load(true));
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [placeKey]);

  return (
    <div className="panel weather">
      <div className="panel-title">◈ WETTER{w ? ` · ${w.place.name.toUpperCase()}` : ''}</div>
      {!settings.weatherPlace ? (
        <div className="weather-sub">
          Noch kein Wohnort festgelegt.{' '}
          <button className="link" onClick={onSetPlace}>
            Wohnort festlegen
          </button>
        </div>
      ) : !w ? (
        <div className="weather-sub">{err ?? 'Lade Wetter …'}</div>
      ) : (
        <>
          <div className="weather-now">
            <span className="weather-icon">{w.current.icon}</span>
            <span className="weather-temp">{w.current.temp}°</span>
            <span>
              <div className="weather-text">{w.current.text}</div>
              <div className="weather-sub">
                gefühlt {w.current.feelsLike}° · Wind {w.current.wind} km/h
              </div>
            </span>
          </div>
          <div className="weather-hours">
            {w.hours.slice(1, 7).map((h) => (
              <span key={h.time} title={`${h.text}${h.precip != null ? `, Regen ${h.precip} %` : ''}`}>
                {h.time.slice(0, 2)}h<b>{h.icon}</b>
                {h.temp}°
              </span>
            ))}
          </div>
          <div className="weather-days">
            {w.days.slice(0, 3).map((d, i) => (
              <Fragment key={d.date}>
                <span className="wd">{i === 0 ? 'Heute' : i === 1 ? 'Morgen' : d.weekday}</span>
                <span>{d.icon}</span>
                <span className="wt" title={d.precip != null ? `Regen ${d.precip} %` : ''}>
                  {d.min}° / {d.max}°
                </span>
              </Fragment>
            ))}
          </div>
          <div className={'weather-foot' + (w.stale ? ' stale' : '')}>
            {w.stale ? '⚠ offline – ' : ''}Stand {new Date(w.fetchedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} · Daten: Open-Meteo (CC BY 4.0)
          </div>
        </>
      )}
    </div>
  );
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function Clock() {
  const now = useClock();
  return (
    <div className="clock">
      <div className="clock-time">{now.toLocaleTimeString('de-DE')}</div>
      <div className="clock-date">{now.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}</div>
    </div>
  );
}

function Bar({ label, value, text }: { label: string; value: number; text: string }) {
  return (
    <div className="bar">
      <div className="bar-label">
        <span>{label}</span>
        <span>{text}</span>
      </div>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
      </div>
    </div>
  );
}

const gb = (b: number) => (b / 1024 ** 3).toFixed(1);

function ollamaText(o: AiStatus['ollama'] | undefined): [string, string] {
  if (!o) return ['–', ''];
  if (!o.reachable) return ['OLLAMA AUS', 'err'];
  if (!o.installed) return ['NICHT INSTALLIERT', 'err'];
  if (o.loaded) return ['IM RAM', 'ok'];
  return ['BEREIT', 'ok'];
}

export function SystemPanel({ settings, ai, keyOk }: { settings: Settings; ai: AiStatus | null; keyOk: boolean }) {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [netUp, setOnline] = useState(navigator.onLine);
  // Echte Internetprüfung aus dem Hauptprozess hat Vorrang vor der Windows-Netzwerkmeldung
  const online = ai ? ai.online : netUp;
  const [olText, olClass] = ollamaText(ai?.ollama);
  const others = ai?.ollama.loadedModels.length ?? 0;
  const [history, setHistory] = useState<number[]>([]);

  useEffect(() => {
    const tick = () =>
      window.jarvis.systemInfo().then((i) => {
        setInfo(i);
        setHistory((h) => [...h.slice(-39), i.cpuLoad]);
      });
    tick();
    const t = setInterval(tick, 2000);
    const on = () => setOnline(true),
      off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const memUsed = info ? (info.memTotal - info.memFree) / info.memTotal : 0;
  const up = info ? `${Math.floor(info.uptime / 3600)} h ${Math.floor((info.uptime % 3600) / 60)} min` : '–';

  return (
    <div className="panel side-panel">
      <div className="panel-title">◈ SYSTEMSTATUS</div>
      <Bar label="CPU" value={info?.cpuLoad ?? 0} text={info ? `${Math.round(info.cpuLoad * 100)} %` : '–'} />
      <svg className="spark" viewBox="0 0 160 36" preserveAspectRatio="none">
        <polyline points={history.map((v, i) => `${(i / 39) * 160},${34 - v * 32}`).join(' ')} />
      </svg>
      <Bar label="Arbeitsspeicher" value={memUsed} text={info ? `${gb(info.memTotal - info.memFree)} / ${gb(info.memTotal)} GB` : '–'} />
      <dl className="kv">
        <dt>Prozessor</dt>
        <dd title={info?.cpuModel}>{info ? `${info.cpuCount} Kerne` : '–'}</dd>
        <dt>Architektur</dt>
        <dd>{info ? `${info.platform} / ${info.arch}` : '–'}</dd>
        <dt>Laufzeit</dt>
        <dd>{up}</dd>
        <dt>Netzwerk</dt>
        <dd className={online ? 'ok' : 'err'}>{online ? 'ONLINE' : 'OFFLINE'}</dd>
        <dt>Tresor</dt>
        <dd className={info?.encryptionAvailable ? 'ok' : 'err'}>{info?.encryptionAvailable ? (info.platform === 'win32' ? 'DPAPI AKTIV' : 'AKTIV') : 'NICHT VERFÜGBAR'}</dd>
      </dl>
      <div className="panel-title" style={{ marginTop: 14 }}>
        ◈ KI-KERN
      </div>
      <dl className="kv">
        <dt>Modus</dt>
        <dd>{AI_MODE_LABELS[settings.aiMode]}</dd>
        <dt>Aktiv</dt>
        <dd className={ai?.active ? 'ok' : 'err'} title={ai?.message}>
          {ai?.active ? BRAIN_LABELS[ai.active] : ai ? 'KEINS' : '–'}
        </dd>
      </dl>
      <div className="kv-head">Online-Gehirn</div>
      <dl className="kv">
        <dt>Anbieter</dt>
        <dd>{PROVIDER_LABELS[settings.provider]}</dd>
        <dt>Modell</dt>
        <dd title={settings.models[settings.provider]}>{settings.models[settings.provider]}</dd>
        <dt>Schlüssel</dt>
        <dd className={keyOk ? 'ok' : 'err'}>{keyOk ? 'BEREIT' : 'FEHLT'}</dd>
      </dl>
      <div className="kv-head">Offline-Gehirn</div>
      <dl className="kv">
        <dt>Modell</dt>
        <dd title={settings.ollamaModel}>{settings.ollamaModel}</dd>
        <dt>Status</dt>
        <dd className={olClass}>{olText}</dd>
        <dt>Im RAM</dt>
        <dd className={others > 1 ? 'err' : ''} title={ai?.ollama.loadedModels.join(', ')}>
          {others === 0 ? 'kein Modell' : `${others} Modell${others > 1 ? 'e' : ''}`}
        </dd>
      </dl>
      <dl className="kv" style={{ marginTop: 8 }}>
        <dt>Version</dt>
        <dd>v{info?.appVersion ?? '–'}</dd>
      </dl>
    </div>
  );
}
