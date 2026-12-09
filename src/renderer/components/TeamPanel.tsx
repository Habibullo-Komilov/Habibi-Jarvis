// 1.1.0 (Phase 6, Paket A+D7+D8): Agenten-Team (Karten, Aufgaben, Freigabekarten, Bericht),
// Recherche mit Quellen und Übersetzer als Prüfkarte. PC-/Programmierer-Schritte laufen
// erst nach Freigabe auf der Karte – nichts wird automatisch gesendet oder ausgeführt.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResearchReportView, TeamBoardView, TranslateResultView } from '../../shared/types';
import { AgentNetwork } from './AgentNetwork';
import {
  compareSoloVsTeam,
  reviewAgentRun,
  supervisorSummary,
  type AgentStepResult,
  type SoloTeamComparison,
  type SupervisorReview,
} from '../../shared/agentSupervisor';

interface Props {
  onClose: () => void;
  say: (t: string) => void;
  onReport: (text: string) => void;
  initialGoal?: string;
}

const STATUS_LABEL: Record<string, string> = {
  bereit: 'bereit', arbeitet: 'arbeitet …', wartet: 'wartet auf Freigabe', fertig: 'fertig', fehler: 'Fehler',
  geplant: 'geplant', laeuft: 'läuft …', 'wartet-auf-freigabe': 'wartet auf deine Freigabe', erledigt: 'erledigt',
  fehlgeschlagen: 'fehlgeschlagen', abgebrochen: 'abgebrochen', offen: 'offen'
};

