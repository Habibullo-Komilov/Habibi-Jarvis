// 1.3.0 (Phase 8, Gruppe D): Content-Pipeline – Ideen in drei Säulen,
// ehrliche Status-Schritte ohne Sprünge und Zahlen nur aus echten,
// eingetragenen Metriken. Es werden keine Zahlen erfunden: ohne Daten
// steht „keine Daten“ da.
import { useMemo, useState } from 'react';
import {
  PILLAR_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
  advanceIdea,
  honestNumbers,
  ideaFromTopic,
  nextContentStep,
  pipelineBoard,
  type ContentIdea,
  type Pillar,
} from '../../shared/contentPipeline';

export interface ContentPanelProps {
  initialIdeas?: ContentIdea[];
  /** Meldet jede Änderung nach außen (z. B. zum Speichern) – optional. */
  onIdeasChange?: (ideas: ContentIdea[]) => void;
}

function nextStatus(idea: ContentIdea): ContentIdea['status'] | null {
  const idx = STATUS_ORDER.indexOf(idea.status);
  return idx >= 0 && idx < STATUS_ORDER.length - 1 ? STATUS_ORDER[idx + 1]! : null;
}

export function ContentPanel({ initialIdeas, onIdeasChange }: ContentPanelProps) {
  const [ideas, setIdeas] = useState<ContentIdea[]>(initialIdeas ?? []);
  const [topic, setTopic] = useState('');
  const [pillar, setPillar] = useState<Pillar>('zukunft');
  const [message, setMessage] = useState('');
  const [lastHashtags, setLastHashtags] = useState<string[]>([]);
  // Eingaben pro Idee (Datum, Link, echte Zahlen) – leer heißt: nichts erfunden.
  const [drafts, setDrafts] = useState<Record<string, { plannedAt: string; linkUrl: string; views: string; likes: string; comments: string }>>({});

  const board = useMemo(() => pipelineBoard(ideas), [ideas]);
  const numbers = useMemo(() => honestNumbers(ideas), [ideas]);
  const nextStep = useMemo(() => nextContentStep(ideas), [ideas]);

  const update = (next: ContentIdea[]) => {
    setIdeas(next);
    onIdeasChange?.(next);
  };

  const draftFor = (id: string) => drafts[id] ?? { plannedAt: '', linkUrl: '', views: '', likes: '', comments: '' };
  const setDraft = (id: string, patch: Partial<ReturnType<typeof draftFor>>) =>
    setDrafts((d) => ({ ...d, [id]: { ...draftFor(id), ...patch } }));

  const addIdea = () => {
    try {
      const draft = ideaFromTopic(topic, pillar);
      const id = ideas.some((i) => i.id === draft.idea.id) ? `${draft.idea.id}-${ideas.length + 1}` : draft.idea.id;
      update([...ideas, { ...draft.idea, id }]);
      setLastHashtags(draft.hashtags);
      setMessage(`${draft.note} Hook-Vorschlag: „${draft.hookSuggestion}“`);
      setTopic('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Idee konnte nicht angelegt werden.');
    }
  };

  /** Trägt Datum/Link/Zahlen aus den Eingaben in die Idee ein (nur echte Eingaben). */
  const applyDraft = (idea: ContentIdea): ContentIdea => {
    const d = draftFor(idea.id);
    const num = (v: string): number | undefined => {
      const n = Number(v);
      return v.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined;
    };
    const metrics = { ...idea.metrics };
    const views = num(d.views);
    const likes = num(d.likes);
    const comments = num(d.comments);
    if (views !== undefined) metrics.views = views;
    if (likes !== undefined) metrics.likes = likes;
    if (comments !== undefined) metrics.comments = comments;
    return {
      ...idea,
      plannedAt: d.plannedAt.trim() ? d.plannedAt.trim() : idea.plannedAt,
      links: d.linkUrl.trim() ? [...(idea.links ?? []), { platform: 'link', url: d.linkUrl.trim() }] : idea.links,
      metrics: Object.keys(metrics).length ? metrics : idea.metrics,
    };
  };

  const advance = (idea: ContentIdea) => {
    const to = nextStatus(idea);
    if (!to) return setMessage(`„${idea.title}“ ist schon gepostet – weiter geht es nicht.`);
    const prepared = applyDraft(idea);
    const result = advanceIdea(prepared, to);
    if (result.ok) {
      update(ideas.map((i) => (i.id === idea.id ? result.idea : i)));
      setMessage(result.note);
    } else {
      // Ehrliche Ablehnung: Idee bleibt unverändert, Grund wird gezeigt.
      update(ideas.map((i) => (i.id === idea.id ? prepared : i)));
      setMessage(result.reason);
    }
  };

  const saveNumbers = (idea: ContentIdea) => {
    update(ideas.map((i) => (i.id === idea.id ? applyDraft(i) : i)));
    setMessage(`Zahlen für „${idea.title}“ gespeichert – nur das, was du eingetragen hast.`);
  };

  return (
    <section>
      <h3>Content-Pipeline – deine Video-Ideen</h3>
      <p>
        <strong>Nächster Schritt:</strong> {nextStep}
      </p>
      <p>
        Ehrliche Zahlen: Aufrufe {numbers.views.label} · Likes {numbers.likes.label} · Kommentare {numbers.comments.label} · Gepostet:{' '}
        {numbers.postedCount} (mit Link: {numbers.postedWithLinks}) von {numbers.totalIdeas} Ideen. {numbers.note}
      </p>
      {message && <p role="status">{message}</p>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Neues Thema, z. B. Jarvis liest Texte vor" style={{ minWidth: 260 }} />
        <select value={pillar} onChange={(e) => setPillar(e.target.value as Pillar)}>
          {(Object.keys(PILLAR_LABELS) as Pillar[]).map((p) => (
            <option key={p} value={p}>
              {PILLAR_LABELS[p]}
            </option>
          ))}
        </select>
        <button type="button" onClick={addIdea}>
          Idee anlegen
        </button>
      </div>
      {lastHashtags.length > 0 && <p>Hashtag-Vorschlag (max. 5): {lastHashtags.join(' ')}</p>}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
        {board.columns.map((col) => (
          <div key={col.status} style={{ minWidth: 220, flex: '1 1 220px' }}>
            <h4>
              {col.label} ({col.count})
            </h4>
            {col.ideas.length === 0 && <p>Leer.</p>}
            {col.ideas.map((idea) => {
              const d = draftFor(idea.id);
              const to = nextStatus(idea);
              return (
                <article key={idea.id} style={{ border: '1px solid currentColor', padding: 8, marginBottom: 8 }}>
                  <strong>{idea.title}</strong>
                  <br />
                  Säule: {PILLAR_LABELS[idea.pillar]}
                  {idea.hook && (
                    <>
                      <br />
                      Hook: {idea.hook}
                    </>
                  )}
                  {idea.plannedAt && (
                    <>
                      <br />
                      Geplant: {idea.plannedAt}
                    </>
                  )}
                  {idea.links?.map((l) => (
                    <div key={l.url}>
                      <a href={l.url} target="_blank" rel="noreferrer">
                        {l.platform}: {l.url}
                      </a>
                    </div>
                  ))}
                  {idea.status === 'gepostet' && (
                    <div>
                      Aufrufe: {idea.metrics?.views ?? 'keine Daten'} · Likes: {idea.metrics?.likes ?? 'keine Daten'} · Kommentare:{' '}
                      {idea.metrics?.comments ?? 'keine Daten'}
                    </div>
                  )}
                  {idea.status === 'video' && (
                    <label style={{ display: 'block' }}>
                      Datum: <input type="date" value={d.plannedAt} onChange={(e) => setDraft(idea.id, { plannedAt: e.target.value })} />
                    </label>
                  )}
                  {idea.status === 'geplant' && (
                    <label style={{ display: 'block' }}>
                      Echter Link: <input value={d.linkUrl} onChange={(e) => setDraft(idea.id, { linkUrl: e.target.value })} placeholder="https://…" />
                    </label>
                  )}
                  {idea.status === 'gepostet' && (
                    <div>
                      <label>
                        Aufrufe <input inputMode="numeric" value={d.views} onChange={(e) => setDraft(idea.id, { views: e.target.value })} style={{ width: 70 }} />
                      </label>{' '}
                      <label>
                        Likes <input inputMode="numeric" value={d.likes} onChange={(e) => setDraft(idea.id, { likes: e.target.value })} style={{ width: 60 }} />
                      </label>{' '}
                      <label>
                        Kommentare{' '}
                        <input inputMode="numeric" value={d.comments} onChange={(e) => setDraft(idea.id, { comments: e.target.value })} style={{ width: 60 }} />
                      </label>{' '}
                      <button type="button" onClick={() => saveNumbers(idea)}>
                        Zahlen speichern
                      </button>
                    </div>
                  )}
                  {to && (
                    <button type="button" onClick={() => advance(idea)} style={{ marginTop: 6 }}>
                      Weiter zu „{STATUS_LABELS[to]}“
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        ))}
      </div>
      <p>Status geht nur Schritt für Schritt: Idee → Skript → Video → Geplant → Gepostet. Kein Sprung, keine erfundenen Zahlen.</p>
    </section>
  );
}
