// 0.97: „Programmierer“ – OpenHands baut Webseiten/Programme in deinem Arbeitsordner.
// Nichts läuft ohne Freigabe-Karte: Aufgabe, Projektordner und Modell stehen exakt auf der
// Karte; erst „Starten“ führt den Lauf aus. Veröffentlicht wird nie etwas.
import { useEffect, useRef, useState } from 'react';
import { TEMPLATES, type Approval, type ProgrammerStatus, type ProjectInfo, type RunResult, type TemplateId } from '../../shared/programmer';

export function ProgrammerPanel({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<ProgrammerStatus | null>(null);
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [templateId, setTemplateId] = useState<TemplateId>('webseite');
  const [project, setProject] = useState('meine-webseite');
  const [task, setTask] = useState(TEMPLATES[0].task);
  const [approval, setApproval] = useState<Approval | null>(null);
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  // 1.1.0 (Phase 6, D6): Programmierer 2.0 – OpenCode + Superpowers + MCP + Website-Check
  const [p2, setP2] = useState<import('../../shared/types').Programmer2StatusView | null>(null);
  const [p2Busy, setP2Busy] = useState('');
  const [checkUrl, setCheckUrl] = useState('');
  const [checkMsg, setCheckMsg] = useState('');

  async function refresh() {
    const [s, p] = await Promise.all([window.jarvis.progStatus(), window.jarvis.progProjects()]);
    if (s.ok && s.value) setStatus(s.value);
    if (p.ok && p.value) setProjects(p.value);
  }

  useEffect(() => {
    void window.jarvis.programmer2Status().then((r) => {
      if (r.ok && r.value) setP2(r.value);
    });
    void refresh();
    const off = window.jarvis.onProgEvent((p) => setLines((l) => [...l.slice(-60), p.line]));
    return off;
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines]);

  function pickTemplate(id: TemplateId) {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setTemplateId(id);
    setProject(t.defaultProject);
    setTask(t.task);
    setApproval(null);
    setResult(null);
    setErr(null);
  }

  async function prepare() {
    setErr(null);
    setResult(null);
    const r = await window.jarvis.progPrepare(templateId, project, task);
    if (r.ok && r.value) setApproval(r.value);
    else setErr(r.error ?? 'Vorbereitung fehlgeschlagen.');
  }

  async function start() {
    if (!approval) return;
    setRunning(true);
    setErr(null);
    setResult(null);
    setLines(['Lauf gestartet …']);
    const r = await window.jarvis.progRun(approval);
    setRunning(false);
    setApproval(null);
    if (r.ok && r.value) {
      setResult(r.value);
      if (!r.value.ok) setErr(r.value.summary);
    } else {
      setErr(r.error ?? 'Der Lauf ist fehlgeschlagen. Bitte erneut versuchen.');
    }
    void refresh();
  }

  async function pickWorkspace() {
    const r = await window.jarvis.progPickWorkspace();
    if (r.ok && r.value) setStatus(r.value);
    else if (!r.ok) setErr(r.error ?? 'Ordner konnte nicht gewechselt werden.');
    setApproval(null);
    void refresh();
  }

  function continueProject(p: ProjectInfo) {
    setTemplateId('programm');
    setProject(p.name);
    setTask(`Arbeite am bestehenden Projekt „${p.name}“ weiter: (hier beschreiben, was geändert werden soll). Ändere nur, was nötig ist, und lasse den Rest unverändert.`);
    setApproval(null);
    setResult(null);
    setErr(null);
  }

  const dot = (ok: boolean) => (ok ? '● bereit' : '○ fehlt');

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Programmierer">
      <div className="modal projects-panel">
        <div className="modal-head">
          <div>
            <strong>⌨ PROGRAMMIERER</strong>
            <div className="hint">
              OpenHands baut für dich Webseiten und Programme – nur in deinem Arbeitsordner, nur nach deiner Freigabe, und es wird nichts veröffentlicht.
            </div>
          </div>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>

        <div className="modal-body">
          {status ? (
            <div className="action-card">
              <div className="action-head">STATUS</div>
              <div className="action-row">
                <span>Docker</span>
                <b>{dot(status.docker)}</b>
              </div>
              <div className="action-row">
                <span>OpenHands</span>
                <b>{status.api ? '● bereit' : status.container ? '○ startet …' : status.image ? '○ bereit zum Start' : '○ wird beim ersten Lauf geladen'}</b>
              </div>
              <div className="action-row">
                <span>Modell</span>
                <b>{status.modelSet ? `${status.model} (Schlüssel vorhanden)` : 'Modell-Schlüssel fehlt'}</b>
              </div>
              <div className="action-row">
                <span>Arbeitsordner</span>
                <b>{status.workspace}</b>
              </div>
              {!status.modelSet && (
                <div className="hint warn">
                  Modell-Schlüssel fehlt: Bitte in den Einstellungen einen Gemini-Schlüssel hinterlegen. Ohne Schlüssel kann der Programmierer nicht arbeiten –
                  es wird kein Ersatzschlüssel benutzt.
                </div>
              )}
              <div className="row action-buttons">
                <button className="btn small" type="button" onClick={() => void pickWorkspace()} disabled={running}>
                  Arbeitsordner wechseln …
                </button>
                {status.container && (
                  <button
                    className="btn ghost small"
                    type="button"
                    disabled={running}
                    onClick={() => void window.jarvis.progStopContainer().then((r) => r.ok && r.value && setStatus(r.value))}
                  >
                    OpenHands stoppen
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="hint">Status wird geprüft …</div>
          )}

          <div className="action-card">
            <div className="action-head">NEUE AUFGABE</div>
            <div className="row action-buttons">
              {TEMPLATES.map((t) => (
                <button key={t.id} type="button" className={'btn small' + (templateId === t.id ? ' primary' : '')} onClick={() => pickTemplate(t.id)} disabled={running}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="hint">{TEMPLATES.find((t) => t.id === templateId)?.hint}</div>
            <div className="action-row">
              <span>Projektordner</span>
              <input
                className="input"
                value={project}
                disabled={running}
                onChange={(e) => {
                  setProject(e.target.value);
                  setApproval(null);
                }}
              />
            </div>
            <textarea
              className="input action-text"
              value={task}
              disabled={running}
              rows={7}
              onChange={(e) => {
                setTask(e.target.value);
                setApproval(null);
              }}
            />
            {!approval && !running && (
              <div className="row action-buttons">
                <button className="btn primary small" type="button" onClick={() => void prepare()} disabled={!task.trim() || !project.trim()}>
                  Freigabe-Karte anzeigen
                </button>
              </div>
            )}
          </div>

          {approval && !running && (
            <div className="action-card">
              <div className="action-head">FREIGABE – BITTE PRÜFEN</div>
              <div className="action-row">
                <span>Aufgabe</span>
                <b>{approval.task}</b>
              </div>
              <div className="action-row">
                <span>Projektordner</span>
                <b>
                  {approval.workspace}\{approval.project}
                </b>
              </div>
              <div className="action-row">
                <span>Modell</span>
                <b>{approval.model}</b>
              </div>
              <div className="hint">
                OpenHands sieht nur diesen Arbeitsordner und veröffentlicht nichts. Ausgeführt wird erst, wenn du „Starten“ drückst.
              </div>
              <div className="row action-buttons">
                <button className="btn primary small" type="button" onClick={() => void start()}>
                  Starten
                </button>
                <button className="btn ghost small" type="button" onClick={() => setApproval(null)}>
                  Verwerfen
                </button>
              </div>
            </div>
          )}

          {running && (
            <div className="action-card">
              <div className="action-head">LÄUFT …</div>
              <div ref={logRef} className="hint" style={{ maxHeight: 160, overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                {lines.join('\n')}
              </div>
              <div className="row action-buttons">
                <button className="btn small" type="button" onClick={() => void window.jarvis.progCancel()}>
                  Lauf abbrechen
                </button>
              </div>
            </div>
          )}

          {result && (
            <div className="action-card">
              <div className="action-head">{result.ok ? '✔ FERTIG' : 'NICHT AUSGEFÜHRT'}</div>
              <div className="hint">{result.summary}</div>
              {result.files.length > 0 && (
                <>
                  <div className="action-row">
                    <span>Dateien</span>
                    <b>{result.files.length} erstellt/geändert</b>
                  </div>
                  <div className="hint" style={{ whiteSpace: 'pre-wrap' }}>
                    {result.files.slice(0, 30).join('\n')}
                    {result.files.length > 30 ? `\n… und ${result.files.length - 30} weitere` : ''}
                  </div>
                </>
              )}
              {result.logTail && (
                <div className="hint" style={{ whiteSpace: 'pre-wrap' }}>
                  Protokoll (Ausschnitt):{'\n'}
                  {result.logTail}
                </div>
              )}
              <div className="row action-buttons">
                <button className="btn primary small" type="button" onClick={() => void window.jarvis.progPreview(result.project).then((r) => !r.ok && setErr(r.error ?? 'Vorschau fehlgeschlagen.'))}>
                  Vorschau öffnen
                </button>
                <button className="btn small" type="button" onClick={() => void window.jarvis.progOpenFolder(result.project)}>
                  Ordner öffnen
                </button>
                {!result.ok && (
                  <button className="btn small" type="button" onClick={() => void prepare()}>
                    Erneut versuchen
                  </button>
                )}
              </div>
            </div>
          )}

          {err && <div className="hint warn">{err}</div>}

          <div className="action-card">
            <div className="action-head">PROGRAMMIERER 2.0 – OPENCODE, SUPERPOWERS, MCP</div>
            {p2 ? (
              <>
                <div className="hint">{p2.opencodeMessage}</div>
                <div className="hint">Engine-Wahl: {p2.engineChoice}</div>
                <div className="hint">Superpowers-Skills: {p2.skills.join(' · ')}</div>
                <div className="hint">MCP-Server: {p2.mcpServers.map((m) => `${m.label} – ${m.purpose}${m.limitNote ? ` (${m.limitNote})` : ''}`).join(' · ')}</div>
                <div className="hint">Projekt-Vorlagen: {p2.templates.map((t) => t.label).join(' · ')} · Konfiguration: {p2.configPath}</div>
                <div className="row action-buttons">
                  <button
                    className="btn small primary"
                    type="button"
                    disabled={!!p2Busy}
                    onClick={() => {
                      setP2Busy('Einrichtung läuft (Konfiguration + ggf. OpenCode-Installation über npm) …');
                      void window.jarvis.programmer2Setup().then((r) => {
                        setP2Busy('');
                        if (r.ok && r.value) setP2(r.value);
                        else setErr(r.error ?? 'Einrichtung fehlgeschlagen.');
                      });
                    }}
                  >
                    {p2.opencodeAvailable ? 'Konfiguration aktualisieren' : 'OpenCode einrichten'}
                  </button>
                </div>
                {p2Busy && <div className="hint">⏳ {p2Busy}</div>}
                <div className="row" style={{ marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
                  <input className="input" value={checkUrl} onChange={(e) => setCheckUrl(e.target.value)} placeholder="Webseite für Screenshot-Vergleich, z. B. file:///…/index.html" style={{ flex: '1 1 260px' }} />
                  <button
                    className="btn small"
                    type="button"
                    disabled={!!p2Busy || !checkUrl.trim()}
                    onClick={() => {
                      setP2Busy('Screenshot wird erstellt (Edge headless) …');
                      void window.jarvis.programmer2WebsiteCheck(checkUrl.trim()).then((r) => {
                        setP2Busy('');
                        setCheckMsg(r.ok && r.value ? r.value.message : (r.error ?? 'Website-Check fehlgeschlagen.'));
                      });
                    }}
                  >
                    📸 Website-Check
                  </button>
                </div>
                {checkMsg && <div className="hint">{checkMsg}</div>}
                <div className="hint">Website-Workflow: Referenz → Design → Seiten bauen → Screenshot-Vergleich → Freigabe → Deploy nur mit deiner Extra-Freigabe. Veröffentlicht wird nie automatisch.</div>
              </>
            ) : (
              <div className="hint">Programmierer-2.0-Status wird geprüft …</div>
            )}
          </div>

          <div className="action-card">
            <div className="action-head">MEINE PROJEKTE</div>
            {projects.length === 0 && <div className="hint">Noch keine Projekte im Arbeitsordner.</div>}
            {projects.map((p) => (
              <div key={p.name} className="action-row">
                <span>{p.name}</span>
                <b>{p.files} Dateien</b>
                <span className="row">
                  {p.hasIndex && (
                    <button className="btn small" type="button" onClick={() => void window.jarvis.progPreview(p.name).then((r) => !r.ok && setErr(r.error ?? 'Vorschau fehlgeschlagen.'))}>
                      Vorschau
                    </button>
                  )}
                  <button className="btn small" type="button" onClick={() => void window.jarvis.progOpenFolder(p.name)}>
                    Ordner
                  </button>
                  <button className="btn small" type="button" onClick={() => continueProject(p)} disabled={running}>
                    Weiterbearbeiten
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
