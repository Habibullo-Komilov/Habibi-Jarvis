// 0.53: Ausbildungs-Zentrum – Lernen für die Pflegeausbildung.
// Quiz (Stimme oder Klick), Karteikarten mit Lernkartei, Fallbeispiele, Pflegeplanung üben, Prüfungsmodus, Lernstand.
// Regeln: keine Dosierungen, keine echten Patientendaten, mit Lehrbuch/Praxisanleitung abgleichen.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import {
  addCards,
  anonymize,
  dueCards,
  EMPTY_STATS,
  gradeCard,
  parseAnswerLetter,
  parseLearnVoice,
  PFK_TOPICS,
  PLAN_STEPS,
  recordAnswer,
  speakQuestion,
  suggestText,
  weakTopics,
  type CaseStudy,
  type Feedback,
  type LearnKind,
  type LearnStats,
  type QuizItem,
  type SavedCard
} from '../../shared/learn';
import { LEARN_HINT } from '../../shared/learnSources';
import { linksFor, LINKS_CHECKED } from '../../shared/learnLinks';

export interface LearnStart {
  kind: LearnKind;
  topic: string;
  nonce: number;
}
/** Sprach-Eingabe ans Lern-Fenster: true = verbraucht */
export type LearnVoiceHandler = (text: string, isCommand: boolean) => boolean;

type Tab = 'home' | 'quiz' | 'cards' | 'case' | 'plan' | 'basics';
const L = ['A', 'B', 'C', 'D'];

type Topic = { title: string; subtitle: string; symptoms: string[]; warningSigns: string[]; learning: string[] };
const TOPICS: Topic[] = [
  {
    title: 'Atemnot',
    subtitle: 'Grundlagen für Pflege und Rettungsdienst',
    symptoms: ['Kurzatmigkeit', 'Schnelle Atmung', 'Zyanose (Blaufärbung)', 'Unruhe'],
    warningSigns: ['Akute schwere Atemnot', 'Blaufärbung von Lippen oder Haut', 'Bewusstseinsstörung', 'Kann nicht mehr sprechen'],
    learning: ['ABCDE-Schema anwenden', 'Sauerstoffsättigung bewerten', 'Atmung, Aussehen und Sprache beobachten']
  },
  {
    title: 'Brustschmerz',
    subtitle: 'Differenzierung und sichere Ersteinschätzung',
    symptoms: ['Druck oder Enge', 'Ausstrahlung', 'Schweiß', 'Übelkeit'],
    warningSigns: ['Starke oder neu auftretende Beschwerden', 'Kalter Schweiß', 'Bewusstlosigkeit', 'Zusammenbruch'],
    learning: ['Leitlinienorientiert notfallmedizinisch denken', 'Zeitkritische Ursachen nicht ausschließen', 'Bei Verdacht 112 informieren']
  },
  {
    title: 'Bewusstseinsstörung',
    subtitle: 'Ursachenlehre und systematische Untersuchung',
    symptoms: ['Verwirrtheit', 'Somnolenz (Schläfrigkeit)', 'Orientierungsverlust', 'Nichtreaktivität'],
    warningSigns: ['Keine normale Reaktion', 'Keine sichere Atmung', 'Krampfanfall', 'Starke Kopfverletzung'],
    learning: ['Bewusstsein und Atemweg prüfen', 'AVPU-Schema anwenden', 'Blutzucker nur nach entsprechender Ausbildung messen']
  },
  {
    title: 'Neurologie',
    subtitle: 'Schlaganfallzeichen und neurologische Prüfung',
    symptoms: ['Hängender Mundwinkel', 'Armheben ungleich', 'Sprachstörung', 'Schwindel'],
    warningSigns: ['Plötzliche Gesichtslähmung', 'Plötzliche Sprachstörung', 'Akute halbseitige Schwäche', 'Starker Kopfschmerz'],
    learning: ['FAST-Test kennen', 'Symptombeginn dokumentieren', 'Zeitkritische Zustände sofort eskalieren']
  },
  {
    title: 'Infektionskrankheiten',
    subtitle: 'Anzeichen, Verlauf und Hygieneschutz',
    symptoms: ['Fieber', 'Husten', 'Müdigkeit', 'Gelenk- oder Muskelschmerz'],
    warningSigns: ['Benommenheit', 'Atemnot', 'Austrocknung', 'Hautausschlag mit Kreislaufzeichen'],
    learning: ['Infektionsschutz beachten', 'Vitalwerte regelmäßig erfassen', 'Warnzeichen nach Leitlinie prüfen']
  },
  {
    title: 'Erste Hilfe',
    subtitle: 'Sicher reagieren bis professionelle Hilfe eintrifft',
    symptoms: ['Bewusstlosigkeit', 'Verletzung', 'Verbrühung', 'Blutung'],
    warningSigns: ['Keine normale Atmung', 'Starke Blutung', 'Herz-Kreislauf-Stillstand', 'Akute Lebensgefahr'],
    learning: ['Eigene Sicherheit prüfen', '112 verständigen', 'Nur Reanimationsschritte anwenden, die fachlich geprüft sind']
  }
];
const BASIC_QUIZ = [
  { q: 'Was ist bei akuter schwerer Atemnot richtig?', a: ['Notruf bzw. Arzt verständigen, Oberkörper hoch lagern, bei der Person bleiben', 'Flach hinlegen und die Beine hochlagern', 'In einer Stunde noch einmal nachsehen'], correct: 0 },
  { q: 'Welche Beschreibung passt zu einem Warnzeichen?', a: ['Leichte Müdigkeit nach dem Mittagessen', 'Plötzlich, neu und stark – z. B. Sprachstörung oder Atemnot', 'Seit Jahren bekannte, unveränderte Beschwerden'], correct: 1 },
  { q: 'Was prüfst du bei einer Bewusstseinsstörung zuerst?', a: ['Den Blutdruck am anderen Arm', 'Ob die Person etwas trinken möchte', 'Ansprechbarkeit und Atmung'], correct: 2 },
  { q: 'Wofür steht das „T“ im FAST-Test?', a: ['Time – Zeit: sofort handeln, Beginn notieren', 'Temperatur messen', 'Tabletten kontrollieren'], correct: 0 }
];

