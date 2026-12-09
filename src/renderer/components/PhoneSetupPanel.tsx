// 1.3.0 (Phase 8): Geführter Handy-Einrichtungs-Assistent – ein Schritt pro Karte,
// ehrliche Prüfungen über echte adb-Proben, Uhr-App-Test nur nach Freigabe.
// Fehlt die Prüfung (alte Jarvis-Version), steht das ehrlich auf der Karte.
import { useCallback, useEffect, useState } from 'react';
import {
  connectionStateFromProbe,
  evaluateStep,
  phoneCapabilities,
  setupProgress,
  setupSteps,
  stateFromProbe,
  type PhoneConnectionState,
  type PhoneSetupProbe,
  type PhoneSetupStepId,
  type StepEvaluation,
} from '../../shared/phoneSetup';

type ProbeResult = { ok: true; value: PhoneSetupProbe } | { ok: false; error?: string };

interface ClockTestResult {
  needsApproval: boolean;
  clockTestOk: boolean;
  message: string;
}

type ClockTestReply = { ok: true; value: ClockTestResult } | { ok: false; error?: string };

/** Lokale Sicht auf die Preload-API – bewusst ohne globale Deklaration. */
interface JarvisPhoneApi {
  phoneProbe?: () => Promise<ProbeResult>;
  phoneTestClock?: (approved: boolean) => Promise<ClockTestReply>;
}

function jarvisApi(): JarvisPhoneApi | undefined {
  return (window as unknown as { jarvis?: JarvisPhoneApi }).jarvis;
}

interface Props {
  onClose: () => void;
  say: (t: string) => void;
}

const CONNECTION_LABEL: Record<PhoneConnectionState, { label: string; color: string }> = {
  connected: { label: '✅ verbunden', color: '#34d399' },
  unauthorized: { label: '⏳ wartet auf Erlaubnis am Handy', color: '#fbbf24' },
  offline: { label: '📴 offline', color: '#f87171' },
  'not-connected': { label: '📵 nicht verbunden', color: '#f87171' },
  unknown: { label: '❔ ungeprüft', color: '#94a3b8' },
};