export function TeamPanel({ onClose, say, onReport, initialGoal }: Props) {
  const [tab, setTab] = useState<'team' | 'recherche' | 'uebersetzen'>('team');
  const [board, setBoard] = useState<TeamBoardView | null>(null);
  const [goal, setGoal] = useState(initialGoal ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const reported = useRef(new Set<string>());

  const refresh = useCallback(async () => {
    const r = await window.jarvis.teamBoard();
    if (r.ok && r.value) setBoard(r.value);
  }, []);

  useEffect(() => {
    void refresh();
    const off = window.jarvis.onTeamProgress((b) => {
      setBoard(b);
      // Fertige Berichte übernimmt die App zentral in den Chat (kein Doppel-Bericht).
      for (const t of b.tasks) {
        if ((t.status === 'erledigt' || t.status === 'fehlgeschlagen' || t.status === 'abgebrochen') && t.ergebnis) reported.current.add(t.id);
      }
    });
    return off;
  }, [refresh, onReport]);

  async function plan(runAfter: boolean) {
    const g = goal.trim();
    if (!g) return setMsg('Bitte eine Aufgabe eingeben, z. B. „Recherchiere in meinen Dateien nach Diabetes und fasse es zusammen“.');
    setBusy(true);
    setMsg('Chef-Planer zerlegt die Aufgabe …');
    const r = await window.jarvis.teamPlan(g);
    setBusy(false);
    if (!r.ok || !r.value) return setMsg(r.error ?? 'Planung fehlgeschlagen.');
    setBoard(r.value);
    setGoal('');
    setMsg(runAfter ? 'Plan steht – Team startet.' : 'Plan steht. Prüfe die Schritte und starte dann mit „Team starten“.');
    if (runAfter) {
      const r2 = await window.jarvis.teamRun();
      if (r2.ok && r2.value) setBoard(r2.value);
    }
  }

  async function approve(taskId: string, stepId: string) {
    const r = await window.jarvis.teamApprove(taskId, stepId);
    if (r.ok && r.value) {
      setBoard(r.value);
      setMsg('Freigegeben – der Schritt läuft jetzt.');
    } else setMsg(r.error ?? 'Freigabe fehlgeschlagen.');
  }
  async function reject(taskId: string, stepId: string) {
    const r = await window.jarvis.teamReject(taskId, stepId);
    if (r.ok && r.value) {
      setBoard(r.value);
      setMsg('Abgelehnt – der Schritt wird nicht ausgeführt.');
    } else setMsg(r.error ?? 'Ablehnen fehlgeschlagen.');
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Agenten-Team" style={{ maxWidth: 860, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          👥 AGENTEN-TEAM <span className="hint">Jarvis koordiniert Spezialisten – PC- und Programmierer-Schritte nur mit deiner Freigabe</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">✕</button>
        </div>
        <div className="tabs" role="tablist">
          <button className={'tab' + (tab === 'team' ? ' active' : '')} onClick={() => setTab('team')}>👥 Team</button>
          <button className={'tab' + (tab === 'recherche' ? ' active' : '')} onClick={() => setTab('recherche')}>🔍 Recherche</button>
          <button className={'tab' + (tab === 'uebersetzen' ? ' active' : '')} onClick={() => setTab('uebersetzen')}>🌐 Übersetzen</button>
        </div>

        {tab === 'team' && (
          <>
            {board && <AgentNetwork board={board} />}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: 8, margin: '10px 0' }}>
              {(board?.cards ?? []).map((c) => (
                <div key={c.agentId} className="card" style={{ padding: 10 }}>
                  <strong>{c.emoji} {c.name}</strong>
                  <div className="hint">{STATUS_LABEL[c.status] ?? c.status}{c.needsApproval ? ' · Freigabe nötig' : ''}</div>
                  {c.aktuelleAufgabe && <div className="hint">{c.aktuelleAufgabe}</div>}
                  <div className="hint">{c.schritteErledigt}/{c.schritteGesamt} Schritte · {c.fortschrittProzent} %</div>
                  <div style={{ height: 6, background: 'rgba(255,255,255,.12)', borderRadius: 3 }}>
                    <div style={{ width: `${c.fortschrittProzent}%`, height: '100%', background: '#39c2d7', borderRadius: 3 }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="row">
              <input
                className="input"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Aufgabe: z. B. Suche in meinen Dateien nach Diabetes und erstelle eine Zusammenfassung"
                onKeyDown={(e) => e.key === 'Enter' && void plan(true)}
              />
            </div>
            <div className="row">
              <button className="btn primary" disabled={busy} onClick={() => void plan(true)}>▶ Aufgabe starten</button>
              <button className="btn" disabled={busy} onClick={() => void plan(false)}>Nur planen</button>
              <button className="btn" onClick={() => void window.jarvis.teamRun().then((r) => r.ok && r.value && setBoard(r.value))}>Team starten</button>
            </div>
            {msg && <div className="hint" role="status">{msg}</div>}
            {board && <SupervisorCard board={board} onReport={onReport} />}
            {(board?.tasks ?? []).slice().reverse().map((t) => (
              <div key={t.id} className="card" style={{ marginTop: 10, padding: 12 }}>
                <strong>{t.titel}</strong> <span className="hint">({STATUS_LABEL[t.status] ?? t.status})</span>
                {t.status !== 'erledigt' && t.status !== 'fehlgeschlagen' && t.status !== 'abgebrochen' && (
                  <button className="btn small" style={{ marginLeft: 8 }} onClick={() => void window.jarvis.teamCancel(t.id).then((r) => r.ok && r.value && setBoard(r.value))}>Abbrechen</button>
                )}
                {t.schritte.map((s) => (
                  <div key={s.id} style={{ marginTop: 8, borderTop: '1px solid rgba(255,255,255,.08)', paddingTop: 8 }}>
                    <div>{s.emoji} <strong>{s.agentName}:</strong> {s.beschreibung} <span className="hint">({STATUS_LABEL[s.status] ?? s.status})</span></div>
                    {s.status === 'wartet-auf-freigabe' && (
                      <div className="card" role="dialog" aria-label="Freigabe-Karte" style={{ marginTop: 6, padding: 10 }}>
                        <strong>Freigabe-Karte:</strong> {s.agentName} möchte ausführen: „{s.beschreibung}“. Erst nach deinem Ja passiert etwas.
                        <div className="row" style={{ marginTop: 6 }}>
                          <button className="btn primary small" onClick={() => void approve(t.id, s.id)}>Ja, ausführen</button>
                          <button className="btn small" onClick={() => void reject(t.id, s.id)}>Nein, nicht ausführen</button>
                        </div>
                      </div>
                    )}
                    {s.ergebnisText && <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{s.ergebnisText}</div>}
                    {s.quellen.length > 0 && (
                      <div className="hint">Quellen: {s.quellen.map((q) => q.label).join(' · ')}</div>
                    )}
                    {s.fehler && <div className="hint warn">{s.fehler}</div>}
                  </div>
                ))}
                {t.ergebnis && (
                  <div style={{ marginTop: 8 }}>
                    <button className="btn small" onClick={() => say(t.ergebnis!)}>🔊 Bericht vorlesen</button>
                    <button className="btn small" onClick={() => onReport(t.ergebnis!)}>In den Chat übernehmen</button>
                  </div>
                )}
              </div>
            ))}
            {(board?.log ?? []).length > 0 && (
              <div className="hint" style={{ marginTop: 10 }}>
                {board!.log.slice(-5).map((l, i) => (
                  <div key={i}>• {l.message}</div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'recherche' && <ResearchTab say={say} onReport={onReport} />}
        {tab === 'uebersetzen' && <TranslateTab say={say} />}
      </div>
    </div>
  );
}


/** 1.3.0 (Phase 8): Supervisor prüft fertige Team-Läufe ehrlich nach. */
function SupervisorCard({ board, onReport }: { board: TeamBoardView; onReport: (text: string) => void }) {
  const [comparison, setComparison] = useState<SoloTeamComparison | null>(null);
  const finished = [...board.tasks].reverse().find((t) => t.status === 'erledigt' || t.status === 'fehlgeschlagen');
  if (!finished) return null;
  const steps: AgentStepResult[] = finished.schritte.map((st) => ({
    agentId: st.agentId,
    title: st.beschreibung,
    output: st.ergebnisText ?? '',
    sources: st.quellen.map((q) => q.label),
    error: st.fehler,
  }));
  const review: SupervisorReview = reviewAgentRun(steps);
  const selftest = () => {
    const t0 = performance.now();
    const soloReview = reviewAgentRun([
      { agentId: 'solo', title: 'Gesamt-Ergebnis (ein Agent)', output: steps.map((x) => x.output).join('\n'), sources: steps.flatMap((x) => x.sources ?? []) },
    ]);
    const soloMs = Math.max(1, Math.round(performance.now() - t0));
    const t1 = performance.now();
    const teamReview = reviewAgentRun(steps);
    const teamMs = Math.max(1, Math.round(performance.now() - t1));
    setComparison(
      compareSoloVsTeam(
        { durationMs: soloMs, errorCount: soloReview.issues.length, resultCount: 1 },
        { durationMs: teamMs, errorCount: teamReview.issues.length, resultCount: steps.length }
      )
    );
  };
  return (
    <div className="card" style={{ padding: 12, marginTop: 10 }}>
      <strong>🛡️ Supervisor-Prüfung</strong>{' '}
      <span className="badge">{review.verdict === 'geprüft' ? '✅ geprüft' : '⚠️ unsicher – bitte prüfen'}</span>
      <p>{supervisorSummary(review)}</p>
      {review.issues.length > 0 && (
        <ul style={{ paddingLeft: 18 }}>
          {review.issues.map((i, k) => (
            <li key={k}>{i}</li>
          ))}
        </ul>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn small" onClick={selftest}>
          Selbsttest: Team gegen Einzel-Agent
        </button>
        <button className="btn small" onClick={() => onReport(`Supervisor-Prüfung (${finished.titel}): ${supervisorSummary(review)}${review.issues.length ? '\n' + review.issues.map((i) => '• ' + i).join('\n') : ''}`)}>
          Prüfung in den Chat
        </button>
      </div>
      {comparison && (
        <p>
          Ergebnis: <strong>{comparison.winner === 'unentschieden' ? 'Unentschieden' : comparison.winner === 'team' ? 'Team besser' : 'Einzel-Agent besser'}</strong> – {comparison.reason}
        </p>
      )}
      <p className="hint">Die Prüfung ist eine ehrliche Heuristik (Vollständigkeit, Quellen, Widersprüche) – kein Beweis für Richtigkeit.</p>
    </div>
  );
}

function ResearchTab({ say, onReport }: { say: (t: string) => void; onReport: (t: string) => void }) {
  const [query, setQuery] = useState('');
  const [only30, setOnly30] = useState(false);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ResearchReportView | null>(null);
  const [err, setErr] = useState('');

  async function run() {
    const q = query.trim();
    if (!q) return setErr('Bitte ein Thema angeben.');
    setBusy(true);
    setErr('');
    const r = await window.jarvis.researchRun(q, only30);
    setBusy(false);
    if (r.ok && r.value) setReport(r.value);
    else setErr(r.error ?? 'Recherche fehlgeschlagen.');
  }

  return (
    <>
      <div className="hint">Recherche mit Quellen (GitHub, Nachrichten, Wikipedia). Personen-OSINT, Instagram-Scraping und Kalt-E-Mails sind gesperrt. Es wird nichts automatisch gesendet.</div>
      <div className="row" style={{ marginTop: 8 }}>
        <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Thema, z. B. Pflege Examen Lernmethoden 2026" onKeyDown={(e) => e.key === 'Enter' && void run()} />
      </div>
      <label className="hint">
        <input type="checkbox" checked={only30} onChange={(e) => setOnly30(e.target.checked)} /> Nur letzte 30 Tage
      </label>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={() => void run()}>{busy ? 'Recherchiere …' : '🔍 Recherchieren'}</button>
      </div>
      {err && <div className="hint warn">{err}</div>}
      {report && (
        <div className="card" style={{ marginTop: 10, padding: 12 }}>
          <strong>Bericht: {report.topic}</strong>
          <div className="hint">{report.message}</div>
          <div className="hint">{report.agentReach}</div>
          {report.claims.map((c, i) => (
            <div key={i} style={{ marginTop: 6 }}>
              • {c.text} <span className="hint">({c.sourceTitle}{c.publishedAt ? `, ${c.publishedAt.slice(0, 10)}` : ', Datum unbekannt'})</span>
            </div>
          ))}
          {report.sources.length > 0 && (
            <div className="hint" style={{ marginTop: 8 }}>
              Quellen: {report.sources.map((s) => `${s.title} (${s.url})`).join(' · ')}
            </div>
          )}
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn small" onClick={() => say(report.claims.map((c) => c.text).join(' '))}>🔊 Vorlesen</button>
            <button className="btn small" onClick={() => onReport(`Recherche-Bericht: ${report.topic}\n\n${report.claims.map((c) => `• ${c.text} (${c.sourceTitle}, ${c.sourceUrl})`).join('\n')}\n\n${report.message}`)}>In den Chat übernehmen</button>
          </div>
          <div className="hint">Versand-Sperre: Kooperationen/E-Mails werden hier nur als Entwurf vorbereitet und nie automatisch gesendet.</div>
        </div>
      )}
    </>
  );
}

function TranslateTab({ say }: { say: (t: string) => void }) {
  const [text, setText] = useState('');
  const [to, setTo] = useState('de');
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<TranslateResultView | null>(null);
  const [err, setErr] = useState('');

  async function run() {
    if (!text.trim()) return setErr('Bitte Text eingeben.');
    setBusy(true);
    setErr('');
    const r = await window.jarvis.translateText(text, to, from || undefined);
    setBusy(false);
    if (r.ok && r.value) setCard(r.value);
    else setErr(r.error ?? 'Übersetzung fehlgeschlagen.');
  }

  return (
    <>
      <div className="hint">Übersetzer DE/EN/RU/TG. Ergebnis ist immer eine Prüfkarte – gesendet wird nichts automatisch. Bergamot-Offline-Pakete: Status unten; ohne Paket übersetzt ehrlich das Gehirn (LLM).</div>
      <textarea className="input" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Text zum Übersetzen …" style={{ width: '100%', marginTop: 8 }} />
      <div className="row">
        <label className="hint">Von:{' '}
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">Automatisch erkennen</option>
            <option value="de">Deutsch</option>
            <option value="en">Englisch</option>
            <option value="ru">Russisch</option>
            <option value="tg">Tadschikisch</option>
          </select>
        </label>
        <label className="hint">Nach:{' '}
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="de">Deutsch</option>
            <option value="en">Englisch</option>
            <option value="ru">Russisch</option>
            <option value="tg">Tadschikisch</option>
          </select>
        </label>
        <button className="btn primary" disabled={busy} onClick={() => void run()}>{busy ? 'Übersetze …' : '🌐 Übersetzen'}</button>
      </div>
      {err && <div className="hint warn">{err}</div>}
      {card && (
        <div className="card" style={{ marginTop: 10, padding: 12 }} role="region" aria-label="Übersetzungs-Prüfkarte">
          <strong>Prüfkarte ({card.from} → {card.to}{card.via ? `, über ${card.via === 'llm' ? 'LLM' : 'Bergamot'}` : ''})</strong>
          <div style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{card.translated || '—'}</div>
          <div className="hint">{card.message}</div>
          {card.translated && <button className="btn small" onClick={() => say(card.translated)}>🔊 Übersetzung vorlesen</button>}
          <div className="hint" style={{ marginTop: 8 }}>
            Bergamot-Pakete: {card.bergamotPackages.map((p) => `${p.label} (${p.sizeMb} MB, ${p.installed ? 'installiert' : 'fehlt'})`).join(' · ')}
          </div>
        </div>
      )}
    </>
  );
}
