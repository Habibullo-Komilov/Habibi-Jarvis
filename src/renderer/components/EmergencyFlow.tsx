// 0.95 (Phase 3A): Notfall-Ansicht – große Schrift, große Knöpfe, ruhige Schritt-für-Schritt-Führung.
// Baut auf der reinen Logik in shared/emergency.ts auf; der Taktgeber bleibt CprOverlay,
// die Erste-Hilfe-Karten bleiben FirstAidPanel, die Kontakte EmergencyContacts.
// Jarvis ersetzt NIE den Notruf: Die 112 ruft immer ein Mensch an. Im Testmodus ruft nichts an.
import { useEffect, useState } from 'react';
import {
  buildTrustedMessage,
  EMERGENCY_LEITSTELLE_HINT,
  EMERGENCY_TEXTS,
  emergencyLocationLine,
  type EmergencyAnswers,
  type EmergencyState
} from '../../shared/emergency';
import { EMERGENCY_STEP_ORDER, emergencyProgress } from '../../shared/uiControls';
import { FIRST_AID_GUIDE_HINT, guideById, guideIntroVoice, guidesByGroup, searchGuides, type FirstAidGuide } from '../../shared/firstAid';
import { AvatarFigure } from './AvatarFigure';
import { gestureForStep, type AvatarFigureId } from '../../shared/avatar';

interface Props {
  state: EmergencyState;
  userName: string;
  address: string;
  place: string;
  trustedName: string;
  trustedPhone: string;
  /** Handy-Brücke läuft und ein Handy ist gekoppelt */
  phoneReady: boolean;
  onAnswer: (patch: EmergencyAnswers) => void;
  /** Anruf öffnen (nur echter Klick); gibt die ehrliche Rückmeldung zurück */
  onDial: (number: string) => Promise<string>;
  onStartCpr: () => void;
  onFirstAid: () => void;
  onEnd: () => void;
  /** 0.99: Sprachführung der Anleitungs-Schritte (Koordinator verdrahtet speakEmergency) */
  say?: (text: string) => void;
  /** 0.99: Live-Avatar-Figur zeigt die Schritte mit Gesten ('aus' = keine Figur) */
  avatarFigure?: AvatarFigureId;
}