export function PhoneSetupPanel({ onClose, say }: Props) {
  const [probe, setProbe] = useState<PhoneSetupProbe | null>(null);
  const [evaluations, setEvaluations] = useState<Partial<Record<PhoneSetupStepId, StepEvaluation>>>({});
  const [busy, setBusy] = useState('');
  const [probeMissing, setProbeMissing] = useState(false);
  const [approvalPending, setApprovalPending] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const [capMessage, setCapMessage] = useState('');

  const runProbe = useCallback(async (): Promise<PhoneSetupProbe | null> => {
    const api = jarvisApi();
    if (!api?.phoneProbe) {
      setProbeMissing(true);
      return null;
    }
    setProbeMissing(false);
    const r = await api.phoneProbe();
    if (!r.ok) {
      setTestMessage(r.error ?? 'Die Prüfung ist fehlgeschlagen.');
      return null;
    }
    setProbe(r.value);
    return r.value;
  }, []);

  useEffect(() => {
    void runProbe();
  }, [runProbe]);

  async function checkStep(stepId: PhoneSetupStepId) {
    if (stepId === 'test') return startClockTest();
    setBusy(stepId);
    const fresh = (await runProbe()) ?? probe;
    setBusy('');
    const ev = evaluateStep(stepId, fresh);
    setEvaluations((prev) => ({ ...prev, [stepId]: ev }));
    say(ev.message);
  }

  async function startClockTest() {
    const api = jarvisApi();
    if (!api?.phoneTestClock) {
      setProbeMissing(true);
      return;
    }
    setBusy('test');
    // Erster Aufruf ohne Freigabe: Jarvis führt nichts aus, sondern
    // meldet ehrlich „Freigabe nötig“ zurück.
    const r = await api.phoneTestClock(false);
    setBusy('');
    if (!r.ok) {
      setTestMessage(r.error ?? 'Der Test konnte nicht vorbereitet werden.');
      return;
    }
    if (r.value.needsApproval) {
      setApprovalPending(true);
      setTestMessage(r.value.message);
      return;
    }
    await finishClockTest(r.value);
  }

  async function approveClockTest() {
    const api = jarvisApi();
    if (!api?.phoneTestClock) {
      setProbeMissing(true);
      return;
    }
    setBusy('test');
    const r = await api.phoneTestClock(true);
    setBusy('');
    setApprovalPending(false);
    if (!r.ok) {
      setTestMessage(r.error ?? 'Der Test ist fehlgeschlagen.');
      return;
    }
    await finishClockTest(r.value);
  }

  async function finishClockTest(result: ClockTestResult) {
    setTestMessage(result.message);
    say(result.message);
    const fresh = await runProbe();
    const merged: PhoneSetupProbe | null = fresh
      ? { ...fresh, clockTestOk: result.clockTestOk }
      : probe
        ? { ...probe, clockTestOk: result.clockTestOk }
        : null;
    if (merged) setProbe(merged);
    setEvaluations((prev) => ({ ...prev, test: evaluateStep('test', merged) }));
  }

  function capabilityTest(capId: string, label: string) {
    if (capId === 'open-app') return startClockTest();
    const text =
      capId === 'call'
        ? '„Anruf“ ist bereit. Ein echter Anruf startet nur nach doppelter Bestätigung von dir – Jarvis ruft nie von selbst an.'
        : `„${label}“ ist bereit. Echte Aktionen laufen über eine Freigabe-Karte – Jarvis tut nichts ohne dein OK.`;
    setCapMessage(text);
    say(text);
  }

  const connection = connectionStateFromProbe(probe);
  const progress = setupProgress(stateFromProbe(probe));
  const capabilities = phoneCapabilities(connection);
  const connChip = CONNECTION_LABEL[connection];

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Handy einrichten" style={{ maxWidth: 760, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          📱 HANDY EINRICHTEN <span className="hint">Schritt für Schritt – ehrlich geprüft</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>

        <div className="card" style={{ padding: 12, marginBottom: 10 }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>
            {progress.complete
              ? '🎉 Einrichtung geschafft – dein Handy ist verbunden!'
              : `Einrichtung: ${progress.doneCount} von ${progress.total} Schritten erledigt`}
          </div>
          <div style={{ height: 12, borderRadius: 6, background: 'rgba(148,163,184,0.25)', marginTop: 8, overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${progress.percent}%`,
                background: progress.complete ? '#34d399' : '#38bdf8',
                transition: 'width 0.4s ease',
              }}
            />
          </div>
          <div className="hint" style={{ marginTop: 6 }}>
            {progress.percent} % · Handy-Status: <span style={{ color: connChip.color, fontWeight: 600 }}>{connChip.label}</span>
            {probe?.batteryLevel != null && <> · 🔋 Akku {probe.batteryLevel} %</>}
          </div>
          {probe && probe.devices.length > 0 && (
            <div className="hint" style={{ marginTop: 4 }}>
              {probe.devices.map((d) => (
                <div key={d.serial}>
                  {d.model ?? 'Android-Handy'} ({d.serial}){d.viaWifi ? ' · WLAN' : ' · Kabel'} – Zustand: {d.rawState}
                </div>
              ))}
            </div>
          )}
          {probeMissing && (
            <div role="status" style={{ marginTop: 8, color: '#fbbf24', fontWeight: 600 }}>
              Prüfung nicht verfügbar – Jarvis neu starten. (Die Prüf-Funktion ist in dieser Jarvis-Version noch nicht geladen.)
            </div>
          )}
        </div>

        {setupSteps().map((step, index) => {
          const ev = evaluations[step.id];
          const done = ev?.done ?? progress.doneCount > index;
          const isNext = progress.nextStep?.id === step.id;
          return (
            <div
              key={step.id}
              className="card"
              style={{
                padding: 14,
                marginTop: 10,
                border: done ? '1px solid #34d399' : isNext ? '1px solid #38bdf8' : undefined,
                opacity: done ? 0.85 : 1,
              }}
            >
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span style={{ fontSize: 16 }}>
                  {step.icon} <strong>
                    Schritt {index + 1}: {step.title}
                  </strong>
                </span>
                <span style={{ fontWeight: 600, color: done ? '#34d399' : '#94a3b8' }}>
                  {done ? '✅ erledigt' : isNext ? '👉 jetzt dran' : 'offen'}
                </span>
              </div>
              <ol style={{ margin: '8px 0 0 18px', padding: 0 }}>
                {step.instructions.map((line) => (
                  <li key={line} style={{ marginTop: 4 }}>
                    {line}
                  </li>
                ))}
              </ol>
              {ev && (
                <div role="status" style={{ marginTop: 10 }}>
                  <div>{ev.message}</div>
                  {!ev.done && <div className="hint" style={{ marginTop: 4 }}>👉 {ev.nextHint}</div>}
                </div>
              )}
              {step.id === 'test' && approvalPending && (
                <div className="card" style={{ padding: 12, marginTop: 10, border: '1px solid #fbbf24' }}>
                  <strong>Freigabe nötig:</strong> Jarvis möchte die Uhr-App auf deinem Handy öffnen (nur ein Test, nichts wird gespeichert).
                  <div className="row" style={{ marginTop: 8, gap: 8 }}>
                    <button className="btn" disabled={busy === 'test'} onClick={() => void approveClockTest()}>
                      ✅ Freigeben und testen
                    </button>
                    <button className="btn" onClick={() => setApprovalPending(false)}>
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}
              {step.id === 'test' && testMessage && !approvalPending && (
                <div className="hint" role="status" style={{ marginTop: 8 }}>
                  {testMessage}
                </div>
              )}
              <div className="row" style={{ marginTop: 10 }}>
                <button
                  className="btn"
                  disabled={busy === step.id || probeMissing || (step.id === 'test' && approvalPending)}
                  onClick={() => void checkStep(step.id)}
                >
                  {busy === step.id ? 'Prüfe …' : `🔎 ${step.checkLabel}`}
                </button>
              </div>
            </div>
          );
        })}

        <div className="card" style={{ padding: 14, marginTop: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 700 }}>📱 Was Jarvis mit deinem Handy kann</div>
          <div className="hint" style={{ marginTop: 4 }}>
            Jede Aktion läuft nur nach deiner Freigabe. Anrufe brauchen eine doppelte Bestätigung, Screenshots werden nicht gespeichert.
          </div>
          {capabilities.map((cap) => (
            <div key={cap.id} className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}>
              <span>
                {cap.icon} <strong>{cap.label}</strong>
                <div className="hint">{cap.detail}</div>
              </span>
              <button
                className="btn small"
                disabled={!cap.available || busy === 'test'}
                title={cap.available ? 'Testen' : 'Erst Handy verbinden'}
                onClick={() => void capabilityTest(cap.id, cap.label)}
              >
                ▶ Testen
              </button>
            </div>
          ))}
          {capMessage && (
            <div className="hint" role="status" style={{ marginTop: 10 }}>
              {capMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
