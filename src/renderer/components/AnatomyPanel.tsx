// 1.0.0 (Phase 5): Anatomie-3D-Lernmodul – Gehirn, Herz, Skelett als stilisierte 3D-Modelle (prozedural, keine Downloads).
// Drehen/Zoomen mit Maus oder Handsteuerung (echter Zeiger), Schichten an/aus, Beschriftungen, Quiz mit Fortschritt.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  applyGesture,
  createInitialViewState,
  createProgress,
  evaluateAnswer,
  generateQuiz,
  getModel,
  listModels,
  masteredCount,
  progressPercent,
  recordAnswer,
  type AnatomyModel,
  type AnatomyModelId,
  type AnatomyProgress,
  type AnatomyViewState,
  type QuizQuestion
} from '../../shared/anatomy';

interface Props {
  onClose: () => void;
  say: (t: string) => void;
}

const PROGRESS_KEY = 'habibiJarvis.anatomyProgress.v1';

/** Ankerpunkte der Beschriftungen je Modell (stilisiert, ehrlich keine medizinische Vermessung). */
function anchorFor(model: AnatomyModel, labelId: string, index: number): [number, number, number] {
  const heart: Record<string, [number, number, number]> = {
    'rechter-vorhof': [-0.55, 0.75, 0.35],
    'linker-vorhof': [0.55, 0.75, 0.35],
    'rechte-kammer': [-0.45, -0.1, 0.55],
    'linke-kammer': [0.4, -0.35, 0.5],
    mitralklappe: [0.35, 0.3, 0.55],
    aortenklappe: [0.1, 0.45, 0.6],
    aorta: [0.15, 1.15, 0.2],
    lungenarterie: [-0.35, 0.95, 0.45]
  };
  if (model.id === 'herz' && heart[labelId]) return heart[labelId];
  // Gehirn/Skelett: Punkte gleichmäßig auf einer Kugel verteilen (deterministisch).
  const n = Math.max(1, model.labels.length);
  const phi = Math.acos(1 - (2 * (index + 0.5)) / n);
  const theta = index * 2.399963;
  const r = model.id === 'skelett' ? 1.15 : 1.05;
  return [r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi) * (model.id === 'skelett' ? 1.3 : 0.85), r * Math.sin(phi) * Math.sin(theta)];
}

function buildModel(model: AnatomyModel): THREE.Group {
  const g = new THREE.Group();
  const mat = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.08, ...opts });

  if (model.id === 'herz') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 40, 32), mat(0xb03040));
    body.scale.set(1, 1.2, 0.95);
    body.position.y = -0.1;
    g.add(body);
    const apex = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 32), mat(0x9c2838));
    apex.rotation.z = Math.PI + 0.35;
    apex.position.set(-0.25, -1.05, 0);
    g.add(apex);
    const aorta = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 16, 40, Math.PI), mat(0xd94f4f));
    aorta.position.set(0.12, 0.95, 0);
    aorta.rotation.z = 0.2;
    g.add(aorta);
    const aortaDown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 16), mat(0xd94f4f));
    aortaDown.position.set(0.55, 0.7, 0);
    g.add(aortaDown);
    const pulm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.7, 16), mat(0x5b7fd9));
    pulm.position.set(-0.4, 0.85, 0.15);
    pulm.rotation.z = 0.5;
    g.add(pulm);
    for (const x of [-0.5, 0.5]) {
      const atrium = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 18), mat(0xc24455));
      atrium.position.set(x, 0.72, 0.1);
      g.add(atrium);
    }
  } else if (model.id === 'gehirn') {
    for (const x of [-0.42, 0.42]) {
      const hemi = new THREE.Mesh(new THREE.SphereGeometry(0.72, 36, 28), mat(0xd9a0a8));
      hemi.scale.set(0.72, 0.85, 1.15);
      hemi.position.set(x, 0.15, 0);
      g.add(hemi);
      const wire = new THREE.Mesh(
        new THREE.SphereGeometry(0.74, 18, 14),
        new THREE.MeshBasicMaterial({ color: 0x8a5a66, wireframe: true, transparent: true, opacity: 0.35 })
      );
      wire.scale.copy(hemi.scale);
      wire.position.copy(hemi.position);
      g.add(wire);
    }
    const cerebellum = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 18), mat(0xc98a96));
    cerebellum.scale.set(1.3, 0.7, 0.9);
    cerebellum.position.set(0, -0.45, -0.75);
    g.add(cerebellum);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.7, 14), mat(0xd9c9a8));
    stem.position.set(0, -0.75, -0.35);
    stem.rotation.x = 0.35;
    g.add(stem);
  } else {
    const bone = mat(0xe8e0cc);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 22), bone);
    skull.position.y = 1.45;
    g.add(skull);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.34), bone);
    jaw.position.set(0, 1.08, 0.08);
    g.add(jaw);
    for (let i = 0; i < 7; i++) {
      const v = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 12), bone);
      v.position.y = 0.85 - i * 0.16;
      g.add(v);
    }
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.52 - i * 0.04, 0.035, 10, 36, Math.PI * 1.5), bone);
      rib.position.y = 0.75 - i * 0.2;
      rib.rotation.set(Math.PI / 2, 0, Math.PI * 0.75);
      g.add(rib);
    }
    const limb = (x: number, y: number, len: number, rz: number) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, len, 10), bone);
      m.position.set(x, y, 0);
      m.rotation.z = rz;
      g.add(m);
    };
    limb(-0.75, 0.45, 1.1, 0.35);
    limb(0.75, 0.45, 1.1, -0.35);
    limb(-0.3, -0.95, 1.5, 0.12);
    limb(0.3, -0.95, 1.5, -0.12);
    const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.08, 12, 28, Math.PI), bone);
    pelvis.position.y = -0.25;
    pelvis.rotation.z = Math.PI;
    g.add(pelvis);
  }
  return g;
}

