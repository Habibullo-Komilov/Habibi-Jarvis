// 0.99 (Phase 4, Punkt 12): Live-Avatar-Figur im HUD – reine Logik (testbar).
// Die Figur ist eine stilisierte Animation (SVG), kein echtes Video. Sie zeigt Gesten,
// die zu Anleitungen passen (z. B. Notfall-Schritte): Telefon ans Ohr bei „112 anrufen“,
// Herz-Puls bei Herzdruckmassage, große Schritt-Zahl bei Schritt-Anleitungen.
// Darstellung: renderer/components/AvatarFigure.tsx · Auswahl: AvatarSettings.tsx.

/** Wählbare Figuren (Settings-Feld avatarFigure) */
export type AvatarFigureId = 'mann' | 'frau' | 'maedchen' | 'katze' | 'aus';

export interface AvatarFigureInfo {
  id: Exclude<AvatarFigureId, 'aus'>;
  /** Deutscher Name für die Auswahl */
  name: string;
  beschreibung: string;
}

export const AVATAR_FIGURES: AvatarFigureInfo[] = [
  { id: 'mann', name: 'Mann', beschreibung: 'Freundlicher Begleiter im Hologramm-Stil.' },
  { id: 'frau', name: 'Frau', beschreibung: 'Freundliche Begleiterin im Hologramm-Stil.' },
  { id: 'maedchen', name: 'Mädchen', beschreibung: 'Junge Begleiterin mit Zöpfen.' },
  { id: 'katze', name: 'Katze', beschreibung: 'Eine ruhige Hologramm-Katze.' }
];

export const avatarFigureName = (id: AvatarFigureId): string =>
  id === 'aus' ? 'Aus (keine Figur)' : (AVATAR_FIGURES.find((f) => f.id === id)?.name ?? 'Mann');

/** Gesten, die die Figur zeigen kann */
export type AvatarGesture =
  | 'zeigen' // Arm zeigt nach vorn/unten (auf den nächsten Schritt)
  | 'nicken' // Kopf nickt (Ja / richtig so)
  | 'kopfschuetteln' // Kopf schüttelt (Nein)
  | 'schritt' // große Schritt-Zahl anzeigen (stepNumber)
  | 'telefon' // Telefon ans Ohr (112 anrufen)
  | 'herz' // Herz pulsiert (Herzdruckmassage)
  | 'warnung' // Warn-Dreieck (Achtung / nicht tun)
  | 'ruhig' // ruhig atmen, Hände unten (Standard)
  | 'winken' // winken (Begrüßung)
  | 'denken'; // Kopf leicht geneigt, Denk-Punkte (Jarvis denkt nach)

export const AVATAR_GESTURES: { id: AvatarGesture; name: string }[] = [
  { id: 'ruhig', name: 'Ruhig' },
  { id: 'winken', name: 'Winken' },
  { id: 'zeigen', name: 'Zeigen' },
  { id: 'nicken', name: 'Nicken (Ja)' },
  { id: 'kopfschuetteln', name: 'Kopf schütteln (Nein)' },
  { id: 'schritt', name: 'Schritt-Zahl' },
  { id: 'telefon', name: 'Telefon (112)' },
  { id: 'herz', name: 'Herz (Reanimation)' },
  { id: 'warnung', name: 'Warnung' },
  { id: 'denken', name: 'Nachdenken' }
];

export interface GestureResult {
  gesture: AvatarGesture;
  /** Schritt-Nummer, wenn im Text gefunden („Schritt 3“) */
  stepNumber?: number;
}

export interface GestureContext {
  /** Jarvis spricht gerade (dann eher zeigen als ruhig) */
  speaking?: boolean;
  /** Jarvis denkt nach */
  thinking?: boolean;
  /** Bekannte Schritt-Nummer (z. B. aus der Notfall-Ansicht) */
  stepNumber?: number;
}

