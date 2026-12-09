// 0.98: UI-Redesign – reine Logik für Notfallknopf, Notfall-Fortschritt und Haupt-Steuerung.
// Kein IPC, keine Sicherheitslogik: Die Knöpfe rufen exakt dieselben Handler wie vorher auf,
// hier stehen nur Beschriftung, Reihenfolge, Aktiv-Zustände und Schritt-Zählung (testbar).

import type { EmergencyStepId } from './emergency';
import type { CoreView } from './liveHud';

/** Dezenter Notfall-Ringknopf (unten rechts): klein, ruhig, immer erreichbar */
export const EMERGENCY_BUTTON = {
  /** Durchmesser des Ring-Knopfs in px (44–52) */
  sizePx: 48,
  /** Sichtbare Beschriftung unter dem Ring */
  label: 'Notfall',
  /** Symbol in der Mitte (ruhiges Kreuz statt Alarm-Emoji) */
  symbol: '✚',
  /** Beschriftung des kleinen Test-Knopfs daneben */
  testLabel: 'Test',
  /** Tooltip des Hauptknopfs */
  title: 'Notfall-Hilfe starten: 112, Standort und Erste Hilfe Schritt für Schritt',
  /** Tooltip des Test-Knopfs */
  testTitle: 'Notfall-Ablauf testen – ruft nichts an und sendet nichts'
} as const;

/** Sichtbarer Ablauf für die Fortschrittsanzeige (CPR/Warten sind Zweige, keine eigenen Zählschritte) */
export const EMERGENCY_STEP_ORDER: EmergencyStepId[] = ['call112', 'location', 'conscious', 'breathing', 'bleeding'];

export interface EmergencyProgress {
  /** 1-basierter Schritt für die Anzeige */
  index: number;
  total: number;
  /** z. B. „Schritt 2 von 5“ */
  label: string;
}

/** Fortschritt im Notfall-Ablauf: CPR zählt zum Atmungs-Schritt, Warten ist der Abschluss */
export function emergencyProgress(step: EmergencyStepId): EmergencyProgress {
  const total = EMERGENCY_STEP_ORDER.length;
  if (step === 'wait') return { index: total, total, label: 'Geschafft – bleib bei der Person' };
  const mapped: EmergencyStepId = step === 'cpr' ? 'breathing' : step;
  const index = Math.max(1, EMERGENCY_STEP_ORDER.indexOf(mapped) + 1);
  return { index, total, label: `Schritt ${index} von ${total}` };
}

export type MainControlId = 'dictate' | 'hand' | 'sign' | 'programmer' | 'video' | 'view';
export type MainControlGroup = 'main' | 'view';

export interface MainControl {
  id: MainControlId;
  label: string;
  icon: string;
  group: MainControlGroup;
  title: string;
}

/**
 * Haupt-Steuerung in fester, ruhiger Reihenfolge:
 * Diktieren (primär, in der Mitte unten) · Hand · Gebärden · Programmierer · Video · Ansicht (Kosmos/HUD).
 */
export const MAIN_CONTROLS: MainControl[] = [
  { id: 'dictate', label: 'Diktieren', icon: '🎙', group: 'main', title: 'Diktieren: tippen, sprechen, nochmal tippen – der Text erscheint zum Prüfen' },
  { id: 'hand', label: 'Hand', icon: '✋', group: 'main', title: 'Handsteuerung: Mauszeiger mit dem Finger steuern (Kamera läuft nur solange)' },
  { id: 'sign', label: 'Gebärden', icon: '🤟', group: 'main', title: 'Gebärden lernen: eigene Gebärden mit der Kamera aufnehmen und erkennen lassen – alles lokal' },
  { id: 'programmer', label: 'Programmierer', icon: '⌨', group: 'main', title: 'Programmierer: OpenHands baut Webseiten und Programme in deinem Arbeitsordner (nur nach deiner Freigabe)' },
  { id: 'video', label: 'Video', icon: '🎬', group: 'main', title: 'Video bearbeiten: schneiden, Reel bauen – das Original bleibt, Start nur per Klick' },
  { id: 'view', label: 'Ansicht', icon: '◉', group: 'view', title: 'Ansicht wechseln: Globus → Kern → Kosmos → Live HUD' }
];

export interface ControlState {
  listening: boolean;
  handOn: boolean;
  coreView: CoreView;
}

/** Sichtbarer Aktiv-Zustand eines Haupt-Knopfs (Diktieren läuft / Hand an / Kosmos-HUD-Ansicht gewählt) */
export function controlActive(id: MainControlId, s: ControlState): boolean {
  switch (id) {
    case 'dictate':
      return s.listening;
    case 'hand':
      return s.handOn;
    case 'view':
      return s.coreView === 'cosmos' || s.coreView === 'livehud' || s.coreView === 'core';
    default:
      return false;
  }
}

/** Beschriftung des Hand-Knopfs je Zustand */
export const handLabel = (handOn: boolean): string => (handOn ? 'Hand AN' : 'Hand');

/** Beschriftung des Diktier-Knopfs je Zustand */
export const dictateLabel = (listening: boolean): string => (listening ? '■ Stopp' : '🎙 Diktieren');