export function EmergencyFlow({ state, userName, address, place, trustedName, trustedPhone, phoneReady, onAnswer, onDial, onStartCpr, onFirstAid, onEnd, say, avatarFigure = 'aus' }: Props) {
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [showGuides, setShowGuides] = useState(false);
  const [guideId, setGuideId] = useState<string | null>(null);
  const [guideStep, setGuideStep] = useState(0);
  const [search, setSearch] = useState('');
  const guide: FirstAidGuide | null = guideId ? guideById(guideId) : null;
  // 0.99: Sprachführung – jeder Anleitungs-Schritt wird vorgelesen
  useEffect(() => {
    if (!guide || !say) return;
    if (guideStep === 0) say(guideIntroVoice(guide) + ' Anzeichen: ' + guide.signs.join('. ') + '.');
    else if (guideStep <= guide.steps.length) say(guide.steps[guideStep - 1].voice);
    else say(`Wen anrufen: ${guide.call} Beobachte: ${guide.observe.join('. ')}.`);
  }, [guide, guideStep, say]);
  if (!state.active) return null;
  const step = EMERGENCY_TEXTS[state.step];
  const test = state.testMode;
  const location = emergencyLocationLine(address, place);
  const trustedText = buildTrustedMessage({ userName, address, place, answers: state.answers, testMode: test });
  const progress = emergencyProgress(state.step);
  const real = (e: React.MouseEvent) => e.nativeEvent.isTrusted && e.detail > 0;

  const dial = async (num: string, after?: () => void) => {
    if (test) {
      setMsg('Testmodus: Es wurde nichts angerufen. Im echten Notfall würde jetzt der Anruf geöffnet.');
      after?.();
      return;
    }
    setMsg(await onDial(num));
    after?.();
  };

  return (
    <div className="emergency-back" role="alertdialog" aria-modal="true" aria-label="Notfall-Hilfe">
      <div className="emergency-box">
        <div className="emergency-head">
          <span className="emergency-head-cross" aria-hidden="true">✚</span> Notfall-Hilfe
          {test && <span className="emergency-test-badge">TEST</span>}
        </div>
        <div className="emergency-progress" role="status" aria-label={progress.label}>
          <span className="emergency-progress-label">{progress.label}</span>
          <span className="emergency-progress-dots" aria-hidden="true">
            {EMERGENCY_STEP_ORDER.map((id, i) => (
              <i key={id} className={i < progress.index ? 'done' : ''} />
            ))}
          </span>
        </div>
        {test && <div className="emergency-test">TESTMODUS – es wird nichts angerufen und nichts gesendet. „Alles gut“ beendet den Test.</div>}

        {/* 0.99: Anleitungs-Auswahl „Was ist passiert?“ (Suche + Gruppen, große Knöpfe) */}
        {showGuides && !guide && (
          <>
            <div className="emergency-step">Was ist passiert?</div>
            <p className="emergency-spoken">Wähle die passende Anleitung. Bei Lebensgefahr gilt immer: zuerst 112 anrufen.</p>
            <input
              className="input"
              style={{ width: '100%', fontSize: 20, padding: 12, marginBottom: 10 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Suchen, z. B. Blutung, Diabetes, Sturz …"
              aria-label="Anleitung suchen"
            />
            {search.trim() ? (
              <>
                {searchGuides(search).length === 0 && <p className="emergency-hint">Nichts gefunden. Ruf im Zweifel die 112 an und folge der Leitstelle.</p>}
                {searchGuides(search).map((g) => (
                  <button key={g.id} type="button" className="emergency-btn" onClick={(e) => real(e) && (setGuideId(g.id), setGuideStep(0), setShowGuides(false))}>
                    {g.icon} {g.title}
                  </button>
                ))}
              </>
            ) : (
              guidesByGroup().map(({ group, guides }) => (
                <div key={group}>
                  <div className="emergency-hint" style={{ fontWeight: 700, marginTop: 10 }}>{group}</div>
                  {guides.map((g) => (
                    <button key={g.id} type="button" className="emergency-btn" onClick={(e) => real(e) && (setGuideId(g.id), setGuideStep(0), setShowGuides(false))}>
                      {g.icon} {g.title}
                    </button>
                  ))}
                </div>
              ))
            )}
            <button type="button" className="emergency-btn" onClick={(e) => real(e) && setShowGuides(false)}>
              ◀ Zurück zum Notfall-Ablauf
            </button>
          </>
        )}

        {/* 0.99: Schritt-Karte einer Anleitung (Anzeichen → Schritte → Anrufen/Beobachten) */}
        {guide && (
          <>
            <div className="emergency-step">
              {guide.icon} {guide.title}
            </div>
            <p className="emergency-spoken">
              Schritt {guideStep + 1} von {guide.steps.length + 2} · {guide.warnFirst}
            </p>
            {avatarFigure !== 'aus' &&
              (() => {
                const g =
                  guideStep === 0
                    ? gestureForStep('Anzeichen erkennen ' + guide.signs.join(' '), { speaking: true })
                    : guideStep <= guide.steps.length
                      ? gestureForStep(guide.steps[guideStep - 1].title + ' ' + guide.steps[guideStep - 1].voice, { speaking: true })
                      : gestureForStep('Anrufen ' + guide.call, { speaking: true });
                return (
                  <div className="emergency-avatar" aria-hidden="true">
                    <AvatarFigure figure={avatarFigure} speaking gesture={g.gesture} stepNumber={g.stepNumber ?? guideStep + 1} size={180} />
                  </div>
                );
              })()}
            {guideStep === 0 && (
              <>
                <p className="emergency-hint"><b>Anzeichen erkennen:</b></p>
                {guide.signs.map((s, i) => (
                  <p key={i} className="emergency-hint">• {s}</p>
                ))}
              </>
            )}
            {guideStep >= 1 && guideStep <= guide.steps.length && (
              <>
                <p className="emergency-spoken">{guide.steps[guideStep - 1].title}</p>
                <p className="emergency-hint">{guide.steps[guideStep - 1].text}</p>
              </>
            )}
            {guideStep > guide.steps.length && (
              <>
                <p className="emergency-spoken">Wen anrufen &amp; beobachten</p>
                <p className="emergency-hint"><b>Anrufen:</b> {guide.call}</p>
                {guide.observe.map((s, i) => (
                  <p key={i} className="emergency-hint">• {s}</p>
                ))}
                {guide.danger && <p className="emergency-warn">⚠ {guide.danger}</p>}
              </>
            )}
            <p className="emergency-hint">{FIRST_AID_GUIDE_HINT}</p>
            <div className="emergency-row">
              <button type="button" className="emergency-btn" disabled={guideStep === 0} onClick={(e) => real(e) && setGuideStep(Math.max(0, guideStep - 1))}>
                ◀ Zurück
              </button>
              <button
                type="button"
                className="emergency-btn primary"
                onClick={(e) => real(e) && (guideStep + 1 >= guide.steps.length + 2 ? (setGuideId(null), setGuideStep(0)) : setGuideStep(guideStep + 1))}
              >
                {guideStep + 1 >= guide.steps.length + 2 ? '✔ Fertig – zum Notfall-Ablauf' : 'Weiter ▶'}
              </button>
            </div>
            <button type="button" className="emergency-btn" onClick={(e) => real(e) && (setGuideId(null), setGuideStep(0), setShowGuides(true))}>
              Andere Anleitung wählen
            </button>
            <button type="button" className="emergency-btn" onClick={(e) => real(e) && (setGuideId(null), setGuideStep(0))}>
              ◀ Zum Notfall-Ablauf
            </button>
          </>
        )}

        {!showGuides && !guide && (
          <>
        <div className="emergency-step">{step.title}</div>
        <p className="emergency-spoken">{step.spoken}</p>
        <p className="emergency-hint">{step.hint}</p>

        {state.step === 'call112' && (
          <>
            {!phoneReady && !test && (
              <div className="emergency-warn">
                Die Handy-Brücke ist nicht bereit. Bitte selbst die 112 wählen:
                <div className="emergency-big-number">112</div>
              </div>
            )}
            <button type="button" className="emergency-btn call" onClick={(e) => real(e) && void dial('112', () => onAnswer({ called112: true }))}>
              📞 112 anrufen (Handy){test ? ' – Test, ruft nicht an' : ''}
            </button>
            <button type="button" className="emergency-btn" onClick={(e) => real(e) && onAnswer({ called112: true })}>
              112 ist schon angerufen – weiter
            </button>
          </>
        )}

        {state.step === 'location' && (
          <>
            <div className="emergency-location" aria-label="Standort für die Leitstelle">
              📍 {location}
            </div>
            <div className="emergency-trusted">
              <b>Nachricht an {trustedName.trim() || 'deine Vertrauensperson'} (vorbereitet):</b>
              <p>{trustedText}</p>
              <div className="emergency-row">
                <button
                  type="button"
                  className="emergency-btn small"
                  onClick={(e) =>
                    real(e) &&
                    void navigator.clipboard
                      .writeText(trustedText)
                      .then(() => setCopied(true))
                      .catch(() => setMsg('Kopieren ging nicht – bitte den Text oben ablesen oder abtippen.'))
                  }
                >
                  {copied ? '✔ Kopiert' : 'Text kopieren'}
                </button>
                {trustedPhone.trim() && (
                  <button type="button" className="emergency-btn small" onClick={(e) => real(e) && void dial(trustedPhone)}>
                    📞 {trustedName.trim() || 'Vertrauensperson'} anrufen{test ? ' (Test)' : ''}
                  </button>
                )}
              </div>
              <small>Gesendet wird nichts von selbst – die Handy-Brücke kann keine SMS senden. Kopiere den Text in eine Nachricht oder rufe an.</small>
            </div>
            <button type="button" className="emergency-btn primary" onClick={(e) => real(e) && onAnswer({})}>
              Weiter
            </button>
          </>
        )}

        {(state.step === 'conscious' || state.step === 'breathing' || state.step === 'bleeding') && (
          <div className="emergency-row">
            <button
              type="button"
              className="emergency-btn primary"
              onClick={(e) => real(e) && onAnswer(state.step === 'conscious' ? { conscious: true } : state.step === 'breathing' ? { breathing: true } : { bleeding: true })}
            >
              JA
            </button>
            <button
              type="button"
              className="emergency-btn"
              onClick={(e) => real(e) && onAnswer(state.step === 'conscious' ? { conscious: false } : state.step === 'breathing' ? { breathing: false } : { bleeding: false })}
            >
              NEIN
            </button>
          </div>
        )}

        {state.step === 'cpr' && (
          <>
            <button type="button" className="emergency-btn call" onClick={(e) => real(e) && onStartCpr()}>
              ❤ Takt starten (Herzdruckmassage)
            </button>
            <button type="button" className="emergency-btn" onClick={(e) => real(e) && onAnswer({ breathing: true })}>
              Atmet wieder normal
            </button>
          </>
        )}

        {state.step === 'wait' && (
          <button type="button" className="emergency-btn" onClick={(e) => real(e) && onFirstAid()}>
            🩹 Erste-Hilfe-Karten öffnen
          </button>
        )}

        <button type="button" className="emergency-btn primary" onClick={(e) => real(e) && setShowGuides(true)}>
          🩹 Was ist passiert? Anleitung wählen
        </button>
          </>
        )}

        {msg && <div className="emergency-msg">{msg}</div>}
        <div className="emergency-leitstelle">{EMERGENCY_LEITSTELLE_HINT}</div>
        <button type="button" className="emergency-btn end" onClick={(e) => real(e) && onEnd()}>
          ✔ Alles gut – Notfall beenden
        </button>
        <small className="emergency-voice-hint">Du kannst auch sprechen: „Ja“, „Nein“, „Alles gut“.</small>
      </div>
    </div>
  );
}