/** Schritt-Nummer aus Texten wie „Schritt 3: …“ oder „3. Schritt“ lesen */
export function stepNumberFromText(text: string): number | undefined {
  const t = text ?? '';
  const m = t.match(/schritt\s*(\d{1,2})/i) ?? t.match(/(\d{1,2})\.\s*schritt/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  return n >= 1 && n <= 20 ? n : undefined;
}

/**
 * Geste zu einem Anleitungs-Schritt wählen (Stichwort-Regeln, ehrlich einfach).
 * Reihenfolge zählt: 112/Telefon vor Herz, Warnung vor Schritt-Zahl –
 * im Notfall ist „112 anrufen“ wichtiger als die Schritt-Nummer.
 * Beispiel: gestureForStep(step.spoken + ' ' + step.title) in der Notfall-Ansicht.
 */
export function gestureForStep(stepText: string, context: GestureContext = {}): GestureResult {
  const t = ` ${(stepText ?? '').toLowerCase()} `;
  const stepNumber = context.stepNumber ?? stepNumberFromText(stepText ?? '');
  const withStep = (gesture: AvatarGesture): GestureResult => ({ gesture, ...(stepNumber ? { stepNumber } : {}) });

  if (/\b112\b|notruf|leitstelle anrufen|ruf (?:die |den )?(?:112|notruf)|telefon|anrufen|ruf an\b/.test(t)) return withStep('telefon');
  if (/herzdruck|reanimation|wiederbeleb|drücke.*brust|druckmassage|herz/.test(t)) return withStep('herz');
  if (/achtung|warnung|gefahr|vorsicht|nicht (?:tun|machen|bewegen|aufstehen|essen|trinken)|niemals|stopp\b|halt\b/.test(t)) return withStep('warnung');
  if (/seitenlage|atmung prüfen|puls prüfen|schau|prüf|kontrollier/.test(t)) return withStep('zeigen');
  if (/gut gemacht|richtig|genau so|weiter so|geschafft/.test(t)) return withStep('nicken');
  if (/hallo|willkommen|guten (?:morgen|tag|abend)|tschüss|auf wiedersehen/.test(t)) return withStep('winken');
  if (stepNumber) return { gesture: 'schritt', stepNumber };
  if (context.thinking) return { gesture: 'denken' };
  if (context.speaking) return { gesture: 'zeigen' };
  return { gesture: 'ruhig' };
}

// ---------- Zustandsmaschine (Atmen/Blinzeln/Sprechen/Geste) ----------

export type AvatarMode = 'idle' | 'speaking' | 'gesture';

export interface AvatarState {
  mode: AvatarMode;
  gesture: AvatarGesture;
  /** Geste läuft bis zu diesem Zeitpunkt (ms); danach zurück zu idle/speaking */
  gestureUntil: number;
  speaking: boolean;
}

export const avatarStart = (): AvatarState => ({ mode: 'idle', gesture: 'ruhig', gestureUntil: 0, speaking: false });

/** Wie lange eine Geste sichtbar bleibt (ms) – Warnung/Herz länger, damit man sie sieht */
export const GESTURE_MS: Record<AvatarGesture, number> = {
  zeigen: 4000,
  nicken: 2500,
  kopfschuetteln: 2500,
  schritt: 6000,
  telefon: 8000,
  herz: 8000,
  warnung: 6000,
  ruhig: 0,
  winken: 3000,
  denken: 4000
};

/** Geste starten (ersetzt eine laufende Geste) */
export function avatarShowGesture(st: AvatarState, gesture: AvatarGesture, now = Date.now()): AvatarState {
  if (gesture === 'ruhig') return { ...st, mode: st.speaking ? 'speaking' : 'idle', gesture: 'ruhig', gestureUntil: 0 };
  return { ...st, mode: 'gesture', gesture, gestureUntil: now + GESTURE_MS[gesture] };
}

/** Sprechen an/aus – eine laufende Geste bleibt sichtbar, der Mund bewegt sich dazu */
export function avatarSetSpeaking(st: AvatarState, speaking: boolean, now = Date.now()): AvatarState {
  const gesturing = st.mode === 'gesture' && now < st.gestureUntil;
  return { ...st, speaking, mode: gesturing ? 'gesture' : speaking ? 'speaking' : 'idle' };
}

/** Zeit vergeht: abgelaufene Geste fällt auf idle/speaking zurück */
export function avatarTick(st: AvatarState, now = Date.now()): AvatarState {
  if (st.mode === 'gesture' && now >= st.gestureUntil) {
    return { ...st, mode: st.speaking ? 'speaking' : 'idle', gesture: 'ruhig', gestureUntil: 0 };
  }
  return st;
}

/** Blinzeln: alle ~4 s kurz die Augen schließen (reine Funktion für die Animation) */
export function isBlinking(tMs: number): boolean {
  const cycle = 4200;
  const p = ((tMs % cycle) + cycle) % cycle;
  return p < 140;
}

/** Atem-Höhe: sanftes Auf/Ab zwischen -1 und 1 (Periode ~3,6 s) */
export function breathAt(tMs: number): number {
  return Math.sin((tMs / 3600) * Math.PI * 2);
}

/** Mund-Öffnung beim Sprechen: 0..1, unregelmäßig wie echte Sprache (nur Anzeige) */
export function mouthAt(tMs: number, speaking: boolean): number {
  if (!speaking) return 0;
  const v = Math.abs(Math.sin(tMs / 110) * Math.sin(tMs / 47 + 1.3));
  return Math.min(1, v * 1.15);
}
