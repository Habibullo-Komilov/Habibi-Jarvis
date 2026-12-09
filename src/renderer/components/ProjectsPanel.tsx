// 0.61: Projekt-Bibliothek – alle GitHub-Links des Inhabers mit Einordnung; Klick öffnet die Seite im Browser.
import { useMemo, useState } from 'react';
import { githubUrl, PROJECTS, STATUS_LABEL, type ProjectStatus } from '../../shared/projects';

const ORDER: ProjectStatus[] = ['drin', 'geplant', 'info', 'nein'];

export function ProjectsPanel({ onClose, onOpen }: { onClose: () => void; onOpen: (url: string) => void }) {
  const [filter, setFilter] = useState<ProjectStatus | 'alle'>('alle');
  const [q, setQ] = useState('');
  const list = useMemo(
    () =>
      PROJECTS.filter((p) => (filter === 'alle' || p.status === filter) && (!q.trim() || `${p.repo} ${p.what} ${p.note}`.toLowerCase().includes(q.toLowerCase()))).sort(
        (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)
      ),
    [filter, q]
  );
  const count = (s: ProjectStatus) => PROJECTS.filter((p) => p.status === s).length;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Projekt-Bibliothek">
      <div className="modal projects-panel">
        <div className="modal-head">
          <div>
            <strong>📚 PROJEKT-BIBLIOTHEK</strong>
            <div className="hint">Deine {PROJECTS.length} GitHub-Links. Gute Ideen baut Jarvis in eigenem Code nach – fremde Programme werden nicht ausgeführt.</div>
          </div>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="projects-filter">
          <button type="button" className={filter === 'alle' ? 'active' : ''} onClick={() => setFilter('alle')}>
            Alle ({PROJECTS.length})
          </button>
          {ORDER.map((s) => (
            <button key={s} type="button" className={`st-${s}` + (filter === s ? ' active' : '')} onClick={() => setFilter(s)}>
              {STATUS_LABEL[s]} ({count(s)})
            </button>
          ))}
          <input className="input" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="modal-body projects-list">
          {list.map((p) => (
            <div key={p.repo} className={`project st-${p.status}`}>
              <div>
                <b>{p.repo}</b>
                <small>{p.what}</small>
                <span>{p.note}</span>
              </div>
              <span className="project-badge">{STATUS_LABEL[p.status]}</span>
              <button className="btn small" type="button" onClick={() => onOpen(githubUrl(p.repo))} title="Seite auf GitHub öffnen">
                Öffnen
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
