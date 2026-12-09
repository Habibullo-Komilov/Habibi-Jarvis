// 1.2.0 (Phase 7): Pflege-Agenten-Karte (Planung/Lernen – keine echten Patientendaten)
// plus Morgen-Seite aus Alexs eigenen Daten (Kalender, Erinnerungen, Lernziel, Gebetszeit).
import { useEffect, useState } from 'react';
import { CARE_AGENT_CARDS, CARE_PRIVACY_NOTE, careCardById } from '../../shared/careAgents';
import { buildMorningPage, type MorningInput, type MorningPage } from '../../shared/morningPage';
import { formatCountdown, nextPrayer } from '../../shared/prayerTimes';

interface Props {
  onClose: () => void;
  say: (t: string) => void;
  initialTab?: 'agents' | 'morning';
}

export function CareAgentsPanel({ onClose, say, initialTab = 'agents' }: Props) {
  const [tab, setTab] = useState<'agents' | 'morning'>(initialTab);
  const [openId, setOpenId] = useState<string | null>(null);
  const [morning, setMorning] = useState<MorningPage | null>(null);
  const [morningMsg, setMorningMsg] = useState('');

  useEffect(() => {
    if (tab !== 'morning' || morning) return;
    void (async () => {
      setMorningMsg('Morgen-Seite wird aus deinen Daten gebaut …');
      try {
        const [cal, rems, s] = await Promise.all([
          window.jarvis.calendar(false).catch(() => null),
          window.jarvis.reminders().catch(() => []),
          window.jarvis.getSettings()
        ]);
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const endOfDay = startOfDay + 86400000;
        const appointments = (cal?.events ?? [])
          .filter((e) => e.start >= startOfDay && e.start < endOfDay)
          .sort((a, b) => a.start - b.start)
          .map((e) => ({
            time: e.allDay ? 'ganztägig' : new Date(e.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
            title: e.title
          }));
        const tasks = (rems ?? [])
          .filter((r) => r.due < endOfDay)
          .map((r) => ({ title: r.text, done: r.done }));
        const np = nextPrayer(now, {
          lat: s.prayerLat,
          lng: s.prayerLng,
          method: s.prayerMethod,
          asr: s.prayerAsr,
          reminderEnabled: s.prayerReminder,
          reminderMinutesBefore: s.prayerReminderMinutes,
          soundEnabled: s.prayerSound
        });
        const input: MorningInput = {
          dateLabel: now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
          appointments,
          tasks,
          nextPrayer: np
            ? { name: np.prayer.label, time: `${np.prayer.time.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr (${formatCountdown(np.inMinutes)})` }
            : undefined,
          name: s.userName || 'Alex'
        };
        setMorning(buildMorningPage(input));
        setMorningMsg('');
      } catch (e) {
        setMorningMsg(e instanceof Error ? e.message : 'Morgen-Daten konnten nicht geladen werden.');
      }
    })();
  }, [tab, morning]);

  const open = openId ? careCardById(openId) : undefined;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Pflege-Agenten" style={{ maxWidth: 780, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          🏥 PFLEGE-AGENTEN <span className="hint">Welche KI-Helfer braucht ein Pflegedienst? Planung zum Lernen</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>
        <div className="tabs" role="tablist">
          <button className={'tab' + (tab === 'agents' ? ' active' : '')} onClick={() => setTab('agents')}>
            🤖 Agenten-Karte
          </button>
          <button className={'tab' + (tab === 'morning' ? ' active' : '')} onClick={() => setTab('morning')}>
            🌅 Morgen-Seite
          </button>
        </div>

        {tab === 'agents' && (
          <>
            <div className="hint" style={{ margin: '8px 0' }}>
              {CARE_PRIVACY_NOTE}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {CARE_AGENT_CARDS.map((c) => (
                <button key={c.id} className="card" style={{ padding: 12, textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpenId(c.id)}>
                  <div style={{ fontSize: 22 }}>{c.icon}</div>
                  <strong>{c.title}</strong>
                  <div className="hint">{c.task}</div>
                </button>
              ))}
            </div>
            {open && (
              <div className="card" style={{ padding: 14, marginTop: 12 }}>
                <div style={{ fontSize: 20 }}>
                  {open.icon} <strong>{open.title}</strong>
                </div>
                <p>{open.task}</p>
                <strong>So würde er arbeiten:</strong>
                <ol>
                  {open.workflow.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ol>
                <p>
                  <strong>Nutzen:</strong> {open.benefit}
                </p>
                <p className="hint">⚠️ {open.caution}</p>
                <div className="row">
                  <button className="btn small" onClick={() => say(`${open.title}. ${open.task} Nutzen: ${open.benefit}`)}>
                    🔊 Vorlesen
                  </button>
                  <button className="btn small" onClick={() => setOpenId(null)}>
                    Schließen
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'morning' && (
          <div className="card" style={{ padding: 14 }}>
            {morningMsg && <div className="hint">{morningMsg}</div>}
            {morning && (
              <>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{morning.greeting}</div>
                {morning.lines.map((l, i) => (
                  <div key={i} style={{ marginTop: 6 }}>
                    {l}
                  </div>
                ))}
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="btn primary" onClick={() => say(morning.speakText)}>
                    🔊 Morgen-Seite vorlesen
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      setMorning(null);
                      setMorningMsg('');
                    }}
                  >
                    Neu laden
                  </button>
                </div>
                <div className="hint" style={{ marginTop: 8 }}>
                  Gebaut nur aus deinen eigenen Daten (Kalender, Erinnerungen) – lokal auf deinem Laptop.
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