interface QuizState {
  items: QuizItem[];
  idx: number;
  chosen: number | null;
  score: number;
  exam: boolean;
  topic: string;
  done: boolean;
  wrongTopics: string[];
}
interface DeckState {
  cards: SavedCard[];
  idx: number;
  flipped: boolean;
  knew: number;
  total: number;
  repeated: Set<string>;
}
interface CaseState {
  kind: 'case' | 'plan';
  topic: string;
  fall: CaseStudy;
  answers: string[];
  focus: number;
  feedback: Feedback | null;
}

export function LearningPanel({ onClose, start, say, voiceRef, onDictation, onFirstAid }: { onClose: () => void; start: LearnStart | null; say: (text: string) => void; voiceRef: MutableRefObject<LearnVoiceHandler | null>; onDictation?: (on: boolean) => void; onFirstAid?: () => void }) {
  const [tab, setTab] = useState<Tab>('home');
  const [stats, setStats] = useState<LearnStats>(EMPTY_STATS);
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  /** 0.77: Quelle des zuletzt erstellten Lernmaterials (Lexikon) */
  const [source, setSource] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [deck, setDeck] = useState<DeckState | null>(null);
  const [cs, setCs] = useState<CaseState | null>(null);
  const [basic, setBasic] = useState({ topic: 0, q: 0, chosen: null as number | null, score: 0 });
  const startedNonce = useRef(0);
  const loaded = useRef(false);

  useEffect(() => {
    void window.jarvis.learnGet().then((r) => {
      if (r.ok && r.value) setStats(r.value);
      loaded.current = true;
    });
  }, []);

  const saveStats = (next: LearnStats) => {
    statsRef.current = next;
    setStats(next);
    void window.jarvis.learnSave(next);
  };

  // ---------- Erstellen ----------
  async function make(kind: 'quiz' | 'exam' | 'cards' | 'case' | 'plan', t: string) {
    if (busy) return;
    const clean = anonymize(t.trim());
    if (clean.changed) setNotice('Ich habe einen Namen bzw. ein Datum aus dem Thema entfernt – denk an die Schweigepflicht.');
    const what = { quiz: 'das Quiz', exam: 'die Probeprüfung', cards: 'die Karteikarten', case: 'das Fallbeispiel', plan: 'den Fall für die Pflegeplanung' }[kind];
    setError(null);
    setBusy(`Ich bereite ${what}${clean.text ? ` zu ${clean.text}` : ''} vor …`);
    say(`Gern. Ich bereite ${what}${clean.text ? ` zu ${clean.text}` : ''} vor.`);
    const r = await window.jarvis.learnMake(kind, clean.text).catch((e) => ({ ok: false as const, error: String(e) }));
    setBusy(null);
    if (!r.ok || !('value' in r) || !r.value) {
      const msg = ('error' in r && r.error) || 'Das hat nicht geklappt.';
      setError(msg);
      say(msg);
      return;
    }
    const v = r.value;
    setSource(v.source ?? null);
    if ((kind === 'quiz' || kind === 'exam') && v.quiz?.length) {
      setQuiz({ items: v.quiz, idx: 0, chosen: null, score: 0, exam: kind === 'exam', topic: v.topic, done: false, wrongTopics: [] });
      setTab('quiz');
      say(speakQuestion(v.quiz[0], 1, v.quiz.length));
    } else if (kind === 'cards' && v.cards?.length) {
      const { stats: next, added } = addCards(statsRef.current, v.topic, v.cards);
      saveStats(next);
      const session = added.length ? added : next.cards.filter((c) => c.topic === v.topic).slice(-v.cards.length);
      setDeck({ cards: session, idx: 0, flipped: false, knew: 0, total: session.length, repeated: new Set() });
      setTab('cards');
      say(`${session.length} Karteikarten sind fertig. Erste Karte: ${session[0].front}`);
    } else if ((kind === 'case' || kind === 'plan') && v.fall) {
      const n = kind === 'plan' ? PLAN_STEPS.length : v.fall.questions.length;
      setCs({ kind, topic: v.topic, fall: v.fall, answers: Array(n).fill(''), focus: 0, feedback: null });
      setTab(kind);
      say(kind === 'plan' ? 'Der Fall ist da. Lies ihn in Ruhe und schreib deine Pflegeplanung Schritt für Schritt.' : 'Das Fallbeispiel ist da. Lies es in Ruhe und beantworte die Fragen.');
    }
  }

  function startReview() {
    const due = dueCards(statsRef.current);
    if (!due.length) {
      const m = 'Gerade ist keine Karteikarte fällig. Sag zum Beispiel: Mach mir Karteikarten zur Hygiene.';
      setNotice(m);
      say(m);
      setTab('home');
      return;
    }
    const session = due.slice(0, 20);
    setDeck({ cards: session, idx: 0, flipped: false, knew: 0, total: session.length, repeated: new Set() });
    setTab('cards');
    say(`${session.length === 1 ? 'Eine Karte ist' : `${session.length} Karten sind`} fällig. Erste Karte: ${session[0].front}`);
  }

  // Start per Sprachbefehl
  useEffect(() => {
    if (!start || start.nonce === startedNonce.current) return;
    startedNonce.current = start.nonce;
    const go = () => {
      if (start.kind === 'suggest') {
        setTab('home');
        say(suggestText(statsRef.current).text);
      } else if (start.kind === 'review') startReview();
      else void make(start.kind, start.topic);
    };
    // Lernstand erst laden (für Vorschlag und Wiederholung)
    if (loaded.current) go();
    else void window.jarvis.learnGet().then((r) => {
      if (r.ok && r.value) {
        statsRef.current = r.value;
        setStats(r.value);
      }
      loaded.current = true;
      go();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  // ---------- Quiz ----------
  function answerQuiz(i: number) {
    if (!quiz || quiz.chosen !== null || quiz.done) return;
    const item = quiz.items[quiz.idx];
    const right = i === item.correct;
    saveStats(recordAnswer(statsRef.current, quiz.exam ? item.topic : quiz.topic, right));
    setQuiz({ ...quiz, chosen: i, score: quiz.score + (right ? 1 : 0), wrongTopics: right ? quiz.wrongTopics : [...quiz.wrongTopics, item.topic] });
    say(right ? `Richtig. ${item.why}` : `Leider nicht. Richtig ist ${L[item.correct]}: ${item.options[item.correct]}. ${item.why}`);
  }
  function nextQuiz() {
    if (!quiz || quiz.chosen === null) return;
    if (quiz.idx + 1 < quiz.items.length) {
      setQuiz({ ...quiz, idx: quiz.idx + 1, chosen: null });
      say(speakQuestion(quiz.items[quiz.idx + 1], quiz.idx + 2, quiz.items.length));
    } else {
      setQuiz({ ...quiz, done: true });
      const weak = [...new Set(quiz.wrongTopics)];
      say(
        `Fertig. Du hast ${quiz.score} von ${quiz.items.length} richtig.` +
          (weak.length ? ` Wiederholen solltest du ${weak.slice(0, 2).join(' und ')}.` : quiz.score === quiz.items.length ? ' Alles richtig, stark!' : '')
      );
    }
  }

  // ---------- Karteikarten ----------
  function flip() {
    if (!deck || deck.flipped) return;
    setDeck({ ...deck, flipped: true });
    say(deck.cards[deck.idx].back);
  }
  function gradeDeck(knew: boolean) {
    if (!deck) return;
    const c = deck.cards[deck.idx];
    const graded = gradeCard(c, knew);
    saveStats({ ...statsRef.current, cards: statsRef.current.cards.map((x) => (x.id === c.id ? graded : x)) });
    let cards = deck.cards;
    const repeated = new Set(deck.repeated);
    if (!knew && !repeated.has(c.id)) {
      repeated.add(c.id);
      cards = [...cards, graded];
    }
    const idx = deck.idx + 1;
    setDeck({ ...deck, cards, idx, flipped: false, knew: deck.knew + (knew ? 1 : 0), repeated });
    if (idx < cards.length) say(cards[idx].front);
    else say(`Fertig. Du wusstest ${deck.knew + (knew ? 1 : 0)} von ${deck.total} Karten.`);
  }

  // ---------- Fallbeispiel / Pflegeplanung ----------
  async function grade() {
    if (!cs || busy) return;
    const cleaned = cs.answers.map((a) => anonymize(a));
    if (cleaned.some((c) => c.changed)) setNotice('Ich habe Namen oder Geburtsdaten aus deinen Antworten entfernt – bitte nur ausgedachte oder anonyme Angaben (Schweigepflicht).');
    const answers = cleaned.map((c) => c.text);
    if (answers.every((a) => !a.trim())) {
      setError('Schreib zuerst wenigstens eine Antwort.');
      return;
    }
    setError(null);
    setBusy('Ich schaue mir deine Antworten an …');
    say('Ich schaue mir deine Antworten an.');
    const r = await window.jarvis.learnGrade(cs.kind, cs.fall.story, cs.fall.questions, answers).catch((e) => ({ ok: false as const, error: String(e) }));
    setBusy(null);
    if (!r.ok || !('value' in r) || !r.value) {
      const msg = ('error' in r && r.error) || 'Das hat nicht geklappt.';
      setError(msg);
      say(msg);
      return;
    }
    const fb = r.value;
    setCs({ ...cs, answers, feedback: fb });
    if (fb.of) saveStats(recordAnswer(statsRef.current, cs.kind === 'plan' ? 'Pflegeprozess' : cs.topic, fb.got / fb.of >= 0.6));
    const pts = fb.got % 1 ? String(fb.got).replace('.', ',') : String(fb.got);
    say(`${fb.of ? `Du hast ${pts} von ${fb.of} Punkten.` : 'Hier ist meine Rückmeldung.'} ${fb.tip} Die Einzelheiten stehen im Fenster.`);
  }

  // ---------- Sprache ----------
  voiceRef.current = (text, isCommand) => {
    if (busy) return false;
    const v = parseLearnVoice(text);
    if (tab === 'quiz' && quiz && !quiz.done) {
      if (quiz.chosen === null) {
        const a = parseAnswerLetter(text);
        if (a !== null) {
          answerQuiz(a);
          return true;
        }
      } else if (v === 'next') {
        nextQuiz();
        return true;
      }
      if (v === 'repeat') {
        say(speakQuestion(quiz.items[quiz.idx], quiz.idx + 1, quiz.items.length));
        return true;
      }
    }
    if (tab === 'cards' && deck && deck.idx < deck.cards.length) {
      if (v === 'flip') {
        flip();
        return true;
      }
      if (v === 'knew' || v === 'again') {
        gradeDeck(v === 'knew');
        return true;
      }
      if (v === 'repeat') {
        say(deck.flipped ? deck.cards[deck.idx].back : deck.cards[deck.idx].front);
        return true;
      }
    }
    // Diktat ins gerade gewählte Antwortfeld (nie automatisch abschicken)
    if ((tab === 'case' || tab === 'plan') && cs && !cs.feedback && !isCommand && text.trim().split(/\s+/).length >= 3) {
      const answers = [...cs.answers];
      answers[cs.focus] = (answers[cs.focus] ? answers[cs.focus] + ' ' : '') + text.trim();
      setCs({ ...cs, answers });
      return true;
    }
    return false;
  };
  useEffect(() => () => {
    voiceRef.current = null;
  }, [voiceRef]);
  // 0.53.1: Diktat nur, solange ein Antwortfeld offen ist (nie abschicken)
  const dictating = (tab === 'case' || tab === 'plan') && !!cs && cs.kind === tab && !cs.feedback && !busy;
  useEffect(() => {
    onDictation?.(dictating);
    return () => onDictation?.(false);
  }, [dictating, onDictation]);

  // ---------- Anzeige ----------
  const weak = weakTopics(stats);
  const due = dueCards(stats).length;
  const sugg = suggestText(stats);
  const t = topic.trim();

  const tabs: [Tab, string][] = [
    ['home', 'Übersicht'],
    ['quiz', quiz?.exam ? 'Prüfung' : 'Quiz'],
    ['cards', 'Karteikarten'],
    ['case', 'Fallbeispiel'],
    ['plan', 'Pflegeplanung'],
    ['basics', 'Grundlagen']
  ];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Ausbildungs-Lernbereich">
      <div className="modal learning-panel">
        <div className="modal-head">
          <div>
            <strong>AUSBILDUNGS-ZENTRUM</strong>
            <div className="learning-disclaimer">Lernhilfe · mit Lehrbuch und Praxisanleitung abgleichen · keine Dosierungen · keine echten Patientendaten · ersetzt nie den Notruf</div>
          </div>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="learn-tabs" role="tablist">
          {tabs.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="modal-body learn-body">
          {busy && <div className="learn-busy">⏳ {busy}</div>}
          {error && <div className="learn-error">{error}</div>}
          {notice && (
            <div className="learn-notice" onClick={() => setNotice(null)}>
              {notice}
            </div>
          )}

          {tab === 'home' && (
            <section className="learn-home">
              <div className="learn-suggest">
                <h3>Vorschlag für heute</h3>
                <p>{sugg.text}</p>
              </div>
              <div className="learn-start">
                <label>
                  Thema
                  <input list="pfk-topics" value={topic} placeholder="z. B. Dekubitusprophylaxe" maxLength={60} onChange={(e) => setTopic(e.target.value)} />
                </label>
                <datalist id="pfk-topics">
                  {PFK_TOPICS.map((x) => (
                    <option key={x} value={x} />
                  ))}
                </datalist>
                <div className="learn-chips">
                  {[...new Set([...sugg.topics, ...PFK_TOPICS.slice(0, 8)])].slice(0, 9).map((x) => (
                    <button key={x} type="button" className={t === x ? 'active' : ''} onClick={() => setTopic(x)}>
                      {x}
                    </button>
                  ))}
                </div>
                <div className="learn-actions">
                  <button className="btn primary" type="button" disabled={!!busy} onClick={() => void make('quiz', t)}>
                    Quiz (5 Fragen)
                  </button>
                  <button className="btn" type="button" disabled={!!busy} onClick={() => void make('cards', t)}>
                    Karteikarten
                  </button>
                  <button className="btn" type="button" disabled={!!busy} onClick={() => void make('case', t)}>
                    Fallbeispiel
                  </button>
                  <button className="btn" type="button" disabled={!!busy} onClick={() => void make('plan', t)}>
                    Pflegeplanung üben
                  </button>
                  <button className="btn" type="button" disabled={!!busy} onClick={() => void make('exam', t)}>
                    Probeprüfung (10 Fragen)
                  </button>
                  <button className="btn" type="button" disabled={!due} onClick={startReview}>
                    Fällige Karten wiederholen ({due})
                  </button>
                </div>
                {onFirstAid && (
                  <div className="learn-actions">
                    <button className="btn" type="button" onClick={onFirstAid}>
                      🩹 Erste-Hilfe-Karten (Entwurf)
                    </button>
                  </div>
                )}
                {linksFor(t).length > 0 && (
                  <div className="learn-links">
                    <strong>Zum Nachlesen – geprüfte Seiten (Stand {LINKS_CHECKED}):</strong>
                    <ul>
                      {linksFor(t).map((l) => (
                        <li key={l.url}>
                          <button className="link" type="button" onClick={() => void window.jarvis.safeOpen(l.url)}>
                            {l.title}
                          </button>{' '}
                          <small className="muted">– {l.source}</small>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <small className="learn-hint">Ohne Thema mischt die Probeprüfung vier Ausbildungsthemen. Per Stimme: „Frag mich ab zu Diabetes“, „Karteikarten wiederholen“, „Was soll ich heute lernen?“</small>
              </div>
              <div className="learn-stats">
                <h3>Lernstand</h3>
                {Object.keys(stats.topics).length === 0 ? (
                  <p className="muted">Noch nichts geübt. Der Lernstand bleibt nur auf diesem PC.</p>
                ) : (
                  <ul>
                    {Object.entries(stats.topics)
                      .sort((a, b) => (a[1].last < b[1].last ? 1 : -1))
                      .slice(0, 12)
                      .map(([k, v]) => {
                        const total = v.right + v.wrong;
                        const pct = Math.round((v.right / Math.max(1, total)) * 100);
                        return (
                          <li key={k} className={weak.some((w) => w.topic === k) ? 'weak' : ''}>
                            <span>{k}</span>
                            <span className="bar">
                              <i style={{ width: `${pct}%` }} />
                            </span>
                            <span>
                              {pct} % · {total}
                            </span>
                          </li>
                        );
                      })}
                  </ul>
                )}
                <p className="muted">Karteikarten gespeichert: {stats.cards.length} · fällig: {due}</p>
              </div>
            </section>
          )}

          {tab === 'quiz' &&
            (!quiz ? (
              <p className="muted">Noch kein Quiz. Wähle in der Übersicht ein Thema oder sag „Frag mich ab zu …“.</p>
            ) : quiz.done ? (
              <section className="learn-result">
                <h3>{quiz.exam ? 'Probeprüfung' : `Quiz: ${quiz.topic}`} – Ergebnis</h3>
                <p className="big">
                  {quiz.score} von {quiz.items.length} richtig ({Math.round((quiz.score / quiz.items.length) * 100)} %)
                </p>
                {quiz.wrongTopics.length > 0 && <p>Wiederholen: {[...new Set(quiz.wrongTopics)].join(', ')}</p>}
                <div className="learn-actions">
                  <button className="btn primary" type="button" onClick={() => void make(quiz.exam ? 'exam' : 'quiz', quiz.exam ? '' : quiz.topic)}>
                    Neue Fragen
                  </button>
                  <button className="btn" type="button" onClick={() => setTab('home')}>
                    Zur Übersicht
                  </button>
                </div>
              </section>
            ) : (
              <section className="learn-quiz">
                <div className="learn-progress">
                  {quiz.exam ? 'Probeprüfung' : quiz.topic} · Frage {quiz.idx + 1}/{quiz.items.length} · {quiz.score} richtig
                  {quiz.exam && <span className="tag">{quiz.items[quiz.idx].topic}</span>}
                </div>
                <p className="learn-q">{quiz.items[quiz.idx].q}</p>
                <div className="learn-options">
                  {quiz.items[quiz.idx].options.map((o, i) => {
                    const item = quiz.items[quiz.idx];
                    const cls = quiz.chosen === null ? '' : i === item.correct ? 'correct' : i === quiz.chosen ? 'wrong' : 'muted';
                    return (
                      <button key={i} type="button" className={cls} disabled={quiz.chosen !== null} onClick={() => answerQuiz(i)}>
                        <b>{L[i]}</b> {o}
                      </button>
                    );
                  })}
                </div>
                {quiz.chosen !== null && (
                  <div className="learn-why">
                    <strong>{quiz.chosen === quiz.items[quiz.idx].correct ? '✓ Richtig' : '✗ Leider falsch'}</strong> {quiz.items[quiz.idx].why}
                    <button className="btn primary" type="button" onClick={nextQuiz}>
                      {quiz.idx + 1 < quiz.items.length ? 'Weiter' : 'Ergebnis'}
                    </button>
                  </div>
                )}
                <small className="learn-hint">Antworten per Klick oder Stimme („B“, „Antwort C“), dann „weiter“. „Wiederholen“ liest die Frage noch einmal.</small>
              </section>
            ))}

          {tab === 'cards' &&
            (!deck ? (
              <p className="muted">Noch keine Karteikarten offen. Wähle in der Übersicht ein Thema oder sag „Mach mir Karteikarten zu …“.</p>
            ) : deck.idx >= deck.cards.length ? (
              <section className="learn-result">
                <h3>Karteikarten – fertig</h3>
                <p className="big">
                  Gewusst: {deck.knew} von {deck.total}
                </p>
                <p className="muted">Nicht gewusste Karten kommen morgen wieder, gewusste immer seltener.</p>
                <button className="btn" type="button" onClick={() => setTab('home')}>
                  Zur Übersicht
                </button>
              </section>
            ) : (
              <section className="learn-cards">
                <div className="learn-progress">
                  {deck.cards[deck.idx].topic} · Karte {deck.idx + 1}/{deck.cards.length} · Fach {deck.cards[deck.idx].box}
                </div>
                <button type="button" className={`learn-card ${deck.flipped ? 'flipped' : ''}`} onClick={flip}>
                  <small>{deck.flipped ? 'Rückseite' : 'Vorderseite – zum Umdrehen klicken'}</small>
                  <span>{deck.flipped ? deck.cards[deck.idx].back : deck.cards[deck.idx].front}</span>
                </button>
                {deck.flipped && (
                  <div className="learn-actions">
                    <button className="btn primary" type="button" onClick={() => gradeDeck(true)}>
                      Wusste ich
                    </button>
                    <button className="btn" type="button" onClick={() => gradeDeck(false)}>
                      Nochmal
                    </button>
                  </div>
                )}
                <small className="learn-hint">Per Stimme: „umdrehen“, „wusste ich“, „nochmal“.</small>
              </section>
            ))}

          {(tab === 'case' || tab === 'plan') &&
            (!cs || cs.kind !== tab ? (
              <p className="muted">{tab === 'case' ? 'Noch kein Fallbeispiel. Sag „Gib mir ein Fallbeispiel“ oder wähle es in der Übersicht.' : 'Noch keine Pflegeplanung. Sag „Pflegeplanung üben“ oder wähle es in der Übersicht.'}</p>
            ) : (
              <section className="learn-case">
                <div className="learn-story">
                  <h3>{cs.kind === 'plan' ? 'Fall für deine Pflegeplanung' : 'Fallbeispiel'} (ausgedacht)</h3>
                  <p>{cs.fall.story}</p>
                </div>
                {(cs.kind === 'plan' ? PLAN_STEPS.map((s) => `${s.title} – ${s.hint}`) : cs.fall.questions).map((q, i) => {
                  const fb = cs.feedback?.items[i];
                  return (
                    <div key={i} className={`learn-answer ${cs.focus === i ? 'focus' : ''}`}>
                      <label>
                        <b>{cs.kind === 'plan' ? `Schritt ${i + 1}` : `Frage ${i + 1}`}:</b> {q}
                        <textarea
                          rows={cs.kind === 'plan' ? 3 : 2}
                          value={cs.answers[i] ?? ''}
                          maxLength={2000}
                          disabled={!!cs.feedback}
                          onFocus={() => setCs({ ...cs, focus: i })}
                          onChange={(e) => {
                            const answers = [...cs.answers];
                            answers[i] = e.target.value;
                            setCs({ ...cs, answers });
                          }}
                        />
                      </label>
                      {fb && (
                        <div className={`learn-fb ${fb.verdict}`}>
                          <b>{fb.verdict || 'Rückmeldung'}</b> {fb.text}
                        </div>
                      )}
                    </div>
                  );
                })}
                {cs.feedback ? (
                  <div className="learn-result">
                    {cs.feedback.of > 0 && (
                      <p className="big">
                        {String(cs.feedback.got).replace('.', ',')} von {cs.feedback.of} Punkten
                      </p>
                    )}
                    {cs.feedback.tip && <p>💡 {cs.feedback.tip}</p>}
                    <div className="learn-actions">
                      <button className="btn primary" type="button" onClick={() => void make(cs.kind, cs.topic === 'Fallbeispiel' ? '' : cs.topic)}>
                        Neuer Fall
                      </button>
                      <button className="btn" type="button" onClick={() => setTab('home')}>
                        Zur Übersicht
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="learn-actions">
                    <button className="btn primary" type="button" disabled={!!busy} onClick={() => void grade()}>
                      Antworten prüfen lassen
                    </button>
                    <small className="learn-hint">Tippen oder diktieren (landet im markierten Feld). Abgeschickt wird erst mit dem Knopf.</small>
                  </div>
                )}
              </section>
            ))}

          {tab === 'basics' && (
            <div className="learning-layout">
              <aside className="learning-list">
                {TOPICS.map((item, index) => (
                  <button key={item.title} type="button" className={index === basic.topic ? 'active' : ''} onClick={() => setBasic({ ...basic, topic: index })}>
                    {item.title}
                  </button>
                ))}
              </aside>
              <section className="learning-content">
                <div className="learning-title">
                  <span>{String(basic.topic + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>{TOPICS[basic.topic].title}</strong>
                    <small>{TOPICS[basic.topic].subtitle}</small>
                  </div>
                </div>
                <div className="learning-grid">
                  <article>
                    <h3>Typische Symptome</h3>
                    <ul>{TOPICS[basic.topic].symptoms.map((item) => <li key={item}>{item}</li>)}</ul>
                  </article>
                  <article className="warning">
                    <h3>Warnzeichen</h3>
                    <ul>{TOPICS[basic.topic].warningSigns.map((item) => <li key={item}>{item}</li>)}</ul>
                  </article>
                  <article>
                    <h3>Prüfen & Lernen</h3>
                    <ul>{TOPICS[basic.topic].learning.map((item) => <li key={item}>{item}</li>)}</ul>
                  </article>
                </div>
                <div className="learning-quiz">
                  <h3>
                    Wissenscheck {basic.q + 1}/{BASIC_QUIZ.length} · {basic.score} richtig
                  </h3>
                  <p>{BASIC_QUIZ[basic.q].q}</p>
                  <div className="learning-options">
                    {BASIC_QUIZ[basic.q].a.map((item, index) => (
                      <button
                        key={item}
                        type="button"
                        disabled={basic.chosen !== null}
                        className={basic.chosen === null ? '' : index === BASIC_QUIZ[basic.q].correct ? 'correct' : index === basic.chosen ? 'wrong' : 'muted'}
                        onClick={() => setBasic({ ...basic, chosen: index, score: basic.score + (index === BASIC_QUIZ[basic.q].correct ? 1 : 0) })}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  {basic.chosen !== null && (
                    <button className="btn primary" type="button" onClick={() => setBasic({ ...basic, chosen: null, q: (basic.q + 1) % BASIC_QUIZ.length, score: basic.q + 1 === BASIC_QUIZ.length ? 0 : basic.score })}>
                      {basic.chosen === BASIC_QUIZ[basic.q].correct ? '✓ Richtig – weiter' : '✗ Falsch – weiter'}
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}
          <p className="learn-hint learn-source">
            {source ? `📚 ${source} · ` : ''}
            {LEARN_HINT}
          </p>
        </div>
      </div>
    </div>
  );
}
