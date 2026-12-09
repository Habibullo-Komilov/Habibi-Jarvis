// 0.84: Prüfungs-Lernplan – anlegen (Datum, Themen, Uhrzeit), Tage ansehen, heute lernen, abhaken, Erinnerung, löschen (zwei Klicks).
import { useEffect, useState } from 'react';
import { dateText, studyProgress, studySummary, weekday, ymd, type StudyDraft, type StudyPlan } from '../../shared/studyPlan';

interface Props {
  /** Entwurf aus dem Sprachbefehl (Formular vorausgefüllt) */
  draft: StudyDraft | null;
  onStart: (kind: 'quiz' | 'exam', topic: string) => void;
  onChanged: (plan: StudyPlan | null) => void;
  onClose: () => void;
}

const KIND_LABEL = { lernen: 'Lernen', wiederholen: 'Wiederholen', probe: 'Probeprüfung' } as const;

export function StudyPanel({ draft, onStart, onChanged, onClose }: Props) {
  const today = ymd(new Date());
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState<boolean>(!!draft);
  const [exam, setExam] = useState(draft?.exam ?? '');
  const [title, setTitle] = useState(draft?.title ?? 'Prüfung');
  const [topics, setTopics] = useState((draft?.topics ?? []).join(', '));
  const [time, setTime] = useState(draft?.time ?? '18:00');
  const [remind, setRemind] = useState(true);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void window.jarvis.studyGet().then((r) => {
      setLoaded(true);
      if (r.ok && r.value) {
        setPlan(r.value.plan);
        if (!r.value.plan) setForm(true);
        if (r.value.moved) setMsg({ text: `${r.value.moved === 1 ? 'Ein verpasster Tag wurde' : `${r.value.moved} verpasste Tage wurden`} auf die nächsten Tage verteilt.`, ok: true });
      }
    });
  }, []);
  const update = (p: StudyPlan | null) => {
    setPlan(p);
    onChanged(p);
  };

  async function create() {
    setBusy(true);
    setMsg(null);
    const list = topics
      .split(/,|;|\n/)
      .map((t) => t.trim())
      .filter(Boolean);
    const r = await window.jarvis.studyCreate({ title, exam, topics: list, time }, remind);
    setBusy(false);
    if (!r.ok || !r.value) return setMsg({ text: r.error ?? 'Das hat nicht geklappt.', ok: false });
    update(r.value);
    setForm(false);
    setMsg({ text: studySummary(r.value, today), ok: true });
  }
  async function done(day: string) {
    const r = await window.jarvis.studyDone(day);
    if (r.ok && r.value) update(r.value);
    else setMsg({ text: r.error ?? 'Das hat nicht geklappt.', ok: false });
  }
  async function toggleRemind() {
    if (!plan) return;
    const r = await window.jarvis.studyRemind(!plan.remind);
    if (r.ok && r.value) update(r.value);
  }
  async function del() {
    if (!confirmDel) return setConfirmDel(true);
    const r = await window.jarvis.studyDelete();
    setConfirmDel(false);
    if (r.ok) {
      update(null);
      setForm(true);
      setMsg({ text: 'Lernplan und tägliche Erinnerung sind gelöscht.', ok: true });
    }
  }

  const prog = plan ? studyProgress(plan, today) : null;
  const todayDay = plan?.days.find((d) => d.date === today) ?? null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Lernplan">
      <div className="modal transfer-panel study-panel">
        <div className="modal-head">
          <strong>📅 Prüfungs-Lernplan</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {msg && <p className={'hint ' + (msg.ok ? 'ok-text' : 'warn')}>{msg.text}</p>}
          {!loaded && <p className="muted">⏳</p>}
          {loaded && form && (
            <div className="study-form">
              <label className="field-label">Wofür?</label>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <input className="input" style={{ flex: '1 1 140px' }} value={title} maxLength={40} aria-label="Bezeichnung" onChange={(e) => setTitle(e.target.value)} />
                <label className="row" style={{ gap: 6 }}>
                  am <input className="input" type="date" value={exam} min={today} aria-label="Prüfungsdatum" onChange={(e) => setExam(e.target.value)} />
                </label>
              </div>
              <label className="field-label">Themen (mit Komma getrennt – leer lassen: typische Ausbildungsthemen, deine schwachen zuerst)</label>
              <textarea className="input" rows={3} maxLength={1200} value={topics} placeholder="z. B. Anatomie, Hygiene, Pflegeprozess, Dekubitusprophylaxe" aria-label="Themen" onChange={(e) => setTopics(e.target.value)} />
              <label className="check">
                <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} /> Jeden Tag erinnern um{' '}
                <input className="input" type="time" value={time} style={{ width: 110 }} aria-label="Uhrzeit" onChange={(e) => setTime(e.target.value || '18:00')} />
              </label>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn primary" type="button" disabled={busy || !exam || exam <= today} onClick={() => void create()}>
                  {busy ? '⏳' : plan ? 'Neuen Plan erstellen (ersetzt den alten)' : 'Lernplan erstellen'}
                </button>
                {plan && (
                  <button className="btn ghost" type="button" onClick={() => setForm(false)}>
                    Abbrechen
                  </button>
                )}
              </div>
            </div>
          )}
          {loaded && !form && plan && prog && (
            <>
              <p>
                <b>
                  {plan.title} am {dateText(plan.exam)}
                </b>{' '}
                – {plan.exam > today ? `noch ${prog.daysLeft} ${prog.daysLeft === 1 ? 'Tag' : 'Tage'}` : plan.exam === today ? 'heute! Viel Erfolg!' : 'vorbei'} · {prog.done} von {prog.total} Lerntagen erledigt
              </p>
              <div style={{ height: 6, background: 'rgba(255,255,255,.1)', borderRadius: 3 }}>
                <div style={{ height: 6, width: `${Math.round((prog.done / Math.max(1, prog.total)) * 100)}%`, background: '#2ee66b', borderRadius: 3 }} />
              </div>
              {todayDay && (
                <div className="study-today" style={{ margin: '12px 0', padding: 10, border: '1px solid rgba(255,255,255,.15)', borderRadius: 8 }}>
                  <b>Heute:</b> {KIND_LABEL[todayDay.kind]} – {todayDay.topics.join(', ')}
                  <div className="row" style={{ marginTop: 8 }}>
                    {!todayDay.done ? (
                      <>
                        <button className="btn small primary" type="button" onClick={() => onStart(todayDay.kind === 'probe' ? 'exam' : 'quiz', todayDay.topics[0] ?? '')}>
                          Jetzt lernen
                        </button>
                        <button className="btn small" type="button" onClick={() => void done(today)}>
                          ✓ Erledigt
                        </button>
                      </>
                    ) : (
                      <span className="ok-text">✓ Heute erledigt – gut gemacht!</span>
                    )}
                  </div>
                </div>
              )}
              <div className="study-days" style={{ maxHeight: 260, overflowY: 'auto', paddingRight: 14 }}>
                {plan.days.map((d) => (
                  <div
                    key={d.date}
                    style={{ display: 'flex', gap: 8, padding: '4px 0', opacity: d.date < today && !d.done ? 0.55 : 1, fontWeight: d.date === today ? 700 : 400 }}
                  >
                    <span style={{ width: 120 }}>
                      {weekday(d.date).slice(0, 2)}, {dateText(d.date)}
                    </span>
                    <span style={{ width: 110 }} className="muted">
                      {KIND_LABEL[d.kind]}
                    </span>
                    <span style={{ flex: 1 }}>{d.topics.join(', ')}</span>
                    <span>{d.done ? '✓' : d.missed ? 'verpasst' : ''}</span>
                  </div>
                ))}
              </div>
              <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                <button className="btn small" type="button" onClick={() => void toggleRemind()}>
                  {plan.remind ? `🔔 Erinnerung ${plan.time} – ausschalten` : '🔕 Erinnerung einschalten'}
                </button>
                <button className="btn small" type="button" onClick={() => setForm(true)}>
                  Neuer Plan
                </button>
                <button className={'btn small' + (confirmDel ? ' danger' : ' ghost')} type="button" onClick={() => void del()}>
                  {confirmDel ? 'Wirklich löschen?' : 'Plan löschen'}
                </button>
              </div>
            </>
          )}
          <p className="hint">Jeder 7. Tag ist ein Wiederholungstag, am letzten Tag vor der Prüfung gibt es eine Probeprüfung. Verpasste Tage verteilt Jarvis automatisch neu.</p>
        </div>
      </div>
    </div>
  );
}
