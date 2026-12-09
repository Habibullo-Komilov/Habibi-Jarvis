// 0.79 (Lernmodus E): Erste-Hilfe-Karten. Jede Karte bleibt ENTWURF, bis der Inhaber sie mit seiner Praxisanleitung
// geprüft hat und per Klick freigibt (Name der Praxisanleitung + zweiter Klick). Freigabe zurücknehmen geht jederzeit.
import { useEffect, useState } from 'react';
import { approvalLabel, approvedCount, FIRST_AID_CARDS, FIRST_AID_DRAFT, FIRST_AID_GUIDE_HINT, guideById, guidesByGroup, searchGuides, type FirstAidApproval } from '../../shared/firstAid';
import { linksFor, LINKS_CHECKED } from '../../shared/learnLinks';

interface Props {
  onClose: () => void;
  say: (text: string) => void;
}

export function FirstAidPanel({ onClose, say }: Props) {
  const [ap, setAp] = useState<Record<string, FirstAidApproval>>({});
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [by, setBy] = useState('');
  const [arm, setArm] = useState(false);
  // 0.99: Lern-Modus – Anleitungen auch außerhalb des Notfalls lesen
  const [tab, setTab] = useState<'karten' | 'anleitungen'>('karten');
  const [guideId, setGuideId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const guide = guideId ? guideById(guideId) : null;

  useEffect(() => {
    void window.jarvis.firstAidList().then(setAp);
  }, []);

  const card = FIRST_AID_CARDS[idx];
  const ok = ap[card.id];
  const go = (d: number) => {
    setIdx((idx + d + FIRST_AID_CARDS.length) % FIRST_AID_CARDS.length);
    setFlipped(false);
    setArm(false);
  };
  async function approve() {
    if (by.trim().length < 2) return;
    if (!arm) return setArm(true);
    setArm(false);
    setAp(await window.jarvis.firstAidApprove(card.id, by.trim()));
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Erste-Hilfe-Karten">
      <div className="modal transfer-panel firstaid-panel">
        <div className="modal-head">
          <strong>🩹 Erste-Hilfe-Karten</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          <div className="learn-actions" role="tablist" aria-label="Erste Hilfe Bereich">
            <button className={`btn${tab === 'karten' ? ' primary' : ''}`} type="button" onClick={() => setTab('karten')}>
              🃏 Lern-Karten
            </button>
            <button className={`btn${tab === 'anleitungen' ? ' primary' : ''}`} type="button" onClick={() => setTab('anleitungen')}>
              📖 Anleitungen (Lern-Modus)
            </button>
          </div>
          {tab === 'anleitungen' && !guide && (
            <>
              <p className="hint">Alle Anleitungen zum ruhigen Nachlesen – mit Anzeichen, Schritten, Anruf-Ziel und Beobachtung. {FIRST_AID_GUIDE_HINT}</p>
              <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Suchen, z. B. Diabetes, Sturz, Fieber …" aria-label="Anleitung suchen" />
              {search.trim() ? (
                searchGuides(search).map((g) => (
                  <button key={g.id} type="button" className="btn" style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 6 }} onClick={() => setGuideId(g.id)}>
                    {g.icon} {g.title} <span className="muted">({g.group})</span>
                  </button>
                ))
              ) : (
                guidesByGroup().map(({ group, guides }) => (
                  <div key={group}>
                    <h4 style={{ margin: '12px 0 4px' }}>{group}</h4>
                    {guides.map((g) => (
                      <button key={g.id} type="button" className="btn" style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 6 }} onClick={() => setGuideId(g.id)}>
                        {g.icon} {g.title}
                      </button>
                    ))}
                  </div>
                ))
              )}
            </>
          )}
          {tab === 'anleitungen' && guide && (
            <>
              <h3>
                {guide.icon} {guide.title}
              </h3>
              <p className="firstaid-status draft">{guide.warnFirst}</p>
              <h4>Anzeichen erkennen</h4>
              {guide.signs.map((s, i) => (
                <p key={i}>• {s}</p>
              ))}
              <h4>Schritt für Schritt</h4>
              {guide.steps.map((s, i) => (
                <div key={i} style={{ marginBottom: 8 }}>
                  <b>
                    {i + 1}. {s.title}
                  </b>
                  <p>{s.text}</p>
                  <button className="btn small" type="button" onClick={() => say(s.voice)}>
                    🔊 Schritt vorlesen
                  </button>
                </div>
              ))}
              <h4>Wen anrufen</h4>
              <p>{guide.call}</p>
              <h4>Was beobachten</h4>
              {guide.observe.map((s, i) => (
                <p key={i}>• {s}</p>
              ))}
              {guide.danger && <p className="hint warn">⚠ {guide.danger}</p>}
              <p className="hint">{FIRST_AID_GUIDE_HINT}</p>
              <div className="learn-actions">
                <button className="btn" type="button" onClick={() => setGuideId(null)}>
                  ◀ Alle Anleitungen
                </button>
                <button className="btn primary" type="button" onClick={() => say(`${guide.title}. ${guide.steps.map((s) => s.voice).join(' ')}`)}>
                  🔊 Ganze Anleitung vorlesen
                </button>
              </div>
            </>
          )}
          {tab === 'karten' && (
            <>
          <p className="firstaid-count muted">
            Karte {idx + 1} von {FIRST_AID_CARDS.length} · freigegeben: {approvedCount(ap)} von {FIRST_AID_CARDS.length}
          </p>
          <div className={`firstaid-status ${ok ? 'ok' : 'draft'}`}>{ok ? `✔ ${approvalLabel(ok)}` : FIRST_AID_DRAFT}</div>
          <button type="button" className={`firstaid-card ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped(!flipped)} aria-label="Karte umdrehen">
            <span className="firstaid-side">{flipped ? 'Antwort' : 'Frage'}</span>
            <span className="firstaid-text">{flipped ? card.back : card.front}</span>
            {!flipped && <small className="muted">Klick zum Umdrehen</small>}
          </button>
          <div className="learn-actions">
            <button className="btn" type="button" onClick={() => go(-1)}>
              ◀ Zurück
            </button>
            <button className="btn" type="button" onClick={() => say(flipped ? card.back : card.front)}>
              🔊 Vorlesen
            </button>
            <button className="btn primary" type="button" onClick={() => go(1)}>
              Weiter ▶
            </button>
          </div>
          <div className="firstaid-approve">
            {ok ? (
              <button className="btn small" type="button" onClick={async () => setAp(await window.jarvis.firstAidRevoke(card.id))}>
                Freigabe zurücknehmen
              </button>
            ) : (
              <>
                <input value={by} maxLength={60} onChange={(e) => (setBy(e.target.value), setArm(false))} placeholder="Name der Praxisanleitung" aria-label="Name der Praxisanleitung" />
                <button className="btn small" type="button" disabled={by.trim().length < 2} onClick={() => void approve()}>
                  {arm ? 'Wirklich freigeben?' : 'Mit Praxisanleitung geprüft'}
                </button>
              </>
            )}
          </div>
          <p className="hint">
            Freigeben erst, wenn du die Karte zusammen mit deiner Praxisanleitung oder im Erste-Hilfe-Kurs geprüft hast. Ändere ich später den Text einer Karte, ist sie automatisch wieder Entwurf.
            <br />
            Zum Nachlesen (geprüfte Seiten, Stand {LINKS_CHECKED}):{' '}
            {linksFor('Erste Hilfe').map((l, i) => (
              <span key={l.url}>
                {i > 0 && ' · '}
                <button className="link" type="button" onClick={() => void window.jarvis.safeOpen(l.url)}>
                  {l.title}
                </button>
              </span>
            ))}
          </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