export function AnatomyPanel({ onClose, say }: Props) {
  const [modelId, setModelId] = useState<AnatomyModelId>('herz');
  const model = getModel(modelId);
  const [view, setView] = useState<AnatomyViewState>(() => createInitialViewState(getModel('herz')));
  const [quiz, setQuiz] = useState<QuizQuestion[]>([]);
  const [qi, setQi] = useState(0);
  const [cloze, setCloze] = useState('');
  const [feedback, setFeedback] = useState('');
  const [progress, setProgress] = useState<Record<string, AnatomyProgress>>(() => {
    try {
      return JSON.parse(window.localStorage.getItem(PROGRESS_KEY) ?? '{}') as Record<string, AnatomyProgress>;
    } catch {
      return {};
    }
  });
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<{ scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; markers: Map<string, THREE.Mesh>; group: THREE.Group } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const prog = progress[modelId] ?? createProgress(modelId);

  const saveProgress = (p: AnatomyProgress) => {
    setProgress((prev) => {
      const next = { ...prev, [p.modelId]: p };
      try {
        window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
      } catch {
        /* Fortschritt bleibt dann nur für diese Sitzung */
      }
      return next;
    });
  };

  const gesture = (ev: Parameters<typeof applyGesture>[1]) => {
    setView((v) => applyGesture(v, ev, model).state);
  };

  // 3D-Szene aufbauen / Modell wechseln
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(mount.clientWidth || 520, 360);
    mount.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, (mount.clientWidth || 520) / 360, 0.1, 100);
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(3, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7fd4ff, 0.8);
    rim.position.set(-4, -2, -3);
    scene.add(rim);
    const group = buildModel(model);
    scene.add(group);
    const markers = new Map<string, THREE.Mesh>();
    model.labels.forEach((label, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
      const [x, y, z] = anchorFor(model, label.id, i);
      m.position.set(x, y, z);
      m.userData.labelId = label.id;
      m.userData.layerId = label.layerId;
      group.add(m);
      markers.set(label.id, m);
    });
    stateRef.current = { scene, camera, renderer, markers, group };
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const v = viewRef.current;
      const az = (v.azimuthDeg * Math.PI) / 180;
      const pol = (v.polarDeg * Math.PI) / 180;
      const r = 4.6 / v.zoom;
      camera.position.set(r * Math.sin(pol) * Math.sin(az), r * Math.cos(pol), r * Math.sin(pol) * Math.cos(az));
      camera.lookAt(0, 0, 0);
      for (const [id, m] of markers) {
        const layerId = String(m.userData.layerId);
        m.visible = v.visibleLayers[layerId] !== false;
        const active = v.activeLabelId === id;
        m.scale.setScalar(active ? 1.9 : 1);
        (m.material as THREE.MeshBasicMaterial).color.set(active ? 0xff5a3c : 0xffd34d);
      }
      renderer.render(scene, camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      stateRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelId]);

  // Ziehen = drehen, Rad = zoomen, Klick auf Punkt = Beschriftung
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    dragRef.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    if (d.moved) gesture({ kind: 'drag', deltaX: dx, deltaY: dy });
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const wasDrag = dragRef.current?.moved;
    dragRef.current = null;
    if (wasDrag) return;
    const st = stateRef.current;
    const mount = mountRef.current;
    if (!st || !mount) return;
    const rect = mount.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, st.camera);
    const hits = ray.intersectObjects([...st.markers.values()].filter((m) => m.visible));
    if (hits[0]) gesture({ kind: 'point', labelId: String(hits[0].object.userData.labelId) });
  };

  const activeLabel = model.labels.find((l) => l.id === view.activeLabelId) ?? null;
  const question = quiz[qi] ?? null;

  const startQuiz = () => {
    setQuiz(generateQuiz(modelId, { count: 5 }));
    setQi(0);
    setCloze('');
    setFeedback('');
  };

  const answer = (a: string | number) => {
    if (!question) return;
    const r = evaluateAnswer(question, a);
    saveProgress(recordAnswer(prog, question, r));
    setFeedback(r.correct ? `✔ Richtig! ${r.explanation}` : `Nicht ganz. Richtig wäre: ${r.correctAnswer}. ${r.explanation}`);
    say(r.correct ? 'Richtig!' : `Nicht ganz. Richtig wäre ${r.correctAnswer}.`);
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Anatomie 3D" style={{ maxWidth: 860 }}>
        <div className="panel-title">
          🧠 ANATOMIE 3D
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {listModels().map((m) => (
            <button
              key={m.id}
              className={'btn small' + (m.id === modelId ? ' primary' : '')}
              onClick={() => {
                setModelId(m.id);
                setView(createInitialViewState(m));
                setQuiz([]);
                setFeedback('');
              }}
            >
              {m.nameDe}
            </button>
          ))}
          <span className="hint">{model.description}</span>
        </div>
        <div
          ref={mountRef}
          style={{ height: 360, cursor: 'grab', touchAction: 'none', borderRadius: 12, background: 'radial-gradient(circle at 50% 40%, rgba(60,120,200,.18), transparent 70%)' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onWheel={(e) => gesture({ kind: 'pinch', scaleDelta: e.deltaY < 0 ? 1.12 : 0.9 })}
          aria-label="3D-Modell: ziehen zum Drehen, Mausrad zum Zoomen, Punkt anklicken für die Beschriftung"
        />
        <p className="hint">Ziehen dreht (geht auch mit der Handsteuerung), Mausrad zoomt, gelbe Punkte antippen zeigt die Beschriftung. Stilisiertes Lernmodell – keine medizinische Vermessung.</p>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {model.layers.map((layer) => (
            <button key={layer.id} className={'btn small' + (view.visibleLayers[layer.id] ? ' primary' : '')} onClick={() => gesture({ kind: 'twoFingerTap', layerId: layer.id })} title={layer.description}>
              {view.visibleLayers[layer.id] ? '👁' : '🚫'} {layer.nameDe}
            </button>
          ))}
          <button className="btn small" onClick={() => gesture({ kind: 'fist' })}>
            ⟲ Ansicht zurücksetzen
          </button>
        </div>
        {activeLabel && (
          <div className="hint" role="status" style={{ border: '1px solid var(--border, #8884)', borderRadius: 10, padding: 10 }}>
            <b>{activeLabel.nameDe}</b>
            {activeLabel.positionHint ? ` (${activeLabel.positionHint})` : ''}: {activeLabel.shortExplanation}
            <div className="row">
              <button className="btn small" onClick={() => say(`${activeLabel.nameDe}. ${activeLabel.shortExplanation}`)}>
                🔊 Vorlesen
              </button>
              <button className="btn small" onClick={() => gesture({ kind: 'openHand' })}>
                Beschriftung schließen
              </button>
            </div>
          </div>
        )}
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {model.labels
            .filter((l) => view.visibleLayers[l.layerId])
            .map((l) => (
              <button key={l.id} className={'btn small' + (view.activeLabelId === l.id ? ' primary' : '')} onClick={() => gesture({ kind: 'point', labelId: l.id })}>
                {l.nameDe}
              </button>
            ))}
        </div>
        <h4>Quiz – prüfe dich</h4>
        <p className="hint">
          Fortschritt {model.nameDe}: {prog.answered} beantwortet, {prog.correctCount} richtig · {masteredCount(prog, model)}/{model.labels.length} Beschriftungen sitzen ({progressPercent(prog, model)} %)
        </p>
        {!question && (
          <button className="btn primary" onClick={startQuiz}>
            Quiz starten (5 Fragen)
          </button>
        )}
        {question && (
          <div style={{ border: '1px solid var(--border, #8884)', borderRadius: 10, padding: 10 }}>
            <div>
              <b>Frage {qi + 1} von {quiz.length}:</b> {question.prompt}
            </div>
            {question.type === 'mc' ? (
              <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {question.options.map((o, i) => (
                  <button key={o} className="btn small" disabled={!!feedback} onClick={() => answer(i)}>
                    {o}
                  </button>
                ))}
              </div>
            ) : (
              <div className="row" style={{ marginTop: 8 }}>
                <input className="input" value={cloze} onChange={(e) => setCloze(e.target.value)} placeholder="Fehlendes Wort …" aria-label="Antwort" disabled={!!feedback} />
                <button className="btn small primary" disabled={!cloze.trim() || !!feedback} onClick={() => answer(cloze)}>
                  Prüfen
                </button>
              </div>
            )}
            {feedback && (
              <>
                <div className="hint" role="status">
                  {feedback}
                </div>
                {qi + 1 < quiz.length ? (
                  <button
                    className="btn small primary"
                    onClick={() => {
                      setQi(qi + 1);
                      setCloze('');
                      setFeedback('');
                    }}
                  >
                    Nächste Frage
                  </button>
                ) : (
                  <button className="btn small primary" onClick={startQuiz}>
                    Neues Quiz
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
