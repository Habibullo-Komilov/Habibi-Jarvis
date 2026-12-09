// 1.0.0 (Phase 5): Gebärden-Gespräch – erkannte Gebärde groß zeigen, bei Unsicherheit nachfragen,
// Antwort als Text + als Gebärden-Anzeige (sign.mt) zurückgeben. Alles bleibt lokal; sign.mt ist extern und wird angekündigt.
import { useRef, useState } from 'react';
import { SignConversation, SIGN_MT_HINWEIS } from '../../shared/signConversation';

interface Props {
  /** Letzte Erkennung aus dem Trainings-Bereich (DTW) */
  recognized: { label: string; accepted: boolean; alternatives: string[] } | null;
  /** Aktuelle Wortzeile (Satz aus erkannten Gebärden) */
  words: string[];
}

function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  window.speechSynthesis.speak(u);
}

export function SignConversationSection({ recognized, words }: Props) {
  const convRef = useRef(new SignConversation());
  const [, setTick] = useState(0);
  const [manual, setManual] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [signUrl, setSignUrl] = useState('');
  const conv = convRef.current;
  const phase = conv.getPhase();
  const bump = () => setTick((n) => n + 1);

  const feed = (text: string, confidence: number, alternatives: string[]) => {
    setError('');
    try {
      conv.onSignRecognized({
        text,
        confidence,
        alternatives: alternatives.filter((a) => a !== text).map((a) => ({ text: a, confidence: Math.max(0.1, confidence - 0.2) }))
      });
      setSignUrl('');
      setAnswer('');
      bump();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.');
    }
  };

  const feedRecognized = () => {
    const sentence = words.join(' ').trim();
    if (sentence) {
      feed(sentence, recognized?.accepted === false ? 0.55 : 0.9, recognized?.alternatives ?? []);
      return;
    }
    if (recognized) {
      feed(recognized.label, recognized.accepted ? 0.9 : 0.5, recognized.alternatives);
      return;
    }
    setError('Noch keine Gebärde erkannt. Starte oben „Erkennen“ und zeige eine trainierte Gebärde – oder tippe sie unten ein.');
  };

  const suggestAnswer = async () => {
    const turn = conv.getCurrentTurn();
    if (!turn) return;
    setBusy(true);
    setError('');
    const r = await window.jarvis.routerChat('chat', `Eine Person hat in Gebärdensprache gesagt: „${turn.recognizedText}“. Schlage eine kurze, freundliche Antwort auf Deutsch vor (1–2 Sätze). Nur die Antwort, keine Erklärung.`);
    setBusy(false);
    if (!r.ok || !r.value) {
      setError(r.error ?? 'Kein Vorschlag möglich (kein Anbieter verfügbar). Du kannst die Antwort selbst tippen.');
      return;
    }
    setAnswer(r.value.content.trim());
  };

  const submitAnswer = () => {
    setError('');
    try {
      const pres = conv.submitAnswer(answer);
      setSignUrl(pres.signMtUrl);
      speak(pres.displayTextLarge);
      bump();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.');
    }
  };

  const display = conv.getDisplayText();
  const turn = conv.getCurrentTurn();

  return (
    <div className="sign-seq">
      <h3>Gebärden-Gespräch</h3>
      <p className="sign-practice__disclaimer">
        Erkannte Gebärden werden groß gezeigt. Ist Jarvis unsicher, fragt er nach. Die Antwort kannst du tippen oder dir vorschlagen lassen und als Gebärden-Anzeige zurückgeben. {SIGN_MT_HINWEIS}
      </p>

      {phase === 'wartetAufGebaerde' && (
        <>
          <div className="sign-practice__actions">
            <button className="btn small primary" type="button" onClick={feedRecognized}>
              Erkannte Gebärde übernehmen{words.length ? ` („${words.join(' ')}“)` : recognized ? ` („${recognized.label}“)` : ''}
            </button>
          </div>
          <div className="sign-practice__form">
            <label>
              Oder Gebärde eintippen (z. B. wenn die Kamera aus ist)
              <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="z. B. Hallo, wie geht es dir?" />
            </label>
            <button className="btn small" type="button" disabled={!manual.trim()} onClick={() => feed(manual.trim(), 0.95, [])}>
              Übernehmen
            </button>
          </div>
        </>
      )}

      {phase === 'nachfrage' && (
        <div role="alert">
          <p className="sign-practice__prediction" style={{ fontSize: '1.3em' }}>
            {display}
          </p>
          <div className="sign-practice__actions">
            {turn && (
              <button
                className="btn small primary"
                type="button"
                onClick={() => {
                  try {
                    conv.confirmClarification(turn.recognizedText);
                    bump();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.');
                  }
                }}
              >
                Ja, „{turn.recognizedText}“ stimmt
              </button>
            )}
            {(recognized?.alternatives ?? []).slice(0, 3).map((a) => (
              <button
                key={a}
                className="btn small"
                type="button"
                onClick={() => {
                  try {
                    conv.confirmClarification(a);
                    bump();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.');
                  }
                }}
              >
                Nein, „{a}“
              </button>
            ))}
            <button
              className="btn small"
              type="button"
              onClick={() => {
                conv.discardCurrent();
                bump();
              }}
            >
              Verwerfen
            </button>
          </div>
        </div>
      )}

      {(phase === 'zeigtGebaerde' || phase === 'zeigtAntwort') && (
        <p className="sign-practice__prediction" aria-live="polite" style={{ fontSize: '1.6em', fontWeight: 700 }}>
          {display}
        </p>
      )}

      {phase === 'zeigtGebaerde' && (
        <>
          <div className="sign-practice__form">
            <label>
              Deine Antwort
              <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Antwort tippen …" />
            </label>
            <button className="btn small" type="button" disabled={busy} onClick={() => void suggestAnswer()}>
              {busy ? 'Jarvis denkt nach …' : 'Antwort vorschlagen'}
            </button>
            <button className="btn small primary" type="button" disabled={!answer.trim()} onClick={submitAnswer}>
              Antwort zeigen
            </button>
          </div>
        </>
      )}

      {phase === 'zeigtAntwort' && (
        <div className="sign-practice__actions">
          <button
            className="btn small primary"
            type="button"
            onClick={() => {
              if (signUrl) void window.jarvis.signOpen(signUrl);
            }}
          >
            Als Gebärden zeigen (sign.mt, extern)
          </button>
          <button className="btn small" type="button" onClick={() => speak(display)}>
            🔊 Antwort vorlesen
          </button>
          <button
            className="btn small"
            type="button"
            onClick={() => {
              conv.nextSign();
              setSignUrl('');
              setAnswer('');
              bump();
            }}
          >
            Nächste Gebärde
          </button>
        </div>
      )}

      {error && (
        <p className="sign-practice__status" role="alert">
          {error}
        </p>
      )}
      {conv.getHistory().length > 0 && (
        <p className="sign-practice__summary">
          Gespräch bisher: {conv.getHistory().map((t) => `„${t.recognizedText}“ → „${t.answerText ?? ''}“`).join(' · ')}
        </p>
      )}
    </div>
  );
}
