import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  classifySignPose,
  isSignPoseExample,
  MAX_SIGN_POSE_EXAMPLES,
  MAX_SIGN_POSE_LABEL_LENGTH,
  normalizeSignPose,
  type SignPoseExample,
  type SignPoseHand
} from '../../shared/signPose';
import {
  buildSignSentence,
  frameDistance,
  MAX_SIGN_SEQ_EXAMPLES,
  MAX_SIGN_SEQ_PER_LABEL,
  parseSignLibrary,
  prepareSequence,
  recognizeSequence,
  serializeSignLibrary,
  signCommandText,
  type SignRecognition,
  type SignSequenceExample
} from '../../shared/signDtw';
import './signPractice.css';
import { SignConversationSection } from './SignConversationSection';

const STORAGE_KEY = 'habibiJarvis.signPoseExamples.v1';
const SEQ_STORAGE_KEY = 'habibiJarvis.signSequences.v1';
const MAX_EXAMPLES_JSON = 256_000;
const MAX_SEQ_JSON = 4_000_000;
const RECORD_MS = 3000;

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function SignPracticePanel({ onUseText }: { onUseText?: (t: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('');
  const [notice, setNotice] = useState('');
  const [label, setLabel] = useState('');
  const [features, setFeatures] = useState<number[] | null>(null);
  const [examples, setExamples] = useState<SignPoseExample[]>([]);
  const [storageError, setStorageError] = useState(false);
  const [clearArmed, setClearArmed] = useState(false);
  // 0.94: Bewegungs-Gebärden als Zeitfolgen (DTW) – Aufnahme, Erkennung, Wortzeile
  const [seqExamples, setSeqExamples] = useState<SignSequenceExample[]>([]);
  const [seqLabel, setSeqLabel] = useState('');
  const [recording, setRecording] = useState(false);
  const [recFrames, setRecFrames] = useState(0);
  const [recognizing, setRecognizing] = useState(false);
  const [words, setWords] = useState<string[]>([]);
  const [lastRecog, setLastRecog] = useState<SignRecognition | null>(null);
  const seqRef = useRef<SignSequenceExample[]>([]);
  const recRef = useRef<{ frames: number[][]; startedAt: number } | null>(null);
  const segRef = useRef<{ frames: number[][]; stillSince: number | null }>({ frames: [], stillSince: null });
  const lastWordRef = useRef<{ label: string; at: number }>({ label: '', at: 0 });
  const recognizingRef = useRef(false);
  useEffect(() => {
    seqRef.current = seqExamples;
  }, [seqExamples]);
  useEffect(() => {
    recognizingRef.current = recognizing;
    if (!recognizing) segRef.current = { frames: [], stillSince: null };
  }, [recognizing]);
  const match = classifySignPose(features, examples);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      if (saved.length > MAX_EXAMPLES_JSON) throw new Error('Die gespeicherten Handmuster sind unerwartet groß.');
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error('Die gespeicherten Handmuster haben ein ungültiges Format.');
      const valid = parsed.filter(isSignPoseExample).slice(-MAX_SIGN_POSE_EXAMPLES);
      setExamples(valid);
      if (valid.length !== parsed.length) setNotice('Ungültige gespeicherte Muster wurden ignoriert.');
    } catch (error) {
      setStorageError(true);
      setNotice(errorText(error, 'Handmuster konnten nicht gelesen werden.'));
    }
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SEQ_STORAGE_KEY);
      if (!saved) return;
      if (saved.length > MAX_SEQ_JSON) throw new Error('Die gespeicherten Gebärden sind unerwartet groß.');
      const { examples: loaded, dropped } = parseSignLibrary(JSON.parse(saved));
      setSeqExamples(loaded);
      if (dropped) setNotice(`${dropped} ungültige Gebärden-Einträge wurden ignoriert.`);
    } catch (error) {
      setNotice(errorText(error, 'Gebärden konnten nicht gelesen werden.'));
    }
  }, []);

  useEffect(() => {
    if (!cameraRunning) return;

    let disposed = false;
    let stream: MediaStream | null = null;
    let recognizer: GestureRecognizer | null = null;
    let animationFrame = 0;
    let lastDetectionAt = 0;
    let lastVideoTime = -1;

    const fail = (message: string) => {
      if (disposed) return;
      setCameraStatus(message);
      setCameraRunning(false);
    };

    void (async () => {
      const settings = await window.jarvis.getSettings();
      if (disposed) return;
      if (!settings.cameraEnabled) {
        fail('Aktiviere zuerst die Kamera unter ⚙ Einstellungen → Allgemein → Kamera.');
        return;
      }

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } }
      });
      if (disposed) return;
      const video = videoRef.current;
      if (!video) throw new Error('Die Kameravorschau ist nicht verfügbar.');
      video.srcObject = stream;
      await video.play();
      if (disposed) return;

      setCameraStatus('Lade lokale Handerkennung …');
      const fileset = await FilesetResolver.forVisionTasks('jarvisres://mediapipe/wasm');
      if (disposed) return;
      const model = new Uint8Array(await window.jarvis.handModel());
      if (disposed) return;
      const createRecognizer = (delegate: 'GPU' | 'CPU') =>
        GestureRecognizer.createFromOptions(fileset, {
          baseOptions: { modelAssetBuffer: model, delegate },
          runningMode: 'VIDEO',
          numHands: 2
        });

      try {
        recognizer = await createRecognizer('GPU');
      } catch (error) {
        if (disposed) return;
        console.info('DGS-Prototyp: GPU nicht verfügbar, verwende CPU.', error);
        setCameraStatus('GPU nicht verfügbar; starte Handerkennung über die CPU …');
        recognizer = await createRecognizer('CPU');
      }
      if (disposed) {
        recognizer.close();
        return;
      }
      setCameraStatus('');

      const detect = () => {
        if (disposed) return;
        const now = performance.now();
        const video = videoRef.current;
        if (recognizer && video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && now - lastDetectionAt >= 80 && video.currentTime !== lastVideoTime) {
          lastDetectionAt = now;
          lastVideoTime = video.currentTime;
          const result = recognizer.recognizeForVideo(video, now);
          const hands: SignPoseHand[] = (result.landmarks ?? []).map((landmarks, index) => ({
            landmarks,
            handedness: result.handedness?.[index]?.[0]?.categoryName ?? null
          }));
          const f = normalizeSignPose(hands);
          setFeatures(f);
          handleSeqFrame(f, now);
        }
        animationFrame = requestAnimationFrame(detect);
      };
      animationFrame = requestAnimationFrame(detect);
    })().catch((error: unknown) => {
      if (disposed) return;
      const err = error instanceof Error ? error : new Error(String(error));
      const message =
        err.name === 'NotAllowedError'
          ? 'Kamerazugriff verweigert. Prüfe die Windows-Datenschutzeinstellungen.'
          : err.name === 'NotFoundError' || err.name === 'OverconstrainedError'
            ? 'Keine Kamera gefunden.'
            : `Kamera/Handerkennung fehlgeschlagen: ${err.message}`;
      fail(message);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrame);
      stream?.getTracks().forEach((track) => track.stop());
      recognizer?.close();
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [cameraRunning]);

  const persistSeq = (next: SignSequenceExample[]) => {
    try {
      window.localStorage.setItem(SEQ_STORAGE_KEY, serializeSignLibrary(next));
      setSeqExamples(next);
      return true;
    } catch (error) {
      setNotice(errorText(error, 'Die Gebärden konnten nicht lokal gespeichert werden.'));
      return false;
    }
  };

  const evaluateSegment = (frames: number[][]) => {
    const r = recognizeSequence(frames, seqRef.current);
    if (!r) return;
    setLastRecog(r);
    if (!r.accepted) return;
    const now = Date.now();
    if (r.label === lastWordRef.current.label && now - lastWordRef.current.at < 1500) return;
    lastWordRef.current = { label: r.label, at: now };
    setWords((w) => [...w.slice(-11), r.label]);
  };

  /** Jedes Kamerabild (nur Landmarken-Zahlen): Aufnahme füllen bzw. Erkennungs-Segment bilden. */
  const handleSeqFrame = (f: number[] | null, now: number) => {
    if (recRef.current) {
      if (f) recRef.current.frames.push(f);
      setRecFrames(recRef.current.frames.length);
      if (now - recRef.current.startedAt >= RECORD_MS) stopRecording();
      return;
    }
    if (!recognizingRef.current) return;
    const seg = segRef.current;
    if (!f) {
      if (seg.frames.length >= 10) evaluateSegment(seg.frames);
      segRef.current = { frames: [], stillSince: null };
      return;
    }
    seg.frames.push(f);
    if (seg.frames.length > 90) seg.frames.splice(0, seg.frames.length - 90);
    if (seg.frames.length >= 12) {
      const tail = seg.frames.slice(-6);
      let energy = 0;
      for (let i = 1; i < tail.length; i++) energy += frameDistance(tail[i - 1], tail[i]);
      energy /= Math.max(1, tail.length - 1);
      if (energy < 0.004) {
        seg.stillSince ??= now;
        if (now - seg.stillSince > 500) {
          evaluateSegment(seg.frames);
          segRef.current = { frames: [], stillSince: null };
        }
      } else seg.stillSince = null;
    }
  };

  const startRecording = () => {
    const clean = seqLabel.trim();
    if (!clean || clean.length > MAX_SIGN_POSE_LABEL_LENGTH) {
      setNotice(`Gib zuerst ein Wort mit höchstens ${MAX_SIGN_POSE_LABEL_LENGTH} Zeichen ein, z. B. Hallo.`);
      return;
    }
    if (!cameraRunning) {
      setNotice('Starte zuerst die Kamera.');
      return;
    }
    if (seqExamples.length >= MAX_SIGN_SEQ_EXAMPLES) {
      setNotice(`Es sind höchstens ${MAX_SIGN_SEQ_EXAMPLES} Gebärden-Beispiele möglich.`);
      return;
    }
    if (seqExamples.filter((e) => e.label === clean).length >= MAX_SIGN_SEQ_PER_LABEL) {
      setNotice(`Für „${clean}“ sind schon ${MAX_SIGN_SEQ_PER_LABEL} Beispiele gespeichert – das reicht.`);
      return;
    }
    recRef.current = { frames: [], startedAt: performance.now() };
    setRecFrames(0);
    setRecording(true);
    setNotice(`Aufnahme läuft: Gebärde „${clean}“ jetzt zeigen (3 Sekunden).`);
  };

  const stopRecording = () => {
    const rec = recRef.current;
    recRef.current = null;
    setRecording(false);
    if (!rec) return;
    const clean = seqLabel.trim();
    const prepared = prepareSequence(rec.frames);
    if (!prepared) {
      setNotice('Zu wenig Bewegung erkannt – bitte die Gebärde deutlich zeigen und nochmal aufnehmen.');
      return;
    }
    const ex: SignSequenceExample = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, label: clean, frames: prepared, createdAt: Date.now() };
    if (persistSeq([...seqRef.current, ex])) {
      const n = seqRef.current.filter((e) => e.label === clean).length + 1;
      setNotice(`Beispiel ${n} für „${clean}“ gespeichert. 3–5 Beispiele je Wort machen die Erkennung sicher.`);
    }
  };

  const speakSentence = () => {
    const s = buildSignSentence(words);
    if (!s || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(s);
    u.lang = 'de-DE';
    window.speechSynthesis.speak(u);
  };

  const exportSeq = () => {
    const blob = new Blob([serializeSignLibrary(seqExamples)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'jarvis-gebaerden.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importSeq = (file: File) => {
    void file
      .text()
      .then((text) => {
        const { examples: loaded, dropped } = parseSignLibrary(JSON.parse(text));
        if (!loaded.length) {
          setNotice('In der Datei waren keine gültigen Gebärden.');
          return;
        }
        if (persistSeq(loaded)) setNotice(`${loaded.length} Gebärden geladen${dropped ? `, ${dropped} ungültige übersprungen` : ''}.`);
      })
      .catch(() => setNotice('Die Datei konnte nicht gelesen werden.'));
  };

  const persist = (next: SignPoseExample[]) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setExamples(next);
      setStorageError(false);
      setNotice('');
      return true;
    } catch (error) {
      setStorageError(true);
      setNotice(errorText(error, 'Die Handmuster konnten nicht lokal gespeichert werden.'));
      return false;
    }
  };

  const saveExample = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel || cleanLabel.length > MAX_SIGN_POSE_LABEL_LENGTH) {
      setNotice(`Gib ein Musterlabel mit höchstens ${MAX_SIGN_POSE_LABEL_LENGTH} Zeichen ein.`);
      return;
    }
    if (!features) {
      setNotice('Starte die Kamera und zeige eine Handpose.');
      return;
    }
    if (examples.length >= MAX_SIGN_POSE_EXAMPLES) {
      setNotice(`Es sind höchstens ${MAX_SIGN_POSE_EXAMPLES} Muster möglich.`);
      return;
    }
    if (persist([...examples, { label: cleanLabel, features: [...features] }])) {
      setLabel('');
      setNotice(`Handmuster „${cleanLabel}“ lokal gespeichert.`);
    }
  };

  const clearExamples = () => {
    if (!clearArmed) {
      setClearArmed(true);
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      setExamples([]);
      setStorageError(false);
      setClearArmed(false);
      setNotice('Alle lokalen Handmuster wurden gelöscht.');
    } catch (error) {
      setStorageError(true);
      setNotice(errorText(error, 'Die Handmuster konnten nicht gelöscht werden.'));
    }
  };

  const speakMatch = () => {
    if (!match) return;
    if (!('speechSynthesis' in window)) {
      setNotice('Sprachausgabe ist auf diesem Gerät nicht verfügbar.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(match.label);
    utterance.lang = 'de-DE';
    window.speechSynthesis.speak(utterance);
  };

  const toggleCamera = () => {
    setCameraStatus('');
    if (cameraRunning) setFeatures(null);
    setCameraRunning((running) => !running);
  };

  return (
    <section className="sign-practice" aria-label="Eigene statische Handmuster üben">
      <h3>Eigene Handmuster üben</h3>
      <p className="sign-practice__disclaimer">
        Begrenzter Prototyp: erkennt nur statische Posen, die du selbst beschriftest. Keine DGS-Übersetzung; Bewegung,
        Mimik und Grammatik werden nicht erkannt. Kamera nur nach Klick; Bilder und Videos werden nicht gespeichert.
      </p>
      <div className={`sign-practice__camera${cameraRunning ? ' is-active' : ''}`}>
        <video ref={videoRef} autoPlay muted playsInline aria-label="Live-Kameravorschau" />
        {!cameraRunning && <span>Kamerabild erscheint nach dem Start.</span>}
      </div>
      <div className="sign-practice__actions">
        <button className="btn small" type="button" onClick={toggleCamera}>
          {cameraRunning ? 'Kamera stoppen' : 'Kamera starten'}
        </button>
        <span className="muted">{cameraRunning ? (cameraStatus || 'Kamera aktiv · Verarbeitung nur lokal') : 'Kamera aus'}</span>
      </div>
      {cameraStatus && <p className="sign-practice__status" role="status">{cameraStatus}</p>}
      <p className="sign-practice__prediction" aria-live="polite">
        {match ? `Erkanntes eigenes Muster: ${match.label}` : features ? 'Keine passende Pose gelernt.' : 'Zeige eine Pose in die Kamera.'}
      </p>
      <button className="btn small" type="button" disabled={!match} onClick={speakMatch}>
        Vorhersage vorlesen
      </button>
      <form className="sign-practice__form" onSubmit={saveExample}>
        <label>
          Mustername
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            maxLength={MAX_SIGN_POSE_LABEL_LENGTH}
            placeholder="z. B. Hallo"
          />
        </label>
        <button className="btn small" type="submit" disabled={!features || examples.length >= MAX_SIGN_POSE_EXAMPLES || storageError}>
          Pose speichern
        </button>
      </form>
      <p className="sign-practice__summary">
        {examples.length}/{MAX_SIGN_POSE_EXAMPLES} eigene Muster · lokal auf diesem Gerät
      </p>
      {examples.length > 0 && (
        <ul className="sign-practice__list">
          {examples.map((example, index) => (
            <li key={`${example.label}-${index}`}>
              <span>{example.label}</span>
              <button
                className="btn small"
                type="button"
                disabled={storageError}
                aria-label={`Muster ${example.label} löschen`}
                onClick={() => persist(examples.filter((_, itemIndex) => itemIndex !== index))}
              >
                Löschen
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="btn small" type="button" disabled={examples.length === 0 && !storageError} onClick={clearExamples}>
        {clearArmed ? 'Wirklich alle löschen?' : 'Alle Muster löschen'}
      </button>

      <div className="sign-seq">
        <h3>Bewegungs-Gebärden trainieren &amp; erkennen</h3>
        <p className="sign-practice__disclaimer">
          Jarvis erkennt deine eigenen Gebärden als Bewegung (Zeitfolge, nur Landmarken-Zahlen, lokal). Nimm je Wort 3–5 Beispiele auf.
          Erkannte Wörter erscheinen unten als Zeile – du kannst sie korrigieren, vorlesen lassen oder in den Chat übernehmen.
          Befehle daraus laufen wie immer über deine Freigabe, nie automatisch.
        </p>
        <div className="sign-practice__form">
          <label>
            Wort für die Gebärde
            <input value={seqLabel} onChange={(e) => setSeqLabel(e.target.value)} maxLength={MAX_SIGN_POSE_LABEL_LENGTH} placeholder="z. B. Hallo" />
          </label>
          <button className="btn small" type="button" disabled={!cameraRunning} onClick={() => (recording ? stopRecording() : startRecording())}>
            {recording ? `Stopp (${recFrames} Bilder)` : 'Aufnahme starten (3 s)'}
          </button>
          <button className="btn small" type="button" disabled={!cameraRunning || seqExamples.length === 0} onClick={() => setRecognizing((r) => !r)}>
            {recognizing ? 'Erkennen stoppen' : 'Erkennen starten'}
          </button>
        </div>
        {recognizing && (
          <p className="sign-practice__prediction" aria-live="polite">
            {lastRecog
              ? lastRecog.accepted
                ? `Erkannt: ${lastRecog.label}`
                : `Unsicher – am ehesten „${lastRecog.label}“. Bitte nochmal deutlich zeigen.`
              : 'Zeige eine trainierte Gebärde …'}
          </p>
        )}
        {lastRecog && lastRecog.alternatives.length > 1 && (
          <p className="sign-seq__alts">
            Korrigieren:{' '}
            {lastRecog.alternatives.map((a) => (
              <button
                key={a.label}
                className="btn small"
                type="button"
                onClick={() => setWords((w) => (w.length ? [...w.slice(0, -1), a.label] : [a.label]))}
              >
                {a.label}
              </button>
            ))}
          </p>
        )}
        <div className="sign-seq__words" aria-label="Erkannte Wörter">
          {words.length === 0 ? (
            <span className="muted">Noch keine Wörter erkannt.</span>
          ) : (
            words.map((w, i) => (
              <span key={`${w}-${i}`} className="sign-seq__chip">
                {w}
                <button type="button" aria-label={`Wort ${w} entfernen`} onClick={() => setWords(words.filter((_, j) => j !== i))}>
                  ×
                </button>
              </span>
            ))
          )}
        </div>
        {words.length > 0 && (
          <div className="sign-practice__actions">
            <button className="btn small" type="button" onClick={speakSentence}>
              Satz vorlesen
            </button>
            <button className="btn small" type="button" onClick={() => onUseText?.(signCommandText(words))}>
              In Chat übernehmen
            </button>
            <button className="btn small" type="button" onClick={() => setWords([])}>
              Zeile leeren
            </button>
          </div>
        )}
        <p className="sign-practice__summary">
          {seqExamples.length}/{MAX_SIGN_SEQ_EXAMPLES} Gebärden-Beispiele · {new Set(seqExamples.map((e) => e.label)).size} Wörter · nur lokal
        </p>
        {seqExamples.length > 0 && (
          <ul className="sign-practice__list">
            {[...new Set(seqExamples.map((e) => e.label))].map((l) => (
              <li key={l}>
                <span>
                  {l} · {seqExamples.filter((e) => e.label === l).length}×
                </span>
                <button className="btn small" type="button" onClick={() => persistSeq(seqExamples.filter((e) => e.label !== l))}>
                  Wort löschen
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="sign-practice__actions">
          <button className="btn small" type="button" disabled={seqExamples.length === 0} onClick={exportSeq}>
            Gebärden exportieren
          </button>
          <label className="btn small sign-seq__import">
            Gebärden laden
            <input
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importSeq(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>
      <SignConversationSection
        recognized={lastRecog ? { label: lastRecog.label, accepted: lastRecog.accepted, alternatives: lastRecog.alternatives.map((x) => x.label) } : null}
        words={words}
      />
      {notice && <p className="sign-practice__status" role="status">{notice}</p>}
    </section>
  );
}
