// 0.79 (Lernmodus E): Erste-Hilfe-Karten – ENTWURF, bis der Inhaber jede Karte mit seiner Praxisanleitung geprüft
// und per Klick freigegeben hat. Ändert sich der Text einer Karte, ändert sich ihre id (…-v2) → alte Freigabe gilt nicht mehr.
// Keine Medikamente, keine Dosierungen. Jarvis ersetzt nie den Notruf 112. Reine Logik (testbar).

export interface FirstAidCard {
  id: string;
  front: string;
  back: string;
}

export interface FirstAidApproval {
  /** Name oder Kürzel der Praxisanleitung, die mitgeprüft hat */
  by: string;
  /** Tag der Freigabe (JJJJ-MM-TT) */
  day: string;
}

export const FIRST_AID_DRAFT = 'ENTWURF – noch nicht mit deiner Praxisanleitung geprüft. Im Notfall zählt: 112 anrufen und den Anweisungen der Leitstelle folgen.';

export const FIRST_AID_CARDS: FirstAidCard[] = [
  {
    id: 'notruf-v1',
    front: 'Du rufst die 112 an. Was sagst du?',
    back: 'Wo ist es passiert? Was ist passiert? Wie viele Betroffene? Welche Verletzungen oder Beschwerden? Dann nicht auflegen, sondern auf Rückfragen der Leitstelle warten.'
  },
  {
    id: 'pruefen-rufen-druecken-v1',
    front: 'Eine Person liegt am Boden. Was sind die drei Schritte der Wiederbelebung?',
    back: 'Prüfen: Reagiert sie? Atmet sie normal? Rufen: 112 anrufen oder anrufen lassen. Drücken: fest und schnell in der Mitte des Brustkorbs, bis Hilfe kommt.'
  },
  {
    id: 'herzdruckmassage-v1',
    front: 'Wie geht die Herzdruckmassage?',
    back: 'Person auf harter Unterlage auf dem Rücken. Handballen in die Mitte der Brust, Arme gestreckt. Etwa 5 bis 6 Zentimeter tief, 100 bis 120 Mal pro Minute. Nach jedem Drücken ganz entlasten. Wer es gelernt hat: 30 Mal drücken, 2 Mal beatmen.'
  },
  {
    id: 'aed-v1',
    front: 'Es ist ein Defibrillator (AED) in der Nähe. Was tust du?',
    back: 'Holen lassen, einschalten und den Sprachanweisungen des Geräts folgen. Die Herzdruckmassage nur unterbrechen, wenn das Gerät es sagt.'
  },
  {
    id: 'seitenlage-v1',
    front: 'Die Person ist bewusstlos, atmet aber normal. Was tust du?',
    back: 'Stabile Seitenlage, 112 anrufen, warm halten und die Atmung immer wieder prüfen. Hört sie auf, normal zu atmen: sofort Herzdruckmassage.'
  },
  {
    id: 'blutung-v1',
    front: 'Was tust du bei einer starken Blutung?',
    back: 'Einmalhandschuhe, wenn möglich. Direkt auf die Wunde drücken, dann einen Druckverband anlegen. Verletzten Körperteil hochhalten, Person hinlegen, 112 anrufen.'
  },
  {
    id: 'schock-v1',
    front: 'Woran erkennst du einen Schock und was hilfst du?',
    back: 'Blass, kalter Schweiß, schneller Puls, Unruhe. Hinlegen, Beine leicht hoch, wenn keine Verletzungen dagegen sprechen. Zudecken, beruhigen, nicht allein lassen, 112 anrufen.'
  },
  {
    id: 'schlaganfall-fast-v1',
    front: 'Wie prüfst du schnell auf einen Schlaganfall?',
    back: 'FAST: Face – Gesicht hängt eine Seite? Arms – kann einen Arm nicht heben? Speech – Sprache verwaschen? Time – sofort 112 anrufen und die Uhrzeit merken.'
  },
  {
    id: 'herzinfarkt-v1',
    front: 'Woran denkst du bei Verdacht auf Herzinfarkt?',
    back: 'Starke Brustschmerzen oder Druck, oft in Arm, Hals oder Oberbauch; bei Frauen oft auch Übelkeit oder Atemnot. Sofort 112, Oberkörper hoch lagern, enge Kleidung öffnen, nicht allein lassen.'
  },
  {
    id: 'verschlucken-v1',
    front: 'Ein Erwachsener hat sich verschluckt und kann kaum husten. Was tust du?',
    back: 'Zum kräftigen Husten auffordern. Hilft das nicht: bis zu 5 Schläge zwischen die Schulterblätter, dann bis zu 5 Oberbauchkompressionen. Abwechseln, 112 anrufen. Wird die Person bewusstlos: Wiederbelebung.'
  },
  {
    id: 'verbrennung-v1',
    front: 'Was tust du bei einer kleinen Verbrennung?',
    back: 'Kleine Flächen etwa 10 Minuten mit handwarmem, nicht eiskaltem Wasser kühlen. Kein Mehl, keine Salben, Blasen nicht öffnen. Locker und keimfrei abdecken. Bei großen Flächen oder im Gesicht 112.'
  }
];

export const today = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Gespeicherte Freigaben prüfen: nur bekannte Karten-ids, Name 2–60 Zeichen, gültiges Datum */
export function cleanApprovals(raw: unknown): Record<string, FirstAidApproval> {
  const out: Record<string, FirstAidApproval> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const ids = new Set(FIRST_AID_CARDS.map((c) => c.id));
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const a = v as Partial<FirstAidApproval> | null;
    if (!ids.has(id) || !a || typeof a.by !== 'string' || typeof a.day !== 'string') continue;
    const by = a.by.trim();
    if (by.length < 2 || by.length > 60 || !/^\d{4}-\d{2}-\d{2}$/.test(a.day)) continue;
    out[id] = { by, day: a.day };
  }
  return out;
}

export function approvalLabel(a: FirstAidApproval | undefined): string {
  if (!a) return 'ENTWURF';
  const [y, m, d] = a.day.split('-');
  return `Geprüft mit ${a.by} am ${d}.${m}.${y}`;
}

export const approvedCount = (ap: Record<string, FirstAidApproval>) => FIRST_AID_CARDS.filter((c) => ap[c.id]).length;

/** „Erste-Hilfe-Karten“ · „Zeig die Erste Hilfe Karten“ · „Erste Hilfe üben“ */
export function isFirstAidCommand(text: string): boolean {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[?.!]+$/, '')
    .trim()
    .toLowerCase()
    .replace(/-/g, ' ');
  return /^(?:zeig(?:e)?(?: mir)?\s+)?(?:die\s+|meine\s+)?erste hilfe ?(?:karten|karteikarten)(?:\s+an)?$|^erste hilfe (?:üben|lernen|wiederholen)$/.test(t);
}

// 0.99 (Phase 4): Schritt-Anleitungen (Notfall-Bibliothek) – Daten in firstAidGuides.ts, hier wieder bereitgestellt.
export {
  FIRST_AID_GUIDES,
  FIRST_AID_GROUPS,
  FIRST_AID_GUIDE_HINT,
  guideById,
  guidesByGroup,
  searchGuides,
  guideIntroVoice,
  type FirstAidGuide,
  type FirstAidStep,
  type FirstAidGroup
} from './firstAidGuides';
